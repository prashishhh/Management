import re

from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.filters import BaseFilterBackend, SearchFilter

from core.dates import CalendarDate
from core.filters import validate_list_params


class EmployeeFilter(BaseFilterBackend):
    def filter_queryset(self, request, queryset, view):
        if view.action != "list":
            return queryset
        params = request.query_params
        validate_list_params(
            params, {"department", "designation", "active", "archived", "from", "to"}
        )
        if "from" in params or "to" in params:
            if not request.user.is_superuser:
                raise PermissionDenied()
            dates = {
                key: CalendarDate().run_validation(params[key])
                for key in ("from", "to")
                if key in params
            }
            if len(dates) == 2 and dates["from"] > dates["to"]:
                raise serializers.ValidationError({"to": "Date range is reversed."})
            if "from" in dates:
                queryset = queryset.filter(joined_on__gte=dates["from"])
            if "to" in dates:
                queryset = queryset.filter(joined_on__lte=dates["to"])
        for field in ("department", "designation"):
            if field in params:
                queryset = queryset.filter(**{field + "__name__iexact": params[field]})
        if "active" in params:
            if params["active"] not in ("true", "false"):
                raise serializers.ValidationError({"active": "Use true or false."})
            queryset = queryset.filter(active=params["active"] == "true")
        return queryset


class DirectorySearch(SearchFilter):
    def filter_queryset(self, request, queryset, view):
        if view.action != "list":
            return queryset
        match = re.fullmatch(
            r"EMP-([0-9]{1,19})", request.query_params.get("search", "").strip(), re.I
        )
        if match:
            return queryset.filter(pk=int(match[1]))
        return super().filter_queryset(request, queryset, view)
