import json
import os
import shutil
import sqlite3
import subprocess
import sys
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from backup import recovery
from backup.archive import digest
from backup.catalog import catalog, create, select, status
from backup.storage import BackupError, Store, parse_code

ROOT = Path(__file__).resolve().parents[2]


def run(folder, *args):
    env = {
        k: v for k, v in os.environ.items() if not k.startswith(("OFFICE_", "DJANGO_"))
    }
    subprocess.run(
        [sys.executable, *args],
        cwd=ROOT,
        check=True,
        env={
            **env,
            "OFFICE_DATA": str(folder),
            "DJANGO_SETTINGS_MODULE": "config.settings",
        },
        timeout=45,
    )


@pytest.fixture(scope="module")
def empty(tmp_path_factory):
    folder = tmp_path_factory.mktemp("fixture") / "office"
    run(folder, "initialize.py")
    return folder


@pytest.fixture(scope="module")
def seed(empty, tmp_path_factory):
    folder = tmp_path_factory.mktemp("seed") / "office"
    shutil.copytree(empty, folder)
    run(
        folder,
        "-c",
        """
import django,hashlib
django.setup()
from django.utils.timezone import now
from django.core.files.base import ContentFile
from accounts.models import User
from documents.models import Document
User.objects.create_superuser('owner',password='ValidPassword282!')
content=b'archived confidential attachment'
Document.objects.create(title='old record',category='file',file=ContentFile(content,name='a.pdf'),
    checksum=hashlib.sha256(content).hexdigest(),filename='a.pdf',archived_at=now())
""",
    )
    return folder


@pytest.fixture
def store(seed, tmp_path):
    s = Store(
        tmp_path / "office",
        tmp_path / "archives",
        tmp_path / "state",
        tmp_path / "cloud",
        tmp_path / "disk",
    )
    shutil.copytree(seed, s.data)
    s.cloud.mkdir()
    s.ssd.mkdir()
    s.setup()
    return s


def test_replace_mac_with_external_archive(store, tmp_path):
    file = create(store)
    assert file.read_bytes().startswith(b"WCB1")
    assert store.keyfile.stat().st_mode & 0o077 == 0
    assert not list(store.cloud.glob("*.partial"))
    assert file.read_bytes() == (store.cloud / file.name).read_bytes()
    second = Store(tmp_path / "new", tmp_path / "new_local", tmp_path / "new_state")
    code = store.keyfile.read_text()
    recovery.restore(second, store.ssd / file.name, parse_code(code), "RESTORE", code)
    assert recovery.condition(second, True) == "ok"
    assert second.key() == store.key()
    assert (second.data / "secret").read_text() != (store.data / "secret").read_text()
    assert (
        next((second.data / "media/documents").iterdir()).read_bytes()
        == b"archived confidential attachment"
    )
    assert (
        recovery.verify(second, file, second.key())["counts"]["documents_document"] == 1
    )


def test_wal_and_sessions(store):
    with closing(sqlite3.connect(store.db)) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("INSERT INTO django_session VALUES ('session','data','2035-01-01')")
        db.execute("UPDATE accounts_user SET username='newname'")
        db.commit()
        file = create(store)
    recovery.restore(store, file, store.key(), "RESTORE")
    with closing(sqlite3.connect(store.db)) as db:
        assert db.execute("SELECT username FROM accounts_user").fetchone() == (
            "newname",
        )
        assert not db.execute("SELECT * FROM django_session").fetchall()


@pytest.mark.parametrize(
    "error", ["code", "truncated", "tampered", "confirm", "different_key"]
)
def test_fail_closed(store, error):
    file = create(store)
    key = store.key()
    before = digest(store.db)
    if error == "tampered":
        body = bytearray(file.read_bytes())
        body[33] ^= 1
        file.write_bytes(body)
    elif error == "truncated":
        file.write_bytes(file.read_bytes()[:23])
    elif error == "code":
        with pytest.raises(BackupError):
            recovery.verify(store, file, os.urandom(32))
        return
    elif error == "different_key":
        key = os.urandom(32)
    with pytest.raises(BackupError):
        recovery.restore(store, file, key, "yes" if error == "confirm" else "RESTORE")
    assert digest(store.db) == before and not store.journal.exists()


