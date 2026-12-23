from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView
from rest_framework.routers import SimpleRouter

from accounts.views.password import PasswordChangeView
from accounts.views.session import SessionView
from accounts.views.staff import StaffViewSet
from audit.views import EventViewSet
from backup.views import console, download, recovery
from core.health import health
from core.webapp import asset, index
from documents.views import DocumentViewSet
from employees.views.leave import LeaveViewSet
from employees.views.profiles import EmployeeViewSet
from expenses.views import ExpenseViewSet
from expenses.views.categories import CategoryViewSet
from income.views import IncomeCategoryViewSet, IncomeViewSet
from letters.views import LetterViewSet
from payroll.views import PayrollEntryViewSet
from reports.dashboard import DashboardView
from reports.views import ReportExportView, SummaryView

router = SimpleRouter()
router.register("staff", StaffViewSet)
router.register("employees", EmployeeViewSet)
router.register("employee-leaves", LeaveViewSet)
router.register("expenses", ExpenseViewSet)
router.register("expense-categories", CategoryViewSet)
router.register("income", IncomeViewSet)
router.register("income-categories", IncomeCategoryViewSet)
router.register("letters", LetterViewSet)
router.register("documents", DocumentViewSet)
router.register("payroll", PayrollEntryViewSet)
router.register("audit", EventViewSet)

urlpatterns = [
    path("", index),
    path("console/", console),
    path("assets/<str:name>", asset),
    path("api/v1/recovery/", recovery),
    path("api/v1/recovery/download/", download),
    path("api/v1/system/health/", health),
    path("api/v1/", include(router.urls)),
    path("api/v1/auth/session/", SessionView.as_view()),
    path("api/v1/auth/password/", PasswordChangeView.as_view()),
    path("api/v1/dashboard/", DashboardView.as_view()),
    path("api/v1/reports/summary/", SummaryView.as_view()),
    path("api/v1/reports/export/", ReportExportView.as_view()),
    path("api/v1/schema/", SpectacularAPIView.as_view()),
    # Interface routes such as /backups load the same page; unknown API paths stay 404.
    re_path(r"^(?!api/|assets/|console/)(?P<path>[A-Za-z0-9/_-]{1,80})$", index),
]
