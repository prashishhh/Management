from io import BytesIO

from PIL import Image
from pypdf import PdfWriter


def image_bytes(kind="PNG"):
    stream = BytesIO()
    Image.new("RGB", (12, 16), "blue").save(stream, format=kind)
    return stream.getvalue()


def pdf_bytes(pages=1, size=(72, 108)):
    stream = BytesIO()
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=size[0], height=size[1])
    writer.write(stream)
    return stream.getvalue()