@pytest.mark.parametrize(
    "damage", ["missing", "changed", "link", "unsafe_name", "database"]
)
def test_bad_live_records_leave_verified_backup(store, damage):
    file = create(store)
    media = next((store.data / "media/documents").iterdir())
    if damage == "database":
        store.db.write_bytes(b"bad")
    elif damage == "unsafe_name":
        with closing(sqlite3.connect(store.db)) as db:
            db.execute("UPDATE documents_document SET file='../secret'")
            db.commit()
    elif damage == "changed":
        media.write_bytes(b"changed")
    else:
        media.unlink()
        if damage == "link":
            media.symlink_to(store.data / "secret")
    with pytest.raises((BackupError, sqlite3.DatabaseError)):
        create(store)
    assert status(store)["status"] == "failed"
    assert [file] == list(store.local.glob("*.wcb"))
    assert recovery.verify(store, file, store.key())


def test_scheduled_copies_and_retention(store):
    start = datetime.now(UTC).replace(hour=0, minute=0)
    shutil.rmtree(store.ssd)
    pinned = create(store, "preupdate", start)
    first = create(store, "scheduled", start)
    assert not store.ssd.exists() and status(store)["status"] == "degraded"
    assert "daily" in first.name
    store.ssd.mkdir()
    retry = create(store, "scheduled", start + timedelta(minutes=15))
    assert (store.ssd / retry.name).is_file()
    assert retry == create(store, "scheduled", start + timedelta(minutes=30))
    assert "hourly" in create(store, "scheduled", start + timedelta(hours=2)).name
    for day in (1, 8, 400, 401):
        create(store, "scheduled", start + timedelta(days=day))
    assert pinned.exists() and not first.exists()
    assert len(list(store.ssd.glob("*.wcb"))) == 3
    assert len(list(store.cloud.glob("*.wcb"))) == 5
    assert "automatic" not in status(store)
    assert catalog(store)
    with pytest.raises(BackupError):
        select(store, "local", "../" + pinned.name)


def test_rollback_on_final_check(store, monkeypatch):
    archive = create(store)
    (store.data / "sentinel").touch()
    original = recovery.inspect_database

    def fail(path):
        if path == store.db:
            raise BackupError("simulated post-activation failure")
        return original(path)

    monkeypatch.setattr(recovery, "inspect_database", fail)
    with pytest.raises(BackupError, match="post-activation"):
        recovery.restore(store, archive, store.key(), "RESTORE")
    assert (store.data / "sentinel").exists() and not store.journal.exists()


def test_interrupted_activation(store):
    suffix = "a" * 24
    store.journal.write_text(
        json.dumps({"id": suffix, "data": str(store.data), "had_data": True})
    )
    store.data.rename(store.data.with_name("office.previous-" + suffix))
    store.data.mkdir()
    assert recovery.condition(store) == "interrupted"
    recovery.rollback_interrupted(store)
    assert recovery.condition(store) == "ok"


def test_reject_overlap_and_rekey(store):
    with pytest.raises(BackupError):
        Store(store.data, store.data / "nested", store.state)
    create(store)
    store.keyfile.unlink()
    with pytest.raises(BackupError):
        store.setup()


def test_http_recovery(empty, tmp_path):
    folder = tmp_path / "office"
    shutil.copytree(empty, folder)
    run(folder, "-c", "from backup.tests.browser_flow import exercise; exercise()")


def test_restore_settings_and_missing_ledger(store, monkeypatch):
    for key in ("PREFIX", "DIGITS", "YEAR"):
        monkeypatch.delenv("OFFICE_LETTER_" + key, raising=False)
    settings = {"LETTER_PREFIX": "WECAN", "LETTER_YEAR": "BS", "LETTER_DIGITS": 6}
    (store.data / "office-settings.json").write_text(json.dumps(settings))
    file = create(store)
    (store.state / "status.json").write_text("broken")
    assert status(store)["status"] == "metadata_error"
    (store.data / "office-settings.json").unlink()
    recovery.restore(store, file, store.key(), "RESTORE")
    assert json.loads((store.data / "office-settings.json").read_text()) == settings


def test_missing_payroll_table(store):
    with closing(sqlite3.connect(store.db)) as conn:
        conn.execute("DROP TABLE payroll_payrollentry")
    assert recovery.condition(store) == "database_unavailable"


def test_setup_expiry(store, monkeypatch):
    import time

    token = store.issue_token()
    assert store.valid_token(token)
    later = time.time() + 901
    monkeypatch.setattr(time, "time", lambda: later)
    assert not store.valid_token(token)


