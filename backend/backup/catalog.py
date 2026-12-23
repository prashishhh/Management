import errno
import json
import os
import re
import secrets
import shutil
import stat
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

from .archive import build, digest, unpack
from .storage import BackupError, atomic_write, read_json, sync_dir

NAME = re.compile(r"(\d{8}T\d{6}Z)-(hourly|daily|manual|preupdate)-[0-9a-f]{12}\.wcb")
KINDS = ("manual", "preupdate", "hourly", "daily")


def available(folder):
    if not folder.is_dir() or folder.is_symlink():
        return False
    if folder.parts[:2] == ("/", "Volumes"):
        return len(folder.parts) >= 3 and Path(*folder.parts[:3]).is_mount()
    return True


def explain(exc):
    """A plain reason the owner can act on. Never includes private paths."""
    if isinstance(exc, BackupError):
        return str(exc)
    code = exc.errno if isinstance(exc, OSError) else None
    if code in (errno.EPERM, errno.EACCES):
        return (
            "macOS did not allow access to this folder. Allow WeCan in System "
            "Settings > Privacy & Security > Files and Folders, or choose the "
            "folder again."
        )
    if code in (errno.ENOSPC, errno.EDQUOT):
        return "There is not enough free space."
    if code == errno.EROFS:
        return "The destination is read-only."
    if code == errno.ENOENT:
        return "The folder no longer exists. Choose the folder again."
    if code in (errno.EDEADLK, errno.ETIMEDOUT, errno.EAGAIN):
        return "The folder is busy or still syncing. Try again shortly."
    if code:
        return f"macOS reported: {os.strerror(code)}."
    return f"Unexpected problem ({type(exc).__name__})."


def check_destination(folder):
    """Say why a destination cannot be used instead of only that it cannot."""
    if folder.is_symlink():
        raise BackupError("The destination is a link. Choose the real folder.")
    if folder.parts[:2] == ("/", "Volumes") and not (
        len(folder.parts) >= 3 and Path(*folder.parts[:3]).is_mount()
    ):
        raise BackupError("The external drive is not connected.")
    if not stat.S_ISDIR(folder.stat().st_mode):
        raise BackupError("The destination is not a folder. Choose the folder again.")


def catalog(store):
    result = []
    for label, folder in store.destinations.items():
        try:
            if not available(folder):
                continue
            for item in folder.glob("*.wcb"):
                if (
                    NAME.fullmatch(item.name)
                    and item.is_file()
                    and not item.is_symlink()
                ):
                    result.append(
                        {
                            "source": label,
                            "name": item.name,
                            "bytes": item.stat().st_size,
                        }
                    )
        except OSError:
            continue
    return sorted(result, key=lambda item: item["name"], reverse=True)


def select(store, source, name):
    folder = store.destinations.get(source)
    if not folder or not NAME.fullmatch(name) or not available(folder):
        raise BackupError("Invalid or unavailable restore point.")
    path = folder / name
    if path.is_symlink() or not path.is_file():
        raise BackupError("Restore point unavailable.")
    return path


def log(store, event, **fields):
    with (store.state / "history.jsonl").open("a") as stream:
        stream.write(
            json.dumps({"at": datetime.now(UTC).isoformat(), "event": event, **fields})
            + "\n"
        )
        stream.flush()
        os.fsync(stream.fileno())


def status(store):
    try:
        return _status(store)
    except (
        BackupError,
        OSError,
        KeyError,
        ValueError,
        AttributeError,
        TypeError,
        OverflowError,
    ):
        # A lost scheduling ledger must never block access to independent archives.
        return {"status": "metadata_error", "destinations": {}}


def current_copies(store, meta):
    """An earlier success only counts if the copy still exists on this destination."""
    copies = {}
    for label, info in meta.get("copies", {}).items():
        folder = store.destinations.get(label)
        if not folder or label == "local":
            continue
        if info.get("error"):
            copies[label] = info
            continue
        try:
            select(store, label, info.get("name", ""))
        except (BackupError, OSError):
            continue
        copies[label] = info
    return copies


def _status(store):
    meta = read_json(store.state / "status.json")
    last = meta.get("last_verified")
    meta["copies"] = current_copies(store, meta)
    if not store.keyfile.exists():
        state = "not_configured"
    elif not last:
        state = "pending"
    elif not (store.local / meta["name"]).is_file():
        state = "missing"
    elif datetime.now(UTC) - datetime.fromisoformat(last) > timedelta(hours=25):
        state = "overdue"
    else:
        state = "verified"
    if store.keyfile.exists() and meta.get("failure"):
        state = "failed"
    elif state == "verified" and (
        store.destinations.keys() - {"local"} != meta["copies"].keys()
        or any(s.get("error") for s in meta["copies"].values())
    ):
        state = "degraded"
    meta.pop("automatic", None)
    meta["destinations"] = {
        label: available(folder) for label, folder in store.destinations.items()
    }
    return {"status": state, **meta}


