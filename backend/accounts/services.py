from django.contrib.auth import SESSION_KEY, update_session_auth_hash
from django.contrib.sessions.models import Session
from django.db import transaction
from django.utils import timezone

from audit.models import Event


def audit_account(actor, target, action, **changes):
    Event.objects.create(
        actor=actor,
        resource=target._meta.label_lower,
        record_id=target.pk,
        action=action,
        changes=changes,
    )


def revoke_sessions(user):
    # This single-Mac installation uses Django's database session backend.
    # Only inspect live sessions, and never log their keys or contents.
    live = Session.objects.filter(expire_date__gt=timezone.now())
    keys = [
        s.pk
        for s in live.iterator()
        if s.get_decoded().get(SESSION_KEY) == str(user.pk)
    ]
    Session.objects.filter(pk__in=keys).delete()


@transaction.atomic
def change_password(request, password):
    user = request.user
    user.set_password(password)
    user.save(update_fields=["password"])
    update_session_auth_hash(request, user)
    audit_account(user, user, "password_change")
