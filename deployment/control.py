"""Per-user installer. The privileged package never runs this script as root."""

import fcntl
import http.client
import json
import logging
import os
import plistlib
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path
from urllib.parse import quote

PAYLOAD = Path(__file__).resolve().parent
PREFIX = "local.wecan.management"
LOCAL = "http://127.0.0.1:8000/"
HOST = "wecanmanagement"
# The same server under an easier name, through one line in /etc/hosts.
ADDRESS = f"http://{HOST}:8000/"
# v1.0.0 used port 80 and a relay. The relay is stopped on upgrade, its hosts line
# is still used, and its shortcut is replaced.
OLD_ALIAS = f"http://{HOST}/"
SHORTCUTS = tuple(plistlib.dumps({"URL": url}) for url in (OLD_ALIAS, LOCAL, ADDRESS))
MARK = "127.0.0.1 wecanmanagement # WeCan Management"
ADD_HOST = """if /usr/bin/grep -Eq '(^|[[:space:]])wecanmanagement([[:space:]]|$)' /etc/hosts; then exit 1; fi
/usr/bin/printf '\\n127.0.0.1 wecanmanagement # WeCan Management\\n' >> /etc/hosts"""
REMOVE_HOST = "/usr/bin/sed -i '' '/^127[.]0[.]0[.]1 wecanmanagement # WeCan Management$/d' /etc/hosts"


def apple(script):
    return subprocess.run(
        ["/usr/bin/osascript", "-"],
        input=script,
        text=True,
        check=True,
        capture_output=True,
    ).stdout.strip()


def choose(text, *buttons):
    # Static dialog strings only. The first button always cancels.
    labels = ", ".join(json.dumps(s) for s in ("Cancel", *buttons))
    return apple(
        f'button returned of (display dialog {json.dumps(text)} buttons {{{labels}}} default button 1 with title "WeCan Management")'
    )


def hosts():
    return Path("/etc/hosts").read_text(errors="replace").splitlines()


def named():
    """Whether any active hosts line mentions the address."""
    return any(HOST in line.split("#")[0].split()[1:] for line in hosts())


def host_mapping(enable):
    # Only these two fixed commands can request administrator rights.
    command = ADD_HOST if enable else REMOVE_HOST
    apple(f"do shell script {json.dumps(command)} with administrator privileges")


def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(content)
        temp.flush()
        os.fsync(temp.fileno())
    os.replace(temp.name, path)


def python(release):
    return release / "runtime/bin/python3.13"


def reachable(version):
    """Whether the easy address reaches this server and nothing else."""
    try:
        # Without a hosts line the name could be looked up on the network.
        if not named():
            return False
        found = socket.getaddrinfo(HOST, 8000, type=socket.SOCK_STREAM)
        return {item[4][0] for item in found} == {"127.0.0.1"} and healthy(
            version, allow_recovery=True, host=HOST
        )
    except OSError:
        return False


def healthy(version, allow_recovery=False, host="127.0.0.1"):
    conn = http.client.HTTPConnection("127.0.0.1", 8000, timeout=2)
    try:
        conn.request(
            "GET",
            "/api/v1/system/health/",
            headers={"Host": host},
        )
        reply = conn.getresponse()
        return reply.getheader("X-WeCan-Release") == version and (
            reply.status == 200 or (allow_recovery and reply.status == 503)
        )
    except (OSError, http.client.HTTPException):
        return False
    finally:
        conn.close()


