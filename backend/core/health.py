from django.conf import settings
from django.db import DatabaseError, connection
from django.http import JsonResponse
from django.views.decorators.http import require_GET


@require_GET
def health(request):
    if not settings.DB_FILE.is_file():
        return JsonResponse({"status": "database_missing"}, status=503)
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1 FROM django_migrations LIMIT 1")
            if cursor.fetchone():
                return JsonResponse({"status": "ok"})
    except DatabaseError:
        pass
    return JsonResponse({"status": "database_unavailable"}, status=503)
