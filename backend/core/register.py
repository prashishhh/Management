from rest_framework.filters import SearchFilter

from .filters import RegisterFilters
from .views import RecordViewSet


class RegisterViewSet(RecordViewSet):
    filter_backends = (RegisterFilters, SearchFilter)
    date_field = "date"

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        return super().filter_queryset(queryset)
