import subprocess
import sys
from hashlib import sha256
from pathlib import Path

from django.conf import settings
from rest_framework.exceptions import APIException, NotFound, ValidationError

from .models import Document
from .paths import managed_folder, managed_path

MAX_BYTES = 10 * 1024 * 1024
KINDS = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".pdf": "PDF"}


class CorruptDocument(APIException):
    status_code = 409
    default_detail = "Attachment failed verification."


def decode(filename, data, page=0, limit=1400):
    kind = KINDS.get(Path(filename).suffix.lower())
    if not kind or not 0 < len(data) <= MAX_BYTES:
        raise ValidationError("Expected PDF, JPEG or PNG up to 10 MiB.")
    try:
        result = subprocess.run(
            [
                sys.executable,
                "-I",
                str(Path(__file__).with_name("render.py")),
                kind,
                str(page),
                str(limit),
            ],
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=10,
            check=True,
        )
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
        raise ValidationError(
            "Unreadable file, unsupported image or invalid page."
        ) from exc
    return result.stdout


def verified_bytes(document):
    if not managed_path(settings.MEDIA_ROOT, document.file.name):
        raise CorruptDocument()
    try:
        with document.file.open("rb") as stream:
            data = stream.read(MAX_BYTES + 1)
    except FileNotFoundError:
        raise NotFound("Missing attachment.")
    except OSError as exc:
        raise CorruptDocument() from exc
    if len(data) > MAX_BYTES or sha256(data).hexdigest() != document.checksum:
        raise CorruptDocument()
    return data


def store_document(values):
    if not managed_folder(settings.MEDIA_ROOT):
        raise CorruptDocument()
    file = values["file"]
    data = file.read()
    file.seek(0)
    document = Document(**values, filename=file.name, checksum=sha256(data).hexdigest())
    try:
        document.save(force_insert=True)
    except Exception:
        if document.file._committed:
            document.file.delete(save=False)
        raise
    return document
