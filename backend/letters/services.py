import unicodedata

import nepali_datetime
from django.conf import settings
from django.db import transaction
from rest_framework.exceptions import ValidationError

from .models import Letter, ReferenceSequence


def reference_key(value):
    return " ".join(unicodedata.normalize("NFKC", value).upper().split())


def checked_reference(value):
    result = reference_key(value)
    if (
        not result
        or len(result) > 100
        or any(unicodedata.category(c) in {"Cf", "Cc"} for c in value)
    ):
        raise ValidationError(
            {"reference": "Use a single line of up to 100 printable characters."}
        )
    return result


def reserved(key):
    return (
        Letter.objects.filter(reference_key=key).exists()
        or Letter.objects.filter(reference=key).exists()
    )


def allocate(direction, day):
    prefix = checked_reference(settings.LETTER_PREFIX)
    if (
        settings.LETTER_YEAR not in ("AD", "BS")
        or not 1 <= settings.LETTER_DIGITS <= 10
        or len(prefix) > 30
    ):
        raise ValidationError({"reference": "Invalid office numbering configuration."})
    if settings.LETTER_YEAR == "BS":
        day = nepali_datetime.date.from_datetime_date(day)
    prefix = f"{prefix}/{direction}/{day.year}"
    sequence, _ = ReferenceSequence.objects.select_for_update().get_or_create(
        prefix=prefix
    )
    while True:
        sequence.last += 1
        candidate = f"{prefix}/{sequence.last:0{settings.LETTER_DIGITS}d}"
        if not reserved(candidate):
            sequence.save()
            return candidate


@transaction.atomic
def register_letter(**values):
    if "reference" in values:
        reference = checked_reference(values["reference"])
        if reserved(reference):
            raise ValidationError({"reference": "Reference already registered."})
    else:
        reference = allocate(values["direction"], values["date"])
    values.update(reference=reference, reference_key=reference)
    letter = Letter.objects.create(**values)
    letter.attachment_count = 0
    return letter
