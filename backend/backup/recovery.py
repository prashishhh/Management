import json
import os
import re
import secrets
import sqlite3
import subprocess
import sys
import tempfile
from contextlib import closing
from pathlib import Path

from .archive import (
    DB,
    check_files,
    connect,
    has_schema,
    inspect_database,
    same_records,
    unpack,
)
from .catalog import log
from .storage import BackupError, atomic_write, parse_code, read_json, sync_dir

BACKEND = Path(__file__).resolve().parents[1]


def condition(store, full=False):
    if store.journal.exists():
        return "interrupted"
    if not store.db.is_file():
        return "database_missing"
    try:
        with closing(connect(store.db)) as db:
            if full and db.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
                return "database_unavailable"
            if not has_schema(db):
                return "database_unavailable"
            if not db.execute(
                "SELECT 1 FROM accounts_user WHERE is_superuser=1 AND is_active=1"
            ).fetchone():
                return (
                    "no_owner"
                    if not db.execute("SELECT 1 FROM accounts_user").fetchone()
                    else "owner_unavailable"
                )
        if not os.environ.get("OFFICE_SECRET_KEY"):
            try:
                if not (store.data / "secret").read_text().strip():
                    return "secret_missing"
            except (OSError, UnicodeError):
                return "secret_missing"
        return "ok"
    except (sqlite3.Error, BackupError, OSError):
        return "database_unavailable"


def rollback_interrupted(store):
    if not store.journal.exists():
        return
    entry = read_json(store.journal)
    suffix = entry.get("id", "")
    if not re.fullmatch("[0-9a-f]{24}", suffix) or entry.get("data") != str(store.data):
        raise BackupError("Invalid restore journal. Manual inspection required.")
    old = store.data.with_name(store.data.name + ".previous-" + suffix)
    if old.exists() or not entry["had_data"]:
        if store.data.exists():
            store.data.rename(
                store.data.with_name(
                    store.data.name + ".interrupted-" + secrets.token_hex(12)
                )
            )
        if old.exists():
            old.rename(store.data)
    elif not store.data.exists():
        raise BackupError("Prior data unavailable. Manual inspection required.")
    sync_dir(store.data.parent)
    store.journal.unlink()
    sync_dir(store.state)
    log(store, "interrupted_restore_rolled_back")


def prepare(target, manifest):
    # Refuse to roll a database back through unknown schema versions.
    migrations = {
        (p.parent.parent.name, p.stem) for p in BACKEND.glob("*/migrations/[0-9]*.py")
    }
    for app, name in manifest["migrations"]:
        if (
            app not in {"auth", "sessions", "contenttypes"}
            and (app, name) not in migrations
        ):
            raise BackupError(
                "Install the matching or newer application before restoring."
            )
    atomic_write(target / "secret", secrets.token_urlsafe(64))
    atomic_write(target / "office-settings.json", json.dumps(manifest["settings"]))
    env = {
        **os.environ,
        "OFFICE_DATA": str(target),
        "DJANGO_SETTINGS_MODULE": "config.settings",
    }
    result = subprocess.run(
        [sys.executable, str(BACKEND / "manage.py"), "migrate", "--noinput"],
        env=env,
        cwd=BACKEND,
        capture_output=True,
        timeout=120,
        check=False,
    )
    if result.returncode:
        raise BackupError(
            "Restored data could not be migrated. Live records unchanged."
        )
    with closing(sqlite3.connect(target / DB)) as db:
        db.execute("DELETE FROM django_session")
        db.commit()
    upgraded = inspect_database(target / DB)
    if (
        not same_records(upgraded, manifest)
        or upgraded["documents"] != manifest["documents"]
    ):
        raise BackupError("Migration changed the expected records.")
    check_files(target, upgraded)
    sync_dir(target)


def activate(store, target, manifest):
    suffix = secrets.token_hex(12)
    previous = store.data.with_name(store.data.name + ".previous-" + suffix)
    had_data = store.data.exists()
    if had_data and (not store.data.is_dir() or store.data.is_symlink()):
        raise BackupError("Unsafe data directory.")
    if previous.exists():
        raise BackupError("Previous-data directory already exists.")
    atomic_write(
        store.journal,
        json.dumps({"id": suffix, "data": str(store.data), "had_data": had_data}),
    )
    try:
        if had_data:
            store.data.rename(previous)
        target.rename(store.data)
        sync_dir(store.data.parent)
        current = inspect_database(store.db)
        if not same_records(current, manifest):
            raise BackupError("Live database failed final checks.")
        check_files(store.data, current)
        log(
            store,
            "restore",
            created=manifest["created"],
            previous=previous.name if had_data else None,
        )
        store.journal.unlink()
    except BaseException:
        rollback_interrupted(store)
        raise
    sync_dir(store.state)
    return previous if had_data else None


def verify(store, source, key):
    with store.lock(), tempfile.TemporaryDirectory(dir=store.state) as tmp:
        work = Path(tmp)
        return unpack(source, work, work / "data", key)


def restore(store, source, key, confirmation, code=None):
    if confirmation != "RESTORE":
        raise BackupError("Type RESTORE to confirm the selected restore point.")
    with store.lock():
        rollback_interrupted(store)
        if store.keyfile.exists() and not secrets.compare_digest(store.key(), key):
            raise BackupError("This Mac is configured for a different recovery code.")
        store.data.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with tempfile.TemporaryDirectory(
            dir=store.data.parent, prefix=".office-restore-"
        ) as tmp:
            work = Path(tmp)
            target = work / "data"
            manifest = unpack(source, work, target, key)
            prepare(target, manifest)
            if not store.keyfile.exists():
                if not code or not secrets.compare_digest(parse_code(code), key):
                    raise BackupError("Original recovery code required.")
                atomic_write(store.keyfile, code.strip())
                try:
                    previous = activate(store, target, manifest)
                except Exception:
                    if not store.journal.exists() and condition(store) != "ok":
                        store.keyfile.unlink(missing_ok=True)
                    raise
            else:
                previous = activate(store, target, manifest)
            return {
                "status": "restored",
                "previous": previous.name if previous else None,
            }
