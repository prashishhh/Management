"""Explicit first install. Never run automatically at server startup."""

import os
import secrets
import subprocess
import sys
from pathlib import Path

from config.settings import DATA, DB_FILE


def initialize():
    os.umask(0o077)
    if DATA.exists() and any(DATA.iterdir()):
        raise SystemExit(
            f"{DATA} is not empty. Refusing to initialize. Check existing data."
        )
    DATA.mkdir(parents=True, exist_ok=True)
    with (DATA / "secret").open("x") as secret:
        secret.write(secrets.token_urlsafe(64))
    DB_FILE.touch(exist_ok=False)
    subprocess.run(
        [sys.executable, str(Path(__file__).with_name("manage.py")), "migrate"],
        check=True,
    )


if __name__ == "__main__":
    initialize()
