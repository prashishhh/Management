"""Recovery state lives outside both the installation and the live database."""

import base64
import binascii
import fcntl
import json
import os
import secrets
import tempfile
import time
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from pathlib import Path

_held = ContextVar("office_lock", default=None)


class BackupError(Exception):
    pass


@dataclass(frozen=True)
class Store:
    data: Path
    local: Path
    state: Path
    cloud: Path | None = None
    ssd: Path | None = None

    def __post_init__(self):
        paths = [self.data, self.state, *self.destinations.values()]
        for i, p in enumerate(paths):
            if (
                not p.is_absolute()
                or p == Path.home()
                or p.parent == p
                or p.is_symlink()
            ):
                raise BackupError("Choose dedicated absolute directories.")
            if any(
                p.resolve().is_relative_to(q.resolve())
                or q.resolve().is_relative_to(p.resolve())
                for q in paths[:i]
            ):
                raise BackupError(
                    "Live data, recovery state and destinations must be separate."
                )

    @classmethod
    def current(cls):
        from config.settings import DATA

        def optional(name):
            return Path(os.environ[name]).expanduser() if os.environ.get(name) else None

        return cls(
            DATA,
            optional("OFFICE_BACKUPS") or DATA.parent / "OfficeManagementBackups",
            optional("OFFICE_RECOVERY") or DATA.parent / "OfficeManagementRecovery",
            optional("OFFICE_ICLOUD"),
            optional("OFFICE_SSD"),
        )

    @property
    def db(self):
        return self.data / "office.sqlite3"

    @property
    def destinations(self):
        return {
            k: v
            for k, v in (
                ("local", self.local),
                ("icloud", self.cloud),
                ("ssd", self.ssd),
            )
            if v
        }

    @property
    def keyfile(self):
        return self.state / "recovery.key"

    @property
    def journal(self):
        return self.state / "restore.json"

    @contextmanager
    def lock(self, exclusive=True):
        if _held.get() == self.state:
            yield
            return
        self.state.mkdir(mode=0o700, parents=True, exist_ok=True)
        with (self.state / "office.lock").open("a") as stream:
            fcntl.flock(stream, fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH)
            token = _held.set(self.state) if exclusive else None
            try:
                yield
            finally:
                if token is not None:
                    _held.reset(token)

    def key(self):
        if not self.keyfile.is_file() or self.keyfile.is_symlink():
            raise BackupError("Backup setup or the original recovery code is required.")
        return parse_code(self.keyfile.read_text().strip())

    def setup(self):
        if self.keyfile.exists() or self.journal.exists():
            raise BackupError("Recovery is already configured or in progress.")
        if any(any(folder.glob("*.wcb")) for folder in self.destinations.values()):
            raise BackupError(
                "Existing backups found. Recover with the original code first."
            )
        code = secrets.token_urlsafe(32)
        atomic_write(self.keyfile, code)
        return code

    def issue_token(self):
        token = secrets.token_urlsafe(32)
        atomic_write(
            self.state / "setup.json",
            json.dumps({"token": token, "expires": time.time() + 900}),
        )
        return token

    def valid_token(self, token):
        entry = read_json(self.state / "setup.json")
        return bool(
            entry
            and entry["expires"] > time.time()
            and isinstance(token, str)
            and token.isascii()
            and secrets.compare_digest(entry["token"], token)
        )


def parse_code(code):
    try:
        if not isinstance(code, str) or len(code.strip()) != 43:
            raise ValueError
        key = base64.b64decode(code.strip() + "=", altchars=b"-_", validate=True)
        if base64.urlsafe_b64encode(key).decode().rstrip("=") != code.strip():
            raise ValueError
        return key
    except (ValueError, binascii.Error) as exc:
        raise BackupError("Invalid recovery code.") from exc


def read_json(path):
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text())
    except ValueError as exc:
        raise BackupError("Recovery metadata is damaged.") from exc


def sync_dir(folder):
    descriptor = os.open(folder, os.O_RDONLY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def atomic_write(path, text):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", delete=False) as stream:
        temp = Path(stream.name)
        try:
            stream.write(text)
            stream.flush()
            os.fsync(stream.fileno())
            os.replace(temp, path)
            sync_dir(path.parent)
        finally:
            temp.unlink(missing_ok=True)
