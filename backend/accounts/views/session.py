from django.contrib.auth import authenticate, login, logout
from django.db import transaction
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.serializers import Credentials, Profile, SessionInfo
from audit.services import record_event


@method_decorator(csrf_protect, name="dispatch")
class SessionView(APIView):
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)

    def get_throttles(self):
        self.throttle_scope = "login" if self.request.method == "POST" else None
        return super().get_throttles()

    @extend_schema(responses=SessionInfo)
    def get(self, request):
        user = Profile(request.user).data if request.user.is_authenticated else None
        return Response({"csrf": get_token(request), "user": user})

    @extend_schema(request=Credentials, responses=SessionInfo)
    @transaction.atomic
    def post(self, request):
        credentials = Credentials(data=request.data)
        credentials.is_valid(raise_exception=True)
        user = authenticate(request, **credentials.validated_data)
        if not user:
            return Response({"detail": "Invalid credentials."}, status=400)
        login(request, user)
        record_event(request, "accounts.user", "login", user.pk)
        return self.get(request)

    @extend_schema(responses={204: None})
    @transaction.atomic
    def delete(self, request):
        if request.user.is_authenticated:
            record_event(request, "accounts.user", "logout", request.user.pk)
        logout(request)
        return Response(status=204)
