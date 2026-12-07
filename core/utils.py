import csv
import io
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, A4
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from django.http import HttpResponse
from django.utils import timezone
import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill, Border

from .models import Attendance, Student, Fee, FeePayment, Subject


# ==================== PDF Report Generation ====================

def generate_attendance_pdf(queryset, class_name, section_name, subject_name, date_from, date_to):
    """Generate a PDF report for attendance data"""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4)
    elements = []

    styles = getSampleStyleSheet()
    title_style = styles['Heading1']
    title_style.alignment = 1

    # Title
    elements.append(Paragraph("Attendance Report", title_style))
    elements.append(Spacer(1, 12))

    # Info
    info_style = styles['Normal']
    elements.append(Paragraph(f"Class: {class_name} | Section: {section_name} | Subject: {subject_name}", info_style))
    elements.append(Paragraph(f"Period: {date_from} to {date_to}", info_style))
    elements.append(Spacer(1, 12))

    # Table data
    data = [['#', 'Student Name', 'Roll No.', 'Date', 'Status']]
    for idx, record in enumerate(queryset, 1):
        data.append([
            str(idx),
            record.student.name,
            record.student.roll_number,
            record.date.strftime('%d-%m-%Y'),
            record.status.capitalize()
        ])

    table = Table(data)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4e73df')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('GRID', (0, 0), (-1, -1), 1, colors.black),
    ]))
    elements.append(table)

    # Summary
    elements.append(Spacer(1, 20))
    present = queryset.filter(status='present').count()
    absent = queryset.filter(status='absent').count()
    leave = queryset.filter(status='leave').count()
    total = queryset.count()

    if total > 0:
        elements.append(Paragraph(f"<b>Summary:</b> Present: {present} | Absent: {absent} | Leave: {leave} | Total: {total}", styles['Normal']))
        attendance_pct = (present / total) * 100
        elements.append(Paragraph(f"<b>Overall Attendance: {attendance_pct:.1f}%</b>", styles['Normal']))

    doc.build(elements)
    pdf = buffer.getvalue()
    buffer.close()
    return pdf


def generate_fee_report_pdf(queryset, school_name="School Name"):
    """Generate a PDF report for fee data"""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4)
    elements = []

    styles = getSampleStyleSheet()
    title_style = styles['Heading1']
    title_style.alignment = 1

    elements.append(Paragraph(f"{school_name}", title_style))
    elements.append(Paragraph("Fee Report", styles['Heading2']))
    elements.append(Spacer(1, 12))

    data = [['#', 'Student Name', 'Roll No.', 'Total Fee', 'Paid', 'Due', 'Status']]
    total_fee = 0
    total_paid = 0
    total_due = 0

    for idx, fee in enumerate(queryset, 1):
        data.append([
            str(idx),
            fee.student.name,
            fee.student.roll_number,
            f"${fee.total_fee:.2f}",
            f"${fee.paid_fee:.2f}",
            f"${fee.due_fee:.2f}",
            fee.payment_status.capitalize()
        ])
        total_fee += float(fee.total_fee)
        total_paid += float(fee.paid_fee)
        total_due += float(fee.due_fee)

    # Totals row
    data.append(['', '', 'TOTAL', f"${total_fee:.2f}", f"${total_paid:.2f}", f"${total_due:.2f}", ''])

    table = Table(data)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4e73df')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#e0e0e0')),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
        ('GRID', (0, 0), (-1, -1), 1, colors.black),
    ]))
    elements.append(table)

    doc.build(elements)
    pdf = buffer.getvalue()
    buffer.close()
    return pdf


def generate_fee_receipt(fee_payment):
    """Generate an individual fee receipt PDF"""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    elements = []

    styles = getSampleStyleSheet()
    title_style = styles['Heading1']
    title_style.alignment = 1

    elements.append(Paragraph("FEE RECEIPT", title_style))
    elements.append(Spacer(1, 20))

    receipt_data = [
        ['Receipt No:', fee_payment.receipt_number],
        ['Student Name:', fee_payment.fee.student.name],
        ['Roll Number:', fee_payment.fee.student.roll_number],
        ['Class:', str(fee_payment.fee.student.class_group)],
        ['Amount Paid:', f"${fee_payment.amount:.2f}"],
        ['Payment Date:', fee_payment.payment_date.strftime('%d-%m-%Y %H:%M')],
        ['Payment Method:', fee_payment.payment_method.capitalize()],
    ]

    table = Table(receipt_data, colWidths=[2*inch, 4*inch])
    table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 11),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
    ]))
    elements.append(table)

    elements.append(Spacer(1, 30))
    elements.append(Paragraph("This is a computer-generated receipt.", styles['Normal']))

    doc.build(elements)
    pdf = buffer.getvalue()
    buffer.close()
    return pdf


# ==================== Excel Export ====================

