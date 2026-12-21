from rest_framework.exceptions import ValidationError

from .models import Event


def record_event(request, resource, action, record_id=None, **changes):
    reason = (
        request.headers.get("X-Change-Reason", "").strip()
        if action in ("update", "archive", "restore")
        else ""
    )
    if len(reason) > 300:
        raise ValidationError({"reason": "Use at most 300 characters."})
    return Event.objects.create(
        actor=request.user,
        resource=resource,
        action=action,
        record_id=record_id,
        changes=changes,
        reason=reason,
    )
