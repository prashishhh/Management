import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor


@pytest.mark.django_db(transaction=True)
def test_existing_audit_events_keep_original_actor_and_data():
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    previous = [("audit", "0001_initial")]
    executor.migrate(previous)
    try:
        old = executor.loader.project_state(previous).apps
        user = old.get_model("accounts", "User").objects.create(username="oldname")
        row = old.get_model("audit", "Event").objects.create(
            actor=user,
            resource="expenses.expense",
            action="archive",
            record_id=32,
            changes={},
        )
    finally:
        executor = MigrationExecutor(connection)
        executor.migrate(latest)
    from audit.models import Event

    migrated = Event.objects.get(pk=row.pk)
    assert migrated.actor_id == user.pk and migrated.occurred_at == row.occurred_at
    assert (
        migrated.record_id == 32
        and migrated.changes == {}
        and migrated.action == "archive"
    )
    assert migrated.actor_name == "" and migrated.reason == ""
    connection.check_constraints()
