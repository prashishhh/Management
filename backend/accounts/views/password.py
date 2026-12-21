from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.serializers import PasswordChange
from accounts.services import change_password


class PasswordChangeView(APIView):
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "password_change"

    @extend_schema(request=PasswordChange, responses={204: None})
    def post(self, request):
        serializer = PasswordChange(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        change_password(request, serializer.validated_data["new_password"])
        return Response(status=204)
