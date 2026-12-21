"""Serve the built React interface from the same origin as the API."""

import mimetypes
import re

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

ASSET = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(js|css|svg|png|woff2|ico)")
POLICY = "; ".join(
    (
        "default-src 'self'",
        "script-src 'self'",
        # React sets dynamic widths and colours through style attributes.
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "connect-src 'self'",
        "font-src 'self'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
    )
)


def folder():
    return settings.WEBAPP_DIR


def built():
    return (folder() / "index.html").is_file()


@never_cache
@require_GET
def index(request, path=""):
    if not built():
        # Development and API-only installs keep the standalone setup console.
        from backup.views import console

        return console(request)
    response = HttpResponse((folder() / "index.html").read_bytes())
    response["Content-Security-Policy"] = POLICY
    response["Referrer-Policy"] = "no-referrer"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@require_GET
def asset(request, name):
    path = folder() / "assets" / name
    if not ASSET.fullmatch(name) or path.is_symlink() or not path.is_file():
        raise Http404
    response = FileResponse(
        path.open("rb"), content_type=mimetypes.guess_type(name)[0] or "text/plain"
    )
    # Vite fingerprints asset names, so each file never changes.
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    response["X-Content-Type-Options"] = "nosniff"
    return response
