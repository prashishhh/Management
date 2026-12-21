import os
from decimal import Decimal
from io import BytesIO
from pathlib import Path

import nepali_datetime
from rest_framework.exceptions import ValidationError

XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
COLUMNS = (
    "Expense ID",
    "Date (AD)",
    "Date (BS)",
    "Title",
    "Category",
    "Vendor",
    "Payment",
    "Receipts",
    "Amount (NPR)",
)


def cells(expense):
    return (
        expense.expense_code,
        expense.date.isoformat(),
        nepali_datetime.date.from_datetime_date(expense.date).isoformat(),
        expense.title,
        expense.category_id,
        expense.vendor,
        expense.payment_method,
        expense.receipt_count,
        expense.amount,
    )


def workbook(records):
    from xlsxwriter import Workbook

    output = BytesIO()
    # Text entered by users must remain literal, including formulas and hyperlinks.
    with Workbook(
        output,
        {
            "constant_memory": True,
            "strings_to_formulas": False,
            "strings_to_urls": False,
        },
    ) as book:
        sheet = book.add_worksheet("Expenses")
        heading = book.add_format(
            {"bold": True, "font_color": "white", "bg_color": "#183750"}
        )
        money = book.add_format({"num_format": "#,##0.00"})
        total_style = book.add_format(
            {"bold": True, "num_format": "#,##0.00", "top": 1}
        )
        sheet.freeze_panes(1, 1)
        sheet.write_row(0, 0, (*COLUMNS, "Description"), heading)
        for index, width in enumerate((16, 15, 15, 35, 22, 26, 20, 12, 24, 52)):
            sheet.set_column(index, index, width)
        total = Decimal("0.00")
        count = 0
        for count, record in enumerate(records, 1):
            if count > 1048574 or len(record.description) > 32767:
                raise ValidationError(
                    "Excel limits exceeded. Narrow the filters or shorten the description."
                )
            row = cells(record)
            sheet.write_row(count, 0, row[:-1])
            sheet.write_number(count, 8, record.amount, money)
            sheet.write_string(count, 9, record.description)
            total += record.amount
        if count:
            sheet.autofilter(0, 0, count, 9)
        sheet.write(count + 1, 0, "Total (NPR)", total_style)
        # Excel retains only 15 significant digits.
        sheet.write(
            count + 1,
            8,
            str(total) if total >= Decimal("10000000000000") else total,
            total_style,
        )
    return output.getvalue()


def pdf_report(records):
    from fpdf import FPDF
    from fpdf.fonts import FontFace

    font = Path(
        os.environ.get(
            "OFFICE_REPORT_FONT", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
        )
    )
    if not font.is_file():
        raise ValidationError(
            "Configure OFFICE_REPORT_FONT with a Unicode font to export PDF."
        )
    pdf = FPDF(orientation="landscape", format="A4")
    pdf.add_font("Office", fname=font)
    pdf.set_text_shaping(True)
    pdf.set_auto_page_break(True, margin=12)
    pdf.add_page()
    pdf.set_text_color(24, 55, 80)
    pdf.set_font("Office", size=17)
    pdf.cell(0, 10, "Expense register", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Office", size=8)
    total = Decimal("0.00")
    count = 0
    with pdf.table(
        col_widths=(26, 23, 23, 47, 32, 39, 27, 19, 41),
        line_height=4,
        padding=1.6,
        borders_layout="NONE",
        cell_fill_color=(240, 245, 248),
        cell_fill_mode="ROWS",
        headings_style=FontFace(color=255, fill_color=(24, 55, 80)),
        text_align=("LEFT",) * 7 + ("RIGHT", "RIGHT"),
    ) as table:
        table.row(COLUMNS)
        for count, record in enumerate(records, 1):
            row = cells(record)
            table.row(
                [
                    *(" ".join(str(value).split()) for value in row[:-1]),
                    f"{record.amount:,.2f}",
                ]
            )
            total += record.amount
    pdf.set_font("Office", size=11)
    pdf.cell(0, 12, f"{count} records     Total NPR {total:,.2f}", align="R")
    return bytes(pdf.output())
