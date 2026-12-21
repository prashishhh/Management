"""Keep the database generation stable through session load and save."""

from django.conf import settings
from django.http import JsonResponse

from config.settings import live_secret, office_settings

from .recovery import condition, rollback_interrupted
from .storage import Store

RECOVERY = "/api/v1/recovery/"
HEALTH = "/api/v1/system/health/"


def guard(get_response):
    def middleware(request):
        if (
            settings.DATABASES["default"]["NAME"]
            != settings.DB_FILE.as_uri() + "?mode=rw"
        ):
            return get_response(request)
        request.get_host()
        store = Store.current()
        if store.journal.exists():
            with store.lock():
                rollback_interrupted(store)
        with store.lock(
            exclusive=request.path_info == RECOVERY and request.method == "POST"
        ):
            mode = condition(store, full=request.path_info in (RECOVERY, HEALTH))
            secret = live_secret()
            if not secret and mode in ("ok", "no_owner"):
                mode = "secret_missing"
            if mode != "ok":
                request.COOKIES.pop(settings.SESSION_COOKIE_NAME, None)
                # The interface itself stays available so it can show recovery.
                if (
                    request.path_info.startswith("/api/")
                    and request.path_info != RECOVERY
                    and not (mode == "no_owner" and request.path_info == HEALTH)
                ):
                    return JsonResponse({"status": mode}, status=503)
            if secret and settings.SECRET_KEY != secret:
                settings.SECRET_KEY = secret
                for name, value in office_settings().items():
                    setattr(settings, name, value)
            request.office_store = store
            request.office_mode = mode
            return get_response(request)

    return middleware
