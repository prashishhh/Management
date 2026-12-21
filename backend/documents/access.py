from django.db.models import Q


def visible_documents(queryset, user):
    if user.is_superuser:
        return queryset
    return queryset.filter(employee=None).filter(
        Q(expense__isnull=False, expense__archived_at=None, letter=None)
        | Q(letter__isnull=False, letter__archived_at=None, expense=None)
    )
