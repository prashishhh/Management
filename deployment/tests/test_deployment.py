import json
import plistlib
import sqlite3
import subprocess
import sys

import pytest

from deployment import build, control


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.delenv("DJANGO_SETTINGS_MODULE", raising=False)
    monkeypatch.delenv("OFFICE_RECOVERY", raising=False)
    app = control.Installer(tmp_path / "Fake Home")
    app.root.mkdir(parents=True)
    app.shortcut.parent.mkdir(parents=True)
    monkeypatch.setattr(
        app, "launch", lambda *a, **kw: pytest.fail("Never load agents during tests")
    )
    monkeypatch.setattr(control, "apple", lambda script: pytest.fail("No live dialog"))
    monkeypatch.setattr(control, "hosts", lambda: ["127.0.0.1 localhost"])
    return app


def release(app, version):
    folder = app.root / "releases" / version
    build.copy_backend(folder / "backend")
    return folder


@pytest.mark.parametrize("job", ["monitor", "web", "backup"])
def test_agents(app, job):
    config = app.definition(app.root / "release with spaces", job)
    assert plistlib.loads(plistlib.dumps(config)) == config
    assert config["Umask"] == 63
    assert config["EnvironmentVariables"]["OFFICE_BACKUPS"] == str(app.backups)
    assert config["EnvironmentVariables"]["OFFICE_DATA"] == str(app.data)
    assert config["ProgramArguments"][0].endswith(
        "/release with spaces/runtime/bin/python3.13"
    )
    if job == "backup":
        assert config["StartInterval"] == 3600
    elif job == "monitor":
        assert config["StartInterval"] == 300
    else:
        assert config["KeepAlive"]


def test_no_overwrite_unrelated_files(app, monkeypatch):
    monkeypatch.setattr(control, "healthy", lambda *a, **kw: True)
    monkeypatch.setattr(app, "run", lambda *a: "private-token")
    opened = []
    monkeypatch.setattr(control, "apple", opened.append)
    app.open(app.root)
    assert "private-token" in opened[0]
    assert plistlib.loads(app.shortcut.read_bytes()) == {"URL": control.LOCAL}
    app.shortcut.write_text("Other shortcut")
    app.open(app.root)
    assert app.shortcut.read_text() == "Other shortcut"


def test_recovery_only_no_initialization(app, monkeypatch):
    app.backups.mkdir()
    monkeypatch.setattr(app, "stage", lambda: app.root / "test")
    monkeypatch.setattr(app, "run", lambda *args: pytest.fail("Should not initialize"))
    monkeypatch.setattr(app, "open", lambda *a: None)
    monkeypatch.setattr(app, "start", lambda *a, **kw: kw["recovery"])
    answers = iter(["Recover", "Keep", "Keep", "Not now"])
    monkeypatch.setattr(control, "choose", lambda *a: next(answers))
    app.interact()
    assert not app.data.exists()


def test_package_excludes_sensitive_files(app, tmp_path, monkeypatch):
    source = tmp_path / "project/backend"
    source.mkdir(parents=True)
    for name in (
        "manage.py",
        "secret",
        "office.sqlite3",
        ".env",
        "private.wcb",
        "token.json",
        "test_file.py",
    ):
        (source / name).touch()
    monkeypatch.setattr(build, "ROOT", source.parent)
    build.copy_backend(app.root)
    assert list(app.root.iterdir()) == [app.root / "manage.py"]


@pytest.mark.parametrize("failure", [None, "database", "server", "backup"])
def test_verified_upgrade_and_rollback(app, failure, monkeypatch):
    old = release(app, "1")
    new = release(app, "2")
    monkeypatch.setattr(control, "python", lambda release: sys.executable)
    app.run(old, "initialize.py")
    app.run(
        old,
        "manage.py",
        "shell",
        "-c",
        "from accounts.models import User;User.objects.create_superuser('owner',password=None)",
    )
    assert not app.run(old, "office_backup.py", "setup-token")
    if failure != "backup":
        app.run(old, "office_backup.py", "setup")
    app.state.write_text(json.dumps({"version": "1", "alias": False}))
    if failure == "database":
        (new / "backend/manage.py").write_text("raise SystemExit(1)")
    starts = []

    def start(folder, recovery=False):
        starts.append(folder)
        if folder == new and failure == "server":
            (app.data / "post-upgrade-marker").touch()
            raise RuntimeError
        app.state.write_text(json.dumps({"version": folder.name, "alias": False}))

    monkeypatch.setattr(app, "start", start)
    if failure:
        with pytest.raises((RuntimeError, subprocess.CalledProcessError)):
            app.upgrade(old, new)
        assert starts[-1] == old
        assert not (app.data / "post-upgrade-marker").exists()
    else:
        app.upgrade(old, new)
        assert starts == [new]
    assert not app.marker.exists()
    with sqlite3.connect(app.data / "office.sqlite3") as connection:
        assert connection.execute("SELECT username FROM accounts_user").fetchone() == (
            "owner",
        )
    if failure != "backup":
        backup = next(app.backups.glob("*-preupdate-*.wcb"))
        app.run(old, "office_backup.py", "verify", str(backup), "--local-key")


