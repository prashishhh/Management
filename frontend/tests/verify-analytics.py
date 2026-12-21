"""Check actual report files downloaded by the browser against the test fixture."""

import sys
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

from pypdf import PdfReader

folder = Path(sys.argv[1])
period = "2024-04-13 to 2024-06-12"
pdf = PdfReader(folder / "report.pdf")
text = " ".join(page.extract_text() for page in pdf.pages)
for label in (period, "1,548.56", "7,200.00", "Training", "Supplies", "Travel"):
    assert label in text, label
assert "998.76" not in text

with ZipFile(folder / "report.xlsx") as book:
    strings = ElementTree.fromstring(book.read("xl/sharedStrings.xml"))
    names = ["".join(node.itertext()) for node in strings]
    assert any(period in name for name in names)
    sheet = ElementTree.fromstring(book.read("xl/worksheets/sheet1.xml"))
    rows = {}
    for row in sheet.findall(".//{*}row"):
        cells = []
        for cell in row.findall("{*}c"):
            value = cell.findtext("{*}v")
            cells.append(names[int(value)] if cell.get("t") == "s" else value)
        if len(cells) == 3:
            rows[tuple(cells[:2])] = cells[2]
    assert float(rows["Expenses", "Total (NPR)"]) == 1548.56
    assert float(rows["Payroll (NPR)", "payment"]) == 7200
    assert int(rows["Leave requests", "approved"]) == 1
    assert int(rows["Employment", "joined"]) == 1
    assert int(rows["Letter status", "Sent"]) == 1
    assert int(rows["Expenses", "Records"]) == 3
print("Verified PDF and Excel periods and totals.")
