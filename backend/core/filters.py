from rest_framework import serializers
from rest_framework.filters import BaseFilterBackend

from .dates import CalendarDate
from .serializers import record_id


def validate_list_params(params, fields):
    allowed = {"page", "search", "format", *fields}
    for key, values in params.lists():
        if key not in allowed or len(values) != 1:
            raise serializers.ValidationError({key: "Unknown or repeated filter."})
    if params.get("archived", "false") not in ("true", "false"):
        raise serializers.ValidationError({"archived": "Use true or false."})


class RegisterFilters(BaseFilterBackend):
    """Apply validated filters only to list routes, never to detail or restore."""

    def filter_queryset(self, request, queryset, view):
        if view.action != "list":
            return queryset
        params = request.query_params
        fields = {*getattr(view, "archive_filters", ("archived",)), *view.filter_fields}
        if view.date_field:
            fields.update(("from", "to"))
        validate_list_params(params, fields)
        dates = {}
        for key in ("from", "to"):
            if key in params:
                try:
                    dates[key] = CalendarDate().run_validation(params[key])
                except serializers.ValidationError as exc:
                    raise serializers.ValidationError({key: exc.detail}) from exc
        if len(dates) == 2 and dates["from"] > dates["to"]:
            raise serializers.ValidationError({"to": "Reversed date range."})
        filters = {}
        for key, lookup in (("from", "gte"), ("to", "lte")):
            if key in dates:
                filters[f"{view.date_field}__{lookup}"] = dates[key]
        for key in view.filter_fields:
            if key not in params:
                continue
            field = queryset.model._meta.get_field(key)
            value = params[key].strip()
            if (
                field.is_relation
                or field.get_internal_type() == "PositiveBigIntegerField"
            ):
                try:
                    filters[key] = record_id(value)
                except serializers.ValidationError as exc:
                    raise serializers.ValidationError({key: exc.detail}) from exc
            elif not value or (field.choices and value not in dict(field.choices)):
                raise serializers.ValidationError({key: "Invalid filter value."})
            else:
                filters[key + "__iexact"] = value
        return queryset.filter(**filters)
