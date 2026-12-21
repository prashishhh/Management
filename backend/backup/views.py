import secrets
import shutil
import sqlite3
import subprocess
import tempfile
from pathlib import Path

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import DatabaseError, connections, transaction
from django.http import FileResponse, HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_http_methods

from accounts.models import User
from audit.services import record_event

from .archive import digest
from .catalog import catalog, create, log, select, status
from .recovery import restore, verify
from .storage import BackupError, parse_code


@never_cache
@require_GET
def console(request):
    response = HttpResponse(Path(__file__).with_name("console.html").read_text())
    response["Referrer-Policy"] = "no-referrer"
    response["Content-Security-Policy"] = (
        "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    )
    return response


def bootstrap(store, fields):
    user = User(
        username=fields.get("username", "").strip(), is_staff=True, is_superuser=True
    )
    password = fields.get("password", "")
    if len(password) > 4096:
        raise BackupError("Password is too long.")
    validate_password(password, user)
    user.set_password(password)
    with transaction.atomic():
        if User.objects.exists():
            raise BackupError("An account already exists.")
        user.full_clean()
        user.save()
    (store.state / "setup.json").unlink(missing_ok=True)
    return {"status": "owner_created"}


def recover_file(store, request):
    fields = request.POST
    code = fields.get("code", "")
    key = parse_code(code)
    if store.keyfile.exists() and not secrets.compare_digest(store.key(), key):
        raise BackupError("Incorrect recovery code.")
    with tempfile.TemporaryDirectory(dir=store.state) as tmp:
        upload = request.FILES.get("archive")
        if upload:
            source = Path(tmp) / "import.wcb"
            with source.open("xb") as out:
                for chunk in upload.chunks():
                    out.write(chunk)
        else:
            source = select(store, fields.get("source"), fields.get("name", ""))
            if fields["action"] == "restore":
                # Freeze external media before matching the reviewed snapshot.
                source = Path(shutil.copyfile(source, Path(tmp) / "selected.wcb"))
        fingerprint = digest(source)
        if fields["action"] == "verify":
            manifest = verify(store, source, key)
            return {
                "fingerprint": fingerprint,
                **{k: manifest[k] for k in ("created", "kind", "counts", "settings")},
            }
        if fields.get("fingerprint") != fingerprint:
            raise BackupError("Verify this file before restoring.")
        connections.close_all()
        result = restore(store, source, key, fields.get("confirm"), code)
        request.session.flush()
        (store.state / "setup.json").unlink(missing_ok=True)
        return result


@never_cache
@csrf_protect
@require_http_methods(["GET", "POST"])
def recovery(request):
    if not hasattr(request, "office_store"):
        return JsonResponse({"detail": "File storage required."}, status=503)
    store = request.office_store
    mode = request.office_mode
    owner = mode == "ok" and request.user.is_authenticated and request.user.is_superuser
    try:
        if request.method == "GET":
            info = {"mode": mode, "csrf": get_token(request), "owner": owner}
            info["signed_in"] = mode == "ok" and request.user.is_authenticated
            if owner:
                info["backup"] = status(store)
            return JsonResponse(info)
        if any(
            len(values) != 1
            for _, values in (*request.POST.lists(), *request.FILES.lists())
        ):
            raise BackupError("Supply each field and backup file only once.")
        action = request.POST.get("action")
        if mode == "ok":
            if not owner:
                return JsonResponse({"detail": "Sign in as the owner."}, status=403)
            if action == "enable":
                code = store.setup()
                record_event(request, "backup.settings", "enable")
                return JsonResponse({"code": code})
            if action == "create":
                archive = create(store)
                record_event(request, "backup.archive", "create", name=archive.name)
                return JsonResponse(status(store))
        else:
            if not store.valid_token(request.POST.get("setup")):
                return JsonResponse(
                    {"detail": "Reopen WeCan Management for a fresh setup link."},
                    status=403,
                )
            if mode == "no_owner" and action == "bootstrap":
                return JsonResponse(bootstrap(store, request.POST))
        if action == "list":
            return JsonResponse({"archives": catalog(store)})
        if action in ("verify", "restore"):
            return JsonResponse(recover_file(store, request))
        raise BackupError("Unavailable action.")
    except ValidationError as exc:
        return JsonResponse({"detail": " ".join(exc.messages)}, status=400)
    except BackupError as exc:
        return JsonResponse({"detail": str(exc)}, status=400)
    except (OSError, sqlite3.Error, DatabaseError, subprocess.TimeoutExpired):
        return JsonResponse(
            {
                "detail": "Operation failed. Check storage, permissions and available space."
            },
            status=503,
        )


@never_cache
@require_GET
def download(request):
    """Stream one listed encrypted archive to the signed-in owner."""
    if getattr(request, "office_mode", None) != "ok":
        return JsonResponse({"detail": "Office data unavailable."}, status=503)
    if not (request.user.is_authenticated and request.user.is_superuser):
        return JsonResponse({"detail": "Sign in as the owner."}, status=403)
    params = request.GET
    if set(params) != {"source", "name"} or any(
        len(values) != 1 for _, values in params.lists()
    ):
        return JsonResponse({"detail": "Supply source and name once."}, status=400)
    store = request.office_store
    try:
        path = select(store, params["source"], params["name"])
        stream = path.open("rb")
    except (BackupError, OSError):
        return JsonResponse({"detail": "Restore point unavailable."}, status=404)
    try:
        log(store, "download", name=path.name, source=params["source"])
        record_event(
            request,
            "backup.archive",
            "download",
            name=path.name,
            source=params["source"],
        )
    except (OSError, DatabaseError):
        stream.close()
        return JsonResponse(
            {"detail": "Operation failed. Check storage and permissions."}, status=503
        )
    response = FileResponse(
        stream,
        as_attachment=True,
        filename=path.name,
        content_type="application/octet-stream",
    )
    response["X-Content-Type-Options"] = "nosniff"
    return response