def publish(source, folder, name):
    check_destination(folder)
    final = folder / name
    if final.exists():
        raise BackupError("Refusing to overwrite a restore point.")
    with tempfile.NamedTemporaryFile(
        dir=folder, suffix=".partial", delete=False
    ) as out:
        tmp = Path(out.name)
        try:
            with source.open("rb") as src:
                shutil.copyfileobj(src, out)
            out.flush()
            os.fsync(out.fileno())
            if digest(tmp) != digest(source):
                raise BackupError("Backup copy mismatch.")
            os.rename(tmp, final)
            sync_dir(folder)
        finally:
            tmp.unlink(missing_ok=True)
    return final


def prune(store, metadata, now):
    # Only expire automatic local archives this installation verified and published.
    tracked = metadata.setdefault("automatic", {})
    current = sorted(
        (
            name
            for name in tracked
            if NAME.fullmatch(name) and (store.local / name).is_file()
        ),
        reverse=True,
    )
    keep = set(current[:2])
    days = set()
    months = set()
    for name in current:
        match = NAME.fullmatch(name)
        if match[2] not in ("hourly", "daily"):
            continue
        stamp = datetime.strptime(match[1], "%Y%m%dT%H%M%SZ").replace(tzinfo=UTC)
        age = now - stamp
        if (
            age < timedelta(hours=24)
            or (age < timedelta(days=30) and stamp.date() not in days)
            or (age < timedelta(days=366) and name[:6] not in months)
        ):
            keep.add(name)
        days.add(stamp.date())
        months.add(name[:6])
    for name in set(current) - keep:
        path = store.local / name
        if (
            NAME.fullmatch(name)[2] in ("daily", "hourly")
            and not path.is_symlink()
            and digest(path) == tracked[name]
        ):
            path.unlink()
            del tracked[name]


def create(store, kind="manual", now=None):
    with store.lock():
        if store.journal.exists():
            raise BackupError("Resolve interrupted restoration first.")
        now = now or datetime.now(UTC)
        state = store.state / "status.json"
        meta = read_json(state)
        try:
            key = store.key()
            meta["copies"] = current_copies(store, meta)
            if kind == "scheduled":
                previous = meta.get("last_scheduled")
                if (
                    previous
                    and meta.get("daily") == now.date().isoformat()
                    and (store.local / meta["name"]).is_file()
                    and not meta.get("failure")
                    and store.destinations.keys() - {"local"} == meta["copies"].keys()
                    and not any(c.get("error") for c in meta.get("copies", {}).values())
                ):
                    if now.strftime("%Y%m%d%H") == datetime.fromisoformat(
                        previous
                    ).strftime("%Y%m%d%H"):
                        return store.local / meta["name"]
                kind = (
                    "daily" if meta.get("daily") != now.date().isoformat() else "hourly"
                )
            if kind not in KINDS:
                raise BackupError("Unknown backup type.")
            name = (
                now.strftime("%Y%m%dT%H%M%SZ") + f"-{kind}-{secrets.token_hex(6)}.wcb"
            )
            store.local.mkdir(mode=0o700, parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=store.state) as folder:
                work = Path(folder)
                source = build(store, work, key, kind, now.isoformat())
                unpack(source, work, work / "test-restore", key)
                final = publish(source, store.local, name)
            meta.update(name=name, last_verified=now.isoformat())
            meta.pop("failure", None)
            if kind == "daily":
                meta["daily"] = now.date().isoformat()
            copies = meta.setdefault("copies", {})
            for label, dest in store.destinations.items():
                if label == "local":
                    continue
                info = copies.setdefault(label, {})
                last = info.get("last_copy")
                interval = timedelta(days=7 if label == "ssd" else 1)
                if (
                    kind != "manual"
                    and last
                    and now - datetime.fromisoformat(last) < interval
                    and not info.get("error")
                ):
                    continue
                try:
                    publish(final, dest, name)
                    copies[label] = {"name": name, "last_copy": now.isoformat()}
                except (BackupError, OSError) as exc:
                    info.update(
                        error="copy_failed",
                        reason=explain(exc),
                        failed_at=now.isoformat(),
                    )
            if kind in ("daily", "hourly"):
                meta["last_scheduled"] = now.isoformat()
                meta.setdefault("automatic", {})[name] = digest(final)
                prune(store, meta, now)
            atomic_write(state, json.dumps(meta))
            log(store, "backup", name=name, copies=copies)
            return final
        except Exception as exc:
            meta["failure"] = {
                "at": now.isoformat(),
                "error": type(exc).__name__,
                "reason": explain(exc),
            }
            atomic_write(state, json.dumps(meta))
            log(store, "backup_failed", error=type(exc).__name__)
            raise
