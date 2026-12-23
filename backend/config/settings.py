import json
import os
import secrets
from pathlib import Path

DATA = (
    Path(
        os.environ.get("OFFICE_DATA", "~/Library/Application Support/OfficeManagement")
    )
    .expanduser()
    .resolve()
)


def live_secret():
    try:
        return (
            os.environ.get("OFFICE_SECRET_KEY") or (DATA / "secret").read_text().strip()
        )
    except (OSError, UnicodeError):
        return ""


# Recovery remains available with no live data. Normal routes require a persistent key.
SECRET_KEY = live_secret() or secrets.token_urlsafe(64)
DEBUG = False
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "wecanmanagement"]
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "rest_framework",
    "drf_spectacular",
    "accounts",
    "employees",
    "expenses",
    "income",
    "letters",
    "documents",
    "payroll",
    "audit",
    "reports",
]
CSRF_FAILURE_VIEW = "accounts.middleware.csrf_failure"
MIDDLEWARE = [
    "accounts.middleware.private_responses",
    "django.middleware.security.SecurityMiddleware",
    "backup.middleware.guard",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation." + name}
    for name in (
        "UserAttributeSimilarityValidator",
        "MinimumLengthValidator",
        "CommonPasswordValidator",
        "NumericPasswordValidator",
    )
]
SESSION_COOKIE_AGE = 3600
SESSION_SAVE_EVERY_REQUEST = True
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = "Strict"
TIME_ZONE = "Asia/Kathmandu"
USE_TZ = True
MEDIA_ROOT = DATA / "media"
FILE_UPLOAD_PERMISSIONS = 0o600
FILE_UPLOAD_DIRECTORY_PERMISSIONS = 0o700
DB_FILE = DATA / "office.sqlite3"
# The installer bundles the built interface beside the backend. A checkout uses the Vite build.
_BACKEND = Path(__file__).resolve().parents[1]
WEBAPP_DIR = Path(
    os.environ.get("OFFICE_WEBAPP")
    or (
        _BACKEND / "webapp"
        if (_BACKEND / "webapp").is_dir()
        else _BACKEND.parent / "frontend" / "dist"
    )
)
# Refuse to create an empty replacement if the live database disappears.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": DB_FILE.as_uri() + "?mode=rw",
        "OPTIONS": {"timeout": 10, "transaction_mode": "IMMEDIATE"},
    }
}
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication"
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_FILTER_BACKENDS": ["rest_framework.filters.SearchFilter"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "NUM_PROXIES": 0,
    "DEFAULT_THROTTLE_RATES": {"login": "10/min", "password_change": "5/min"},
}
SPECTACULAR_SETTINGS = {
    "SERVE_PERMISSIONS": ["accounts.permissions.OwnerOnly"],
    "TITLE": "Office Management",
    "VERSION": "1.1",
    "COMPONENT_SPLIT_REQUEST": True,
}


def office_settings(folder=DATA):
    try:
        cfg = json.loads((folder / "office-settings.json").read_text())
        if (
            not isinstance(cfg, dict)
            or not isinstance(cfg.get("LETTER_PREFIX"), str)
            or not isinstance(cfg.get("LETTER_YEAR"), str)
            or type(cfg.get("LETTER_DIGITS")) is not int
        ):
            raise ValueError("Incomplete letter settings")
    except FileNotFoundError:
        cfg = {}
    except (OSError, ValueError):
        # Do not silently issue a different sequence or back up invented settings.
        cfg = {"LETTER_PREFIX": "", "LETTER_YEAR": "", "LETTER_DIGITS": 0}
    try:
        digits = int(
            os.environ.get("OFFICE_LETTER_DIGITS", cfg.get("LETTER_DIGITS", 4))
        )
    except (ValueError, TypeError, OverflowError):
        # Block issuing references with damaged settings while keeping recovery available.
        digits = 0
    return {
        "LETTER_PREFIX": str(
            os.environ.get("OFFICE_LETTER_PREFIX", cfg.get("LETTER_PREFIX", "OFF"))
        ).upper(),
        "LETTER_YEAR": str(
            os.environ.get("OFFICE_LETTER_YEAR", cfg.get("LETTER_YEAR", "AD"))
        ).upper(),
        "LETTER_DIGITS": digits,
    }


globals().update(office_settings())