def test_interrupted_update_between_renames(app, monkeypatch):
    old = release(app, "1")
    cold = app.root / "pre-update-1"
    cold.mkdir()
    (cold / "secret").write_text("previous")
    app.marker.write_text(
        json.dumps({"version": "1", "alias": False, "cold": cold.name})
    )
    started = []
    monkeypatch.setattr(
        app, "start", lambda folder, recovery=False: started.append(folder)
    )
    app.rollback()
    assert started == [old] and (app.data / "secret").read_text() == "previous"
    assert not app.marker.exists()


def test_recovery_before_upgrade(app, monkeypatch, tmp_path):
    payload = tmp_path / "payload"
    payload.mkdir()
    (payload / "version").write_text("2")
    monkeypatch.setattr(control, "PAYLOAD", payload)
    old = release(app, "1")
    app.state.write_text(json.dumps({"version": "1", "alias": False}))
    monkeypatch.setattr(control, "healthy", lambda *args, **kwargs: False)
    monkeypatch.setattr(control, "choose", lambda *args: "Open current")
    calls = []
    monkeypatch.setattr(
        app, "start", lambda release, recovery: calls.append((release, recovery))
    )
    monkeypatch.setattr(app, "open", lambda release: calls.append((release, "opened")))
    app.interact()
    assert calls == [(old, True), (old, "opened")] and not app.marker.exists()


def test_failed_update_can_return_to_recovery_without_database(app, monkeypatch):
    old = release(app, "1")
    new = release(app, "2")

    def failed_backup(*args):
        raise RuntimeError("No database")

    monkeypatch.setattr(app, "run", failed_backup)
    starts = []
    monkeypatch.setattr(
        app,
        "start",
        lambda folder, recovery=False: starts.append((folder, recovery)),
    )
    with pytest.raises(RuntimeError, match="No database"):
        app.upgrade(old, new)
    assert starts == [(old, True)]
    assert not app.marker.exists() and not app.data.exists()


@pytest.mark.parametrize("change", ["bytes", "executable", "link", "missing"])
def test_payload_verification_rejects_packaging_errors(tmp_path, monkeypatch, change):
    root = tmp_path / "root"
    expanded = tmp_path / "expanded"
    payload = expanded / "Payload"
    for folder in (root, payload):
        folder.mkdir(parents=True)
        (folder / "app").write_bytes(b"runtime")
        (folder / "app").chmod(0o755)
        (folder / "link").symlink_to("app")
    monkeypatch.setattr(build, "run", lambda *args: None)
    build.verify_payload(root, "example.pkg", expanded)
    if change == "bytes":
        (payload / "app").write_bytes(b"changed")
    elif change == "executable":
        (payload / "app").chmod(0o644)
    elif change == "link":
        (payload / "link").unlink()
        (payload / "link").symlink_to("other")
    else:
        (payload / "app").unlink()
    with pytest.raises(RuntimeError, match="Package differs"):
        build.verify_payload(root, "example.pkg", expanded)


def test_old_port_80_relay_is_stopped_and_its_shortcut_replaced(app, monkeypatch):
    relay = app.agents / f"{control.PREFIX}.alias.plist"
    relay.parent.mkdir(parents=True)
    relay.write_text("v1.0.0 relay")
    monkeypatch.setattr(control.time, "sleep", lambda *a: None)
    calls = []
    loaded = {f"{app.domain}/{control.PREFIX}.alias"}

    def launch(action, *args, check=True):
        calls.append((action, *args))
        if action == "bootout":
            loaded.discard(args[0])
        found = action != "print" or args[0] in loaded
        return subprocess.CompletedProcess(args, 0 if found else 1)

    monkeypatch.setattr(app, "launch", launch)
    app.stop()
    assert ("bootout", f"{app.domain}/{control.PREFIX}.alias") in calls
    assert not relay.exists() and not loaded

    app.shortcut.write_bytes(plistlib.dumps({"URL": control.OLD_ALIAS}))
    monkeypatch.setattr(control, "healthy", lambda *a, **kw: True)
    monkeypatch.setattr(app, "run", lambda *a: "")
    opened = []
    monkeypatch.setattr(control, "apple", opened.append)
    app.open(app.root)
    assert plistlib.loads(app.shortcut.read_bytes()) == {"URL": control.LOCAL}
    assert opened == [f'open location "{control.LOCAL}"']


