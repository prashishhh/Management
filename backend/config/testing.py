import tempfile
from pathlib import Path

from .settings import *  # noqa: F403
from .settings import DATABASES

SECRET_KEY = "tests-only"
DATABASES["default"]["NAME"] = ":memory:"
_uploads = tempfile.TemporaryDirectory()
MEDIA_ROOT = Path(_uploads.name)
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
