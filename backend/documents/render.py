"""Decode one bounded upload in a separate process. No Django settings required."""

import math
import sys
from contextlib import closing
from io import BytesIO

from PIL import Image, ImageOps


def decode(data, kind, page, limit=1400):
    if kind == "PDF":
        import pypdfium2 as pdfium

        if not data.startswith(b"%PDF-") or b"%%EOF" not in data[-1024:]:
            raise ValueError
        with pdfium.PdfDocument(data) as pdf:
            if not len(pdf) or page > len(pdf):
                raise ValueError
            with closing(pdf[max(page - 1, 0)]) as sheet:
                size = max(sheet.get_size())
                if not math.isfinite(size) or size <= 0:
                    raise ValueError
                if page:
                    bitmap = sheet.render(
                        scale=min(2 if limit == 1400 else 6, limit / size)
                    )
                    return bitmap.to_pil().copy()
        return None
    with Image.open(BytesIO(data), formats=[kind]) as image:
        if (
            image.width * image.height > 25000000
            or getattr(image, "n_frames", 1) != 1
            or page > 1
        ):
            raise ValueError
        image.verify()
    with Image.open(BytesIO(data), formats=[kind]) as image:
        image.load()
        if page:
            image.thumbnail((limit, limit))
            return ImageOps.exif_transpose(image).convert("RGB")


if __name__ == "__main__":
    result = decode(sys.stdin.buffer.read(), sys.argv[1], *map(int, sys.argv[2:]))
    if result:
        result.info.clear()
        result.save(sys.stdout.buffer, "PNG")
