import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.test import Client


@pytest.mark.django_db
def test_missing_database(settings, tmp_path):
    settings.DB_FILE = tmp_path / "absent.sqlite3"
    response = Client().get("/api/v1/system/health/")
    assert response.status_code == 503
    assert not settings.DB_FILE.exists()


def test_first_install_and_missing_db(tmp_path):
    backend = Path(__file__).resolve().parents[1]
    env = dict(
        os.environ, OFFICE_DATA=str(tmp_path), DJANGO_SETTINGS_MODULE="config.settings"
    )

    def run(*args):
        return subprocess.run(
            [sys.executable, *args],
            env=env,
            cwd=backend,
            capture_output=True,
            check=False,
        )

    assert run("initialize.py").returncode == 0
    assert run("initialize.py").returncode != 0
    assert run("manage.py", "migrate", "--check").returncode == 0
    db = tmp_path / "office.sqlite3"
    db.rename(tmp_path / "saved.sqlite3")
    assert run("manage.py", "migrate", "--check").returncode != 0
    assert not db.exists()