class Installer:
    def __init__(self, home):
        support = home / "Library/Application Support"
        self.root = support / "WeCanRuntime"
        self.data = support / "OfficeManagement"
        self.backups = support / "OfficeManagementBackups"
        self.agents = home / "Library/LaunchAgents"
        self.logs = home / "Library/Logs/WeCanManagement"
        self.shortcut = home / "Desktop/WeCan Management.webloc"
        self.domain = f"gui/{os.getuid()}"
        self.state = self.root / "installation.json"
        self.marker = self.root / "upgrade.json"

    def env(self, release):
        values = {
            "OFFICE_DATA": str(self.data),
            "OFFICE_BACKUPS": str(self.backups),
            "WECAN_VERSION": release.name,
            "WECAN_LOG": str(self.logs / "events.log"),
        }
        options = self.root / "options.json"
        if options.exists():
            config = json.loads(options.read_text())
            for key in (
                "OFFICE_ICLOUD",
                "OFFICE_SSD",
                "OFFICE_LETTER_PREFIX",
                "OFFICE_LETTER_DIGITS",
                "OFFICE_LETTER_YEAR",
            ):
                if key in config:
                    values[key] = str(config[key])
        return values

    def run(self, release, *args, data=None):
        env = {**os.environ, **self.env(release)}
        if data:
            env["OFFICE_DATA"] = str(data)
        return subprocess.run(
            [python(release), "-E", "-s", "-B", *args],
            cwd=release / "backend",
            env=env,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()

    def definition(self, release, job):
        label = f"{PREFIX}.{job}"
        args = {
            "web": ["-I", "-B", "server.py"],
            "backup": ["-E", "-s", "-B", "backend/office_backup.py", "scheduled"],
            "monitor": ["-I", "-B", "control.py", "monitor"],
        }[job]
        config = {
            "Label": label,
            "ProgramArguments": [str(python(release)), *args],
            "WorkingDirectory": str(release),
            "EnvironmentVariables": self.env(release),
            "RunAtLoad": True,
            "Umask": 0o077,
            "ThrottleInterval": 30,
            "StandardErrorPath": str(self.logs / f"{job}.log"),
            "ExitTimeOut": 60,
        }
        if job == "web":
            config["KeepAlive"] = True
        else:
            config["StartInterval"] = 3600 if job == "backup" else 300
        return config

    def launch(self, *args, check=True):
        return subprocess.run(
            ["/bin/launchctl", *args], capture_output=True, check=check
        )

    def stop(self):
        # "alias" is the v1.0.0 port 80 relay. It must not outlive an upgrade.
        for job in ("monitor", "backup", "alias", "web"):
            label = f"{PREFIX}.{job}"
            path = self.agents / (label + ".plist")
            if path.exists():
                service = f"{self.domain}/{label}"
                if self.launch("print", service, check=False).returncode == 0:
                    self.launch("bootout", service)
                    for _ in range(120):
                        if self.launch("print", service, check=False).returncode:
                            break
                        time.sleep(0.5)
                    else:
                        raise RuntimeError("Service failed to stop")
                path.unlink()

    def boot(self, release, job):
        config = self.definition(release, job)
        path = self.agents / (config["Label"] + ".plist")
        write(path, plistlib.dumps(config))
        self.launch("bootstrap", self.domain, str(path))

    def start(self, release, recovery=False):
        self.boot(release, "web")
        for _ in range(60):
            if healthy(release.name, allow_recovery=recovery):
                break
            time.sleep(0.25)
        else:
            raise RuntimeError("Local server health check failed")
        for job in ("monitor", "backup"):
            self.boot(release, job)
        # v1.0.0 reads "alias", so keep the key for anyone returning to it.
        write(
            self.state, json.dumps({"version": release.name, "alias": False}).encode()
        )

    def installed(self):
        if not self.state.exists():
            return None
        config = json.loads(self.state.read_text())
        return self.root / "releases" / config["version"]

    def stage(self):
        release = self.root / "releases" / (PAYLOAD / "version").read_text().strip()
        if not release.exists():
            release.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=release.parent) as temp:
                candidate = Path(temp) / "release"
                shutil.copytree(PAYLOAD, candidate, symlinks=True)
                candidate.rename(release)
        return release

    def rollback(self):
        state = json.loads(self.marker.read_text())
        previous = self.root / "releases" / state["version"]
        cold = self.root / state["cold"]
        self.stop()
        if cold.exists():
            if self.data.exists():
                self.data.rename(self.root / f"failed-{time.time_ns()}")
            cold.rename(self.data)
        # If the original database was already missing or unreadable, the
        # previous release must still be able to serve its recovery console.
        self.start(previous, recovery=True)
        self.marker.unlink()

    def upgrade(self, old, new):
        # Existing server is stopped before touching live storage. Pin a verified
        # independent archive first, then migrate an offline copy, never the original.
        cold = self.root / f"pre-update-{time.time_ns()}"
        write(
            self.marker,
            json.dumps(
                {"version": old.name, "alias": False, "cold": cold.name}
            ).encode(),
        )
        try:
            self.stop()
            archive = self.run(old, "office_backup.py", "create", "--kind", "preupdate")
            if not Path(archive).is_file():
                raise RuntimeError("Verified backup unavailable")
            with tempfile.TemporaryDirectory(dir=self.root) as temp:
                stage = Path(temp) / "data"
                shutil.copytree(self.data, stage, symlinks=True)
                self.run(new, "manage.py", "migrate", "--noinput", data=stage)
                self.run(new, "manage.py", "migrate", "--check", data=stage)
                self.run(new, "manage.py", "check", data=stage)
                self.data.rename(cold)
                stage.rename(self.data)
                self.start(new)
            self.marker.unlink()
        except Exception:
            self.rollback()
            raise

    def open(self, release):
        if not healthy(release.name, allow_recovery=True):
            raise RuntimeError("Local server unavailable")
        url = ADDRESS if reachable(release.name) else LOCAL
        if url == LOCAL and named():
            apple(
                f'display alert "Opening the usual address" message "{ADDRESS} is not available right now, so WeCan Management opens at {LOCAL} instead. Your records are the same at both addresses."'
            )
        if self.shortcut.parent.is_dir() and (
            not self.shortcut.exists() or self.shortcut.read_bytes() in SHORTCUTS
        ):
            write(self.shortcut, plistlib.dumps({"URL": url}))
        token = self.run(release, "office_backup.py", "setup-token")
        if token:
            url += "#setup=" + quote(token, safe="")
        # Use stdin for setup tokens. No token is ever stored in the shortcut.
        apple("open location " + json.dumps(url))

    def options(self):
        path = self.root / "options.json"
        return json.loads(path.read_text()) if path.exists() else {}

    def address(self, ask_again=False):
        """Offer the easy address once. It is optional, so nothing here is fatal."""
        options = self.options()
        if named() or (options.get("ADDRESS") == "off" and not ask_again):
            return
        choice = choose(
            f"Use the easy address {ADDRESS} on this Mac? Your Mac asks for its password once. {LOCAL} keeps working either way.",
            "Not now",
            "Enable",
        )
        if choice == "Enable":
            try:
                host_mapping(True)
            except subprocess.CalledProcessError:
                logging.warning("The easy address was not enabled")
                return
        if choice != "Cancel":
            options["ADDRESS"] = "on" if choice == "Enable" else "off"
            write(self.root / "options.json", json.dumps(options).encode())

    def destinations(self):
        path = self.root / "options.json"
        options = self.options()
        for label, key, base in (
            (
                "iCloud Drive",
                "OFFICE_ICLOUD",
                self.root.parent.parent / "Mobile Documents/com~apple~CloudDocs",
            ),
            ("external SSD", "OFFICE_SSD", Path("/Volumes")),
        ):
            current = "enabled" if options.get(key) else "off"
            choice = choose(
                f"Encrypted copies to {label} (currently {current}). Choose a dedicated folder to enable, or keep the setting.",
                "Keep",
                "Configure",
            )
            if choice == "Cancel":
                return False
            if choice == "Keep":
                continue
            choice = choose(
                f"Automatically copy encrypted archives to {label} when available?",
                "Disable",
                "Select folder",
            )
            if choice == "Cancel":
                return False
            if choice == "Disable":
                options.pop(key, None)
                continue
            folder = Path(
                apple(
                    'POSIX path of (choose folder with prompt "Choose a dedicated existing backup folder")'
                )
            ).resolve()
            base = base.resolve()
            if not folder.is_dir() or not folder.is_relative_to(base) or folder == base:
                raise ValueError("Select a dedicated folder under " + str(base))
            if key == "OFFICE_SSD" and (
                folder.parent == base
                or not (base / folder.relative_to(base).parts[0]).is_mount()
            ):
                raise ValueError("Select a folder on a mounted volume")
            options[key] = str(folder)
        write(path, json.dumps(options).encode())
        return True

    def interact(self):
        if self.marker.exists():
            if (
                choose(
                    "Interrupted update. Return to the previous installation?",
                    "Roll back",
                )
                == "Roll back"
            ):
                self.rollback()
            return
        old = self.installed()
        if old and old.name == (PAYLOAD / "version").read_text().strip():
            action = choose(
                "Open the local service or manage this installation.", "Manage", "Open"
            )
            if action == "Cancel":
                return
            if action == "Manage":
                action = choose(
                    "Stopping services preserves your data and backups.",
                    "Uninstall",
                    "Restart",
                )
                if action == "Cancel":
                    return
                if action == "Restart":
                    choice = choose(
                        "Restart with current settings or change backup destinations?",
                        "Restart",
                        "Backups",
                    )
                    if choice == "Cancel" or (
                        choice == "Backups" and not self.destinations()
                    ):
                        return
                self.stop()
                if action == "Uninstall":
                    if (
                        MARK in hosts()
                        and choose(
                            "Remove the wecanmanagement address from /etc/hosts using administrator approval?",
                            "Keep",
                            "Remove",
                        )
                        == "Remove"
                    ):
                        host_mapping(False)
                    if (
                        self.shortcut.exists()
                        and self.shortcut.read_bytes() in SHORTCUTS
                    ):
                        self.shortcut.unlink()
                    self.state.unlink(missing_ok=True)
                    apple(
                        'display alert "Services removed" message "Data, backups and old releases were preserved. You can move WeCan Management.app to Trash."'
                    )
                    return
            if not healthy(old.name, allow_recovery=True):
                self.stop()
                self.start(self.stage(), recovery=True)
            self.address(ask_again=action == "Restart")
            self.open(old)
            return
        release = self.stage()
        if old:
            if release.name < old.name:
                raise RuntimeError("Downgrade refused")
            choice = choose(
                "An update is available. Enable backups first. Open the current version for setup or recovery.",
                "Open current",
                "Update",
            )
            if choice == "Open current":
                if not healthy(old.name, allow_recovery=True):
                    self.stop()
                    self.start(old, recovery=True)
                self.open(old)
                return
            if choice != "Update":
                return
            self.upgrade(old, release)
        else:
            existing = (self.data / "office.sqlite3").is_file()
            history = any(
                path.exists()
                for path in [
                    self.data,
                    self.backups,
                    self.data.parent / "OfficeManagementRecovery",
                ]
            )
            if not history:
                action = choose(
                    "Start a new office or recover an existing backup?",
                    "Recover",
                    "New office",
                )
                if action == "Cancel":
                    return
                if action == "New office":
                    self.run(release, "initialize.py")
            elif (
                existing
                and choose(
                    "Reconnect to existing records without overwriting them?",
                    "Reconnect",
                )
                != "Reconnect"
            ):
                return
            elif (
                not existing
                and choose("Existing storage detected. Open recovery mode?", "Recover")
                != "Recover"
            ):
                return
            if not self.destinations():
                return
            self.stop()
            try:
                self.start(release, recovery=True)
            except Exception:
                self.stop()
                raise
        self.address()
        self.open(release)


def main():
    if os.getuid() == 0:
        raise SystemExit("Run as the logged-in office user, not root.")
    os.umask(0o077)
    installer = Installer(Path.home())
    for path in (installer.logs, installer.root):
        path.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        handlers=[
            RotatingFileHandler(
                installer.logs / "control.log", maxBytes=1048576, backupCount=3
            )
        ],
    )
    with (installer.root / "install.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        if sys.argv[1:] == ["monitor"]:
            release = installer.installed()
            if release and not healthy(release.name):
                logging.warning("Service unavailable or in recovery mode")
            return
        try:
            installer.interact()
        except Exception as error:
            # Avoid logging subprocess output, which may contain credentials.
            logging.error("Installation action failed: %s", error)
            apple(
                'display alert "WeCan Management could not finish setup" message "Check ~/Library/Logs/WeCanManagement/control.log and try again. Never delete the office data directory." as critical'
            )
            raise SystemExit(1) from None


if __name__ == "__main__":
    main()
