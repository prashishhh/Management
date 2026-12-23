import os
from decimal import Decimal
from io import BytesIO
from pathlib import Path

from rest_framework.exceptions import ValidationError


def report_rows(data):
    for key, label in (("income", "Income"), ("expenses", "Expenses")):
        yield label, "Records", data[key]["count"]
        yield label, "Total (NPR)", Decimal(data[key]["total_npr"])
    yield "Net", "Income less expenses (NPR)", Decimal(data["net_npr"])
    for key, label in (("income", "Income"), ("expenses", "Expense")):
        for group, name in (
            ("monthly", "month"),
            ("yearly", "year"),
            ("categories", "category"),
            ("payment_methods", "payment method"),
        ):
            for item, value in data[key][group].items():
                yield f"{label} {name} (NPR)", item, Decimal(value)
    for name, value in data["payroll_npr"].items():
        yield "Payroll (NPR)", name, Decimal(value)
    for name, value in data["employees"].items():
        yield "Employment", name, value
    for name, value in data["leave_requests"].items():
        yield "Leave requests", name, value
    yield "Letters", "Records", data["letters"]["count"]
    for field in ("direction", "status"):
        for name, count in data["letters"][field].items():
            yield "Letter " + field, name, count
    yield "Documents", "Uploads", data["documents"]["count"]
    for name, count in data["documents"]["categories"].items():
        yield "Document category", name, count


def subtitle(data):
    return f"{data['from']} to {data['to']} (AD)    |    Months and years in {data['calendar']}"


def workbook(data):
    from xlsxwriter import Workbook

    output = BytesIO()
    with Workbook(
        output, {"strings_to_formulas": False, "strings_to_urls": False}
    ) as book:
        sheet = book.add_worksheet("Office summary")
        navy = book.add_format(
            {"bold": True, "bg_color": "#183750", "font_color": "white"}
        )
        money = book.add_format({"num_format": "#,##0.00"})
        sheet.set_column(0, 0, 30)
        sheet.set_column(1, 1, 54)
        sheet.set_column(2, 2, 26)
        sheet.merge_range("A1:C1", "Office summary", navy)
        sheet.merge_range("A2:C2", subtitle(data))
        sheet.write_row(3, 0, ("Section", "Measure", "Value"), navy)
        sheet.freeze_panes(4, 0)
        for i, (section, name, value) in enumerate(report_rows(data), 4):
            sheet.write_string(i, 0, section)
            sheet.write_string(i, 1, name)
            if isinstance(value, Decimal):
                sheet.write(i, 2, str(value) if value >= 10**13 else value, money)
            else:
                sheet.write_number(i, 2, value)
    return output.getvalue()


def pdf_report(data):
    from fpdf import FPDF
    from fpdf.fonts import FontFace

    font = Path(
        os.environ.get(
            "OFFICE_REPORT_FONT", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
        )
    )
    if not font.is_file():
        raise ValidationError("Configure OFFICE_REPORT_FONT with a Unicode font.")
    pdf = FPDF()
    pdf.add_font("Office", fname=font)
    pdf.set_text_shaping(True)
    pdf.add_page()
    pdf.set_text_color(24, 55, 80)
    pdf.set_font("Office", size=18)
    pdf.cell(0, 11, "Office summary", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Office", size=10)
    pdf.cell(0, 10, subtitle(data), new_x="LMARGIN", new_y="NEXT")
    with pdf.table(
        col_widths=(52, 88, 50),
        text_align=("LEFT", "LEFT", "RIGHT"),
        line_height=5,
        padding=1.8,
        borders_layout="NONE",
        cell_fill_color=(240, 245, 248),
        cell_fill_mode="ROWS",
        headings_style=FontFace(color=255, fill_color=(24, 55, 80)),
    ) as table:
        table.row(("Section", "Measure", "Value"))
        for section, name, value in report_rows(data):
            table.row(
                (
                    section,
                    " ".join(name.split()),
                    f"{value:,.2f}" if isinstance(value, Decimal) else str(value),
                )
            )
    return bytes(pdf.output())