def test_new_or_replaced_destination_gets_copy_on_next_run(store, tmp_path):
    from dataclasses import replace

    now = datetime.now(UTC)
    first = create(store, "scheduled", now)
    replacement = tmp_path / "replacement"
    replacement.mkdir()
    store = replace(store, ssd=replacement)
    assert "ssd" not in status(store)["copies"]
    second = create(store, "scheduled", now)
    assert second != first
    assert (replacement / second.name).read_bytes() == second.read_bytes()
    (store.cloud / first.name).unlink()
    third = create(store, "scheduled", now + timedelta(hours=2))
    assert (store.cloud / third.name).read_bytes() == third.read_bytes()


def test_broken_numbering_config_is_never_saved_as_defaults(store):
    previous = create(store)
    (store.data / "office-settings.json").write_text('{"LETTER_PREFIX":')
    with pytest.raises(BackupError):
        create(store)
    assert previous.is_file()
    assert status(store)["status"] == "failed"


def test_missing_employee_directory_detected_before_backup(store):
    with closing(sqlite3.connect(store.db)) as db:
        db.execute("DROP TABLE employees_department")
    assert recovery.condition(store) == "database_unavailable"
    with pytest.raises(BackupError):
        create(store)


def test_backup_preserves_legacy_document_storage_key(store):
    folder = store.data / "media/documents"
    next(folder.iterdir()).rename(folder / "legacy")
    with closing(sqlite3.connect(store.db)) as db:
        db.execute("UPDATE documents_document SET file='documents/legacy'")
        db.commit()
    file = create(store)
    recovery.restore(store, file, store.key(), "RESTORE")
    assert (folder / "legacy").read_bytes() == b"archived confidential attachment"


def test_backup_from_first_release_restores_without_income(store, tmp_path):
    """v1.0.0 archives have no income tables. They must stay restorable."""
    env = {"OFFICE_DATA": str(store.data), "DJANGO_SETTINGS_MODULE": "config.settings"}
    for app, target in (("documents", "0002"), ("income", "zero")):
        subprocess.run(
            [sys.executable, "manage.py", "migrate", app, target],
            cwd=ROOT,
            check=True,
            capture_output=True,
            env={**os.environ, **env},
            timeout=45,
        )
    file = create(store)
    counts = recovery.verify(store, file, store.key())["counts"]
    assert "income_income" not in counts and counts["documents_document"] == 1
    recovery.restore(store, file, store.key(), "RESTORE")
    assert recovery.condition(store, True) == "ok"
    with closing(sqlite3.connect(store.db)) as db:
        assert db.execute("SELECT count(*) FROM income_income").fetchone() == (0,)
        assert db.execute("SELECT title FROM documents_document").fetchone() == (
            "old record",
        )


def test_income_is_counted_and_its_table_is_required(store):
    with closing(sqlite3.connect(store.db)) as db:
        db.execute("INSERT INTO income_incomecategory VALUES ('Services')")
        db.execute(
            "INSERT INTO income_income (created_at,updated_at,source,amount,date,"
            "payment_method,reference,notes,category_id) VALUES "
            "('2026-01-01','2026-01-01','Client',10,'2026-01-01','Cash','','','Services')"
        )
        db.commit()
    file = create(store)
    counts = recovery.verify(store, file, store.key())["counts"]
    assert counts["income_income"] == counts["income_incomecategory"] == 1
    recovery.restore(store, file, store.key(), "RESTORE")
    with closing(sqlite3.connect(store.db)) as db:
        assert db.execute("SELECT source FROM income_income").fetchone() == ("Client",)
        db.execute("PRAGMA foreign_keys=OFF")
        db.execute("DROP TABLE income_income")
        db.commit()
    assert recovery.condition(store) == "database_unavailable"


def test_failed_copy_says_why_and_clears_after_success(store):
    store.cloud.chmod(0o500)
    try:
        create(store)
    finally:
        store.cloud.chmod(0o700)
    shutil.rmtree(store.ssd)
    info = status(store)
    assert info["status"] == "degraded"
    assert "macOS did not allow access" in info["copies"]["icloud"]["reason"]
    assert str(store.cloud) not in json.dumps(info)
    create(store)
    copies = status(store)["copies"]
    assert "reason" not in copies["icloud"] and "error" not in copies["icloud"]
    assert "no longer exists" in copies["ssd"]["reason"]


def test_failed_backup_says_why(store):
    shutil.rmtree(store.data / "media")
    with pytest.raises(BackupError):
        create(store)
    assert "attachment is missing" in status(store)["failure"]["reason"]