def export_attendance_excel(queryset):
    """Export attendance data to Excel"""
    output = io.BytesIO()
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Attendance Report"

    # Header styling
    header_font = Font(bold=True, color="FFFFFF", size=12)
    header_fill = PatternFill(start_color="4e73df", end_color="4e73df", fill_type="solid")
    header_alignment = Alignment(horizontal='center', vertical='center')

    # Headers
    headers = ['S.No', 'Student Name', 'Roll Number', 'Class', 'Section', 'Subject', 'Date', 'Status']
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment

    # Data rows
    for idx, record in enumerate(queryset, 1):
        row = idx + 1
        ws.cell(row=row, column=1, value=idx)
        ws.cell(row=row, column=2, value=record.student.name)
        ws.cell(row=row, column=3, value=record.student.roll_number)
        ws.cell(row=row, column=4, value=str(record.class_group))
        ws.cell(row=row, column=5, value=str(record.section))
        ws.cell(row=row, column=6, value=str(record.subject))
        ws.cell(row=row, column=7, value=record.date.strftime('%d-%m-%Y'))
        ws.cell(row=row, column=8, value=record.status.capitalize())

    # Auto-adjust column widths
    for col in ws.columns:
        max_length = 0
        col_letter = col[0].column_letter
        for cell in col:
            if cell.value:
                max_length = max(max_length, len(str(cell.value)))
        ws.column_dimensions[col_letter].width = max_length + 5

    wb.save(output)
    output.seek(0)
    return output


def export_fee_excel(queryset):
    """Export fee data to Excel"""
    output = io.BytesIO()
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Fee Report"

    header_font = Font(bold=True, color="FFFFFF", size=12)
    header_fill = PatternFill(start_color="4e73df", end_color="4e73df", fill_type="solid")
    header_alignment = Alignment(horizontal='center', vertical='center')

    headers = ['S.No', 'Student Name', 'Roll Number', 'Total Fee', 'Paid Fee', 'Due Fee', 'Status', 'Due Date']
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment

    for idx, fee in enumerate(queryset, 1):
        row = idx + 1
        ws.cell(row=row, column=1, value=idx)
        ws.cell(row=row, column=2, value=fee.student.name)
        ws.cell(row=row, column=3, value=fee.student.roll_number)
        ws.cell(row=row, column=4, value=float(fee.total_fee))
        ws.cell(row=row, column=5, value=float(fee.paid_fee))
        ws.cell(row=row, column=6, value=float(fee.due_fee))
        ws.cell(row=row, column=7, value=fee.payment_status.capitalize())
        ws.cell(row=row, column=8, value=fee.due_date.strftime('%d-%m-%Y') if fee.due_date else 'N/A')

    for col in ws.columns:
        max_length = 0
        col_letter = col[0].column_letter
        for cell in col:
            if cell.value:
                max_length = max(max_length, len(str(cell.value)))
        ws.column_dimensions[col_letter].width = max_length + 5

    wb.save(output)
    output.seek(0)
    return output


# ==================== Helper Functions ====================

def get_attendance_stats(student, subject=None):
    """Get attendance statistics for a student"""
    attendance_qs = Attendance.objects.filter(student=student)
    if subject:
        attendance_qs = attendance_qs.filter(subject=subject)

    total = attendance_qs.count()
    present = attendance_qs.filter(status='present').count()
    absent = attendance_qs.filter(status='absent').count()
    leave = attendance_qs.filter(status='leave').count()

    percentage = (present / total * 100) if total > 0 else 0

    return {
        'total': total,
        'present': present,
        'absent': absent,
        'leave': leave,
        'percentage': round(percentage, 1)
    }


def get_subject_wise_attendance(student):
    """Get subject-wise attendance for a student"""
    subjects = Subject.objects.filter(
        class_group=student.class_group
    )
    result = []
    for subject in subjects:
        stats = get_attendance_stats(student, subject)
        result.append({
            'subject': subject,
            'stats': stats
        })
    return result


def get_monthly_attendance(student, year=None, month=None):
    """Get monthly attendance data for charts"""
    if not year:
        year = timezone.now().year
    if not month:
        month = timezone.now().month

    attendance_qs = Attendance.objects.filter(
        student=student,
        date__year=year,
        date__month=month
    ).order_by('date')

    dates = []
    statuses = []
    for record in attendance_qs:
        dates.append(record.date.strftime('%d %b'))
        statuses.append(record.status)

    return {
        'dates': dates,
        'statuses': statuses,
        'month': datetime(year, month, 1).strftime('%B %Y')
    }


def generate_receipt_number():
    """Generate a unique receipt number"""
    from .models import FeePayment
    last_receipt = FeePayment.objects.order_by('-id').first()
    if last_receipt:
        last_num = int(last_receipt.receipt_number.split('-')[-1])
        return f"RCP-{datetime.now().strftime('%Y%m')}-{str(last_num + 1).zfill(4)}"
    return f"RCP-{datetime.now().strftime('%Y%m')}-0001"

