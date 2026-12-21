"""Exercise an expanded package without installing or launching any user agents."""

import argparse
import hashlib
import http.client
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path


class Reply:
    def __init__(self, response):
        self.status = response.status
        self.policy = (response.getheader("Content-Security-Policy") or "").encode()
        self.body = response.read()


def fetch(path):
    conn = http.client.HTTPConnection("127.0.0.1", 8000, timeout=3)
    try:
        conn.request("GET", path, headers={"Host": "wecanmanagement"})
        return Reply(conn.getresponse())
    finally:
        conn.close()


def check_server(payload, env, python):
    with subprocess.Popen(
        [python, "-I", "-B", "server.py"], cwd=payload, env=env
    ) as proc:
        try:
            for _ in range(70):
                if proc.poll() is not None:
                    raise RuntimeError("Packaged web server exited")
                try:
                    conn = http.client.HTTPConnection("127.0.0.1", 8000, timeout=3)
                    conn.request(
                        "GET",
                        "/api/v1/system/health/",
                        headers={"Host": "wecanmanagement"},
                    )
                    result = conn.getresponse()
                    assert result.getheader("X-WeCan-Release") == env["WECAN_VERSION"]
                    assert (
                        result.status == 503
                        and b"database_unavailable" in result.read()
                    )
                    conn.close()
                    page = fetch("/")
                    assert page.status == 200 and b'id="root"' in page.body
                    assert b"script-src 'self'" in page.policy
                    script = re.search(rb'src="(/assets/[^"]+[.]js)"', page.body)
                    bundle = fetch(script[1].decode())
                    assert bundle.status == 200
                    # The interface can still show recovery with no usable database.
                    assert b"Restore office records" in bundle.body
                    assert fetch("/backups").status == 200
                    assert fetch("/console/").status == 200
                    return
                except ConnectionRefusedError:
                    time.sleep(0.15)
            raise RuntimeError("Packaged web server timed out")
        finally:
            if proc.poll() is None:
                proc.terminate()


def smoke(package, serve):
    with package.open("rb") as stream:
        assert (
            hashlib.file_digest(stream, "sha256").hexdigest()
            == package.with_suffix(".sha256").read_text().split()[0]
        )
    with tempfile.TemporaryDirectory() as tmp:
        home = Path(tmp).resolve()
        expanded = home / "expanded"
        subprocess.run(["pkgutil", "--expand-full", package, expanded], check=True)
        payload = expanded / "Payload/WeCan Management.app/Contents/Resources"
        python = payload / "runtime/bin/python3.13"
        env = {
            k: v
            for k, v in os.environ.items()
            if not k.startswith(("OFFICE_", "DJANGO_", "WECAN_", "PYTHON", "GUNICORN_"))
        }
        env.update(
            HOME=str(home),
            OFFICE_DATA=str(home / "sample office"),
            DJANGO_SETTINGS_MODULE="config.settings",
            WECAN_VERSION=(payload / "version").read_text(),
            WECAN_LOG=str(home / "events.log"),
        )

        def run(*args):
            subprocess.run(
                [python, "-E", "-s", "-B", *args],
                env=env,
                cwd=payload / "backend",
                check=True,
                timeout=90,
            )

        run("initialize.py")
        run("manage.py", "check")
        test = (
            Path(__file__).resolve().parents[1] / "backend/backup/tests/browser_flow.py"
        )
        run("-c", test.read_text() + "\nexercise()")
        print(
            "Checksum, expanded runtime, first setup, backup, restore and session tests passed.",
            flush=True,
        )
        if serve:
            check_server(payload, env, python)
            print(
                "Packaged server served the interface and recovery with a corrupt database."
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument(
        "--serve", action="store_true", help="Requires a free loopback port 8000"
    )
    args = parser.parse_args()
    smoke(args.package.resolve(), args.serve)
