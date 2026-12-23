from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from audit.models import Event
from core.testing_files import pdf_bytes
from documents.models import Document

URL = "/api/v1/documents/check/"


def test_check_previews_without_storing(staff):
    before = Event.objects.count()
    good = staff.post(URL, {"file": SimpleUploadedFile("a.pdf", pdf_bytes())})
    assert good.status_code == 200 and good.content.startswith(b"\x89PNG")
    bad = staff.post(URL, {"file": SimpleUploadedFile("a.png", b"broken")})
    assert bad.status_code == 400
    assert staff.post(URL, {}).status_code == 400
    assert APIClient().post(URL, {}).status_code == 403
    assert not Document.objects.exists() and Event.objects.count() == before