def test_easy_address_opens_only_when_it_reaches_this_server(app, monkeypatch):
    monkeypatch.setattr(app, "run", lambda *a: "")
    opened = []
    monkeypatch.setattr(control, "apple", opened.append)
    checked = []

    def healthy(version, allow_recovery=False, host="127.0.0.1"):
        checked.append(host)
        return True

    monkeypatch.setattr(control, "healthy", healthy)
    found = ["127.0.0.1"]
    monkeypatch.setattr(
        control.socket,
        "getaddrinfo",
        lambda *a, **kw: [(2, 1, 6, "", (ip, 8000)) for ip in found],
    )

    def shortcut():
        return plistlib.loads(app.shortcut.read_bytes())["URL"]

    # The line v1.0.0 added is reused, and its port 80 shortcut is replaced.
    monkeypatch.setattr(control, "hosts", lambda: ["", control.MARK])
    app.shortcut.write_bytes(plistlib.dumps({"URL": control.OLD_ALIAS}))
    app.open(app.root)
    assert opened == [f'open location "{control.ADDRESS}"']
    assert shortcut() == control.ADDRESS == "http://wecanmanagement:8000/"
    assert control.HOST in checked

    # Another computer must never be opened. Say so once and use localhost.
    for other in (["10.0.0.9"], ["127.0.0.1", "10.0.0.9"], []):
        found[:] = other
        opened.clear()
        app.open(app.root)
        assert "display alert" in opened[0] and control.LOCAL in opened[0]
        assert opened[1:] == [f'open location "{control.LOCAL}"']
        assert shortcut() == control.LOCAL

    # Without the line there is no lookup and no message.
    monkeypatch.setattr(control, "hosts", lambda: ["# 127.0.0.1 wecanmanagement"])
    monkeypatch.setattr(
        control.socket, "getaddrinfo", lambda *a, **kw: pytest.fail("No lookup")
    )
    opened.clear()
    app.open(app.root)
    assert opened == [f'open location "{control.LOCAL}"']


def test_easy_address_is_offered_once_and_never_blocks(app, monkeypatch):
    asked, commands = [], []
    answer = ["Not now"]

    def choose(*args):
        asked.append(args)
        return answer[0]

    monkeypatch.setattr(control, "choose", choose)
    monkeypatch.setattr(control, "apple", commands.append)
    (app.root / "options.json").write_text(json.dumps({"OFFICE_SSD": "/Volumes/A/b"}))
    app.address()
    app.address()
    assert len(asked) == 1 and not commands
    assert app.options() == {"OFFICE_SSD": "/Volumes/A/b", "ADDRESS": "off"}
    assert "ADDRESS" not in app.env(app.root)

    # Restart offers it again. A cancelled password leaves the app usable.
    answer[0] = "Enable"

    def cancelled(script):
        raise subprocess.CalledProcessError(1, "osascript")

    monkeypatch.setattr(control, "apple", cancelled)
    app.address(ask_again=True)
    assert len(asked) == 2 and app.options()["ADDRESS"] == "off"

    monkeypatch.setattr(control, "apple", commands.append)
    app.address(ask_again=True)
    assert "administrator privileges" in commands[0] and "/etc/hosts" in commands[0]
    assert app.options()["ADDRESS"] == "on"

    # Nothing is asked when the line is already there, as after v1.0.0.
    monkeypatch.setattr(control, "hosts", lambda: [control.MARK])
    app.address(ask_again=True)
    assert len(asked) == 3


def test_hosts_commands_change_only_their_own_line(tmp_path):
    path = tmp_path / "hosts"
    original = "127.0.0.1 localhost\n10.0.0.5 printer"
    path.write_text(original)

    def shell(command):
        command = command.replace("/etc/hosts", str(path))
        return subprocess.run(["/bin/sh", "-c", command], check=False).returncode

    assert shell(control.ADD_HOST) == 0
    assert path.read_text().splitlines() == [*original.splitlines(), control.MARK]
    assert shell(control.ADD_HOST) == 1
    assert shell(control.REMOVE_HOST) == 0
    assert path.read_text().splitlines() == original.splitlines()
