import hashlib
import json
import os
import re
import shutil
import sqlite3
import zipfile
from contextlib import closing

from documents.paths import DOCUMENT_NAME

from .crypto import BLOCK, decrypt, encrypt
from .storage import BackupError

DB = "office.sqlite3"
MEDIA = re.compile("media/" + DOCUMENT_NAME.pattern)
TABLES = (
    "accounts_user",
    "audit_event",
    "employees_employee",
    "employees_leave",
    "expenses_expense",
    "expenses_expensecategory",
    "letters_letter",
    "letters_referencesequence",
    "documents_document",
    "payroll_payrollentry",
)
# Keep the v1 manifest counts stable while checking supporting tables as well.
REQUIRED_TABLES = frozenset(
    (
        *TABLES,
        "django_migrations",
        "django_session",
        "employees_department",
        "employees_position",
    )
)


# Added after the first release. Backups made before then do not contain them.
ADDED_TABLES = {"income": ("income_income", "income_incomecategory")}


def table_names(db):
    return {
        row[0]
        for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")
    }


def has_schema(db):
    tables = table_names(db)
    if not REQUIRED_TABLES <= tables:
        return False
    applied = {row[0] for row in db.execute("SELECT app FROM django_migrations")}
    return all(
        set(names) <= tables for app, names in ADDED_TABLES.items() if app in applied
    )


def same_records(current, manifest):
    """Every recorded count matches. Tables added by an upgrade must be empty."""
    return (
        all(
            manifest["counts"].get(table, 0) == count
            for table, count in current["counts"].items()
        )
        and manifest["counts"].keys() <= current["counts"].keys()
    )


MAX_DATABASE = 8 * 1024**3
MAX_MEDIA = 10 * 1024**2


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def connect(path):
    if not path.is_file() or path.is_symlink():
        raise BackupError("Database missing or unsafe.")
    db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=10)
    db.execute("PRAGMA trusted_schema=OFF")
    return db


def inspect_database(path):
    with closing(connect(path)) as db:
        if not has_schema(db):
            raise BackupError("Required office tables are missing.")
        if (
            db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]
            or db.execute("PRAGMA foreign_key_check").fetchone()
        ):
            raise BackupError("Database integrity check failed.")
        if db.execute(
            "SELECT 1 FROM sqlite_schema WHERE type IN ('trigger','view','table') AND (type!='table' OR sql LIKE 'CREATE VIRTUAL%')"
        ).fetchone():
            raise BackupError("Unexpected database objects.")
        if not db.execute(
            "SELECT 1 FROM accounts_user WHERE is_superuser=1 AND is_active=1"
        ).fetchone():
            raise BackupError("An active owner is required.")
        present = table_names(db)
        added = [name for names in ADDED_TABLES.values() for name in names]
        counts = {
            table: db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
            for table in (*TABLES, *(name for name in added if name in present))
        }
        files = {}
        for name, checksum in db.execute(
            "SELECT file,checksum FROM documents_document"
        ):
            target = "media/" + name
            if (
                not MEDIA.fullmatch(target)
                or target in files
                or not re.fullmatch("[0-9a-f]{64}", checksum)
            ):
                raise BackupError("Invalid document reference.")
            files[target] = checksum
        migrations = [
            list(row)
            for row in db.execute(
                "SELECT app,name FROM django_migrations ORDER BY app,name"
            )
        ]
    return {"counts": counts, "documents": files, "migrations": migrations}


def check_files(data, metadata):
    for name, expected in metadata["documents"].items():
        path = data / name
        if (
            not path.is_file()
            or path.resolve() != path
            or path.stat().st_size > MAX_MEDIA
            or digest(path) != expected
        ):
            raise BackupError(
                "A linked attachment is missing or damaged. Previous backups retained."
            )


def build(store, work, key, kind, stamp):
    dbpath = work / DB
    with (
        closing(connect(store.db)) as source,
        closing(sqlite3.connect(dbpath)) as target,
    ):
        if not has_schema(source):
            raise BackupError("Required office tables are missing.")
        source.backup(target, pages=256, sleep=0.05)
        target.execute("DELETE FROM django_session")
        target.commit()
    metadata = inspect_database(dbpath)
    check_files(store.data, metadata)
    from config.settings import office_settings

    manifest = {
        "version": 1,
        "created": stamp,
        "kind": kind,
        "database_sha256": digest(dbpath),
        **metadata,
        "settings": office_settings(store.data),
    }
    plain = work / "snapshot.zip"
    with zipfile.ZipFile(
        plain, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=3
    ) as bundle:
        bundle.writestr("manifest.json", json.dumps(manifest, sort_keys=True))
        bundle.write(dbpath, DB)
        for name in metadata["documents"]:
            bundle.write(store.data / name, name)
    encrypted = work / "encrypted"
    encrypt(plain, encrypted, key)
    plain.unlink()
    dbpath.unlink()
    return encrypted


def unpack(source, work, target, key):
    plain = work / "verified.zip"
    decrypt(source, plain, key)
    try:
        with zipfile.ZipFile(plain) as bundle:
            names = bundle.namelist()
            if (
                len(names) != len(set(names))
                or bundle.getinfo("manifest.json").file_size > 32 * 1024**2
            ):
                raise BackupError("Invalid backup directory.")
            manifest = json.loads(bundle.read("manifest.json"))
            if manifest["version"] != 1 or set(names) != {
                "manifest.json",
                DB,
                *manifest["documents"],
            }:
                raise BackupError("Unsupported or incomplete backup.")
            if not all(MEDIA.fullmatch(name) for name in manifest["documents"]):
                raise BackupError("Unsafe document path.")
            limits = {
                DB: MAX_DATABASE,
                **dict.fromkeys(manifest["documents"], MAX_MEDIA),
            }
            if any(
                not 0 < bundle.getinfo(n).file_size <= limit
                for n, limit in limits.items()
            ):
                raise BackupError("Invalid file size.")
            if (
                sum(item.file_size for item in bundle.infolist())
                >= shutil.disk_usage(target.parent).free
            ):
                raise BackupError("Insufficient disk space for verification.")
            target.mkdir(mode=0o700)
            for name in limits:
                path = target / name
                path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                with bundle.open(name) as src, path.open("xb") as dst:
                    shutil.copyfileobj(src, dst, BLOCK)
                    dst.flush()
                    os.fsync(dst.fileno())
        if digest(target / DB) != manifest["database_sha256"]:
            raise BackupError("Snapshot checksum mismatch.")
        actual = inspect_database(target / DB)
        if any(manifest[k] != v for k, v in actual.items()):
            raise BackupError("Snapshot metadata mismatch.")
        check_files(target, actual)
        cfg = manifest["settings"]
        if (
            not isinstance(cfg, dict)
            or set(cfg) != {"LETTER_PREFIX", "LETTER_YEAR", "LETTER_DIGITS"}
            or type(cfg["LETTER_DIGITS"]) is not int
            or not isinstance(cfg["LETTER_PREFIX"], str)
            or not 1 <= len(cfg["LETTER_PREFIX"]) <= 30
            or cfg["LETTER_YEAR"] not in ("AD", "BS")
            or not 1 <= cfg["LETTER_DIGITS"] <= 10
        ):
            raise BackupError("Invalid saved office settings.")
        return manifest
    except (zipfile.BadZipFile, KeyError, TypeError, ValueError, sqlite3.Error) as exc:
        raise BackupError("Archive verification failed.") from exc
    finally:
        plain.unlink(missing_ok=True)
