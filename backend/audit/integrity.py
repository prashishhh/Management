"""Read-only checks for a local office. Do not repair or remove suspect data."""

from datetime import date, datetime
from decimal import Decimal
from hashlib import sha256
from pathlib import Path

from django.conf import settings
from django.db import connection, transaction
from django.db.models import Max
from django.utils import timezone

from documents.models import Document
from documents.paths import managed_folder, managed_path
from employees.models import Employee, Leave
from expenses.models import Expense
from income.models import Income
from letters.models import Letter
from payroll.models import PayrollEntry

from .models import Event


def mismatches(record, snapshot):
    # Compare persisted fields only. Counts, display codes and BS dates are derived.
    changed = []
    for field in record._meta.concrete_fields:
        if field.name not in snapshot or field.name in {
            "updated_at",
            "created_at",
            "archived_at",
            "photo",
        }:
            continue
        value = getattr(record, field.attname)
        if isinstance(value, (Decimal, date, datetime)):
            value = str(value)
        if value != snapshot[field.name]:
            changed.append(field.name)
    return changed


def check_history(model, issues):
    resource = model._meta.label_lower
    history = Event.objects.filter(
        resource=resource, action__in=("create", "update", "archive", "restore")
    )
    latest = history.values("record_id").annotate(last=Max("id")).values("last")
    events = {
        event.record_id: event for event in history.filter(pk__in=latest).iterator()
    }
    count = 0
    for record in model.objects.all().iterator():
        count += 1
        event = events.pop(record.pk, None)
        key = {"resource": resource, "id": record.pk}
        if not event:
            issues.append({**key, "issue": "missing_history"})
            continue
        if (event.action == "archive") != bool(record.archived_at):
            issues.append({**key, "issue": "archive_state"})
        snapshot = event.changes.get("after")
        if snapshot is None:
            issues.append({**key, "issue": "legacy_snapshot_unavailable"})
        else:
            fields = mismatches(record, snapshot)
            if fields:
                issues.append({**key, "issue": "snapshot_mismatch", "fields": fields})
    for pk in events:
        issues.append({"resource": resource, "id": pk, "issue": "missing_record"})
    return count


def file_status(media, name, checksum):
    try:
        if not managed_path(media, name):
            return "unexpected_path"
        path = media / name
        hasher = sha256()
        with path.open("rb") as stream:
            for block in iter(lambda: stream.read(128 * 1024), b""):
                hasher.update(block)
        if hasher.hexdigest() != checksum:
            return "checksum_mismatch"
    except FileNotFoundError:
        return "missing_file"
    except (OSError, RuntimeError):
        return "unreadable_file"


def inspect_records():
    issues = []
    media = Path(settings.MEDIA_ROOT)
    root = media / "documents"
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("PRAGMA quick_check")
            if cursor.fetchall() != [("ok",)]:
                issues.append({"issue": "database_check_failed"})
            cursor.execute("PRAGMA foreign_key_check")
            for table, row_id, _, _ in cursor.fetchall():
                issues.append({"resource": table, "id": row_id, "issue": "broken_link"})
        count = sum(
            check_history(model, issues)
            for model in (
                Employee,
                Leave,
                Expense,
                Income,
                Letter,
                PayrollEntry,
                Document,
            )
        )
        files = list(Document.objects.values_list("pk", "file", "checksum"))
        known = {name for _, name, _ in files}
        # Only inspect managed storage. Never follow links to unrelated files.
        if not managed_folder(media):
            issues.append({"issue": "unexpected_document_directory"})
        elif root.is_dir():
            for path in root.iterdir():
                if (
                    path.is_symlink() or path.is_file()
                ) and f"documents/{path.name}" not in known:
                    issues.append({"issue": "unlinked_file", "name": path.name})
    # Read file contents after releasing SQLite's writer lock.
    for pk, name, checksum in files:
        issue = file_status(media, name, checksum)
        if issue:
            issues.append({"resource": "documents.document", "id": pk, "issue": issue})
    return {
        "checked_at": timezone.now(),
        "records_checked": count,
        "files_checked": len(files),
        "status": "review" if issues else "ok",
        "issues": issues,
    }
