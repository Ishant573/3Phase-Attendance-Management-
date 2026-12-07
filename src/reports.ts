import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { Attendance, Fee, FeePayment, store } from './store.js';

export function generateAttendancePdf(
  records: Attendance[],
  className: string,
  sectionName: string,
  subjectName: string,
  dateFrom: string,
  dateTo: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).font('Helvetica-Bold').text('Attendance Report', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').text(`Class: ${className} | Section: ${sectionName} | Subject: ${subjectName}`);
    doc.text(`Period: ${dateFrom || 'Start'} to ${dateTo || 'End'}`);
    doc.moveDown(1);

    // Table header
    const startX = 40;
    let y = doc.y;
    const colWidths = [35, 160, 110, 95, 95];
    const headers = ['#', 'Student Name', 'Roll No.', 'Date', 'Status'];

    doc.rect(startX, y, colWidths.reduce((a, b) => a + b, 0), 22).fill('#4e73df');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
    let x = startX + 6;
    headers.forEach((h, i) => {
      doc.text(h, x, y + 6, { width: colWidths[i] - 8, align: 'left' });
      x += colWidths[i];
    });
    y += 22;

    doc.fillColor('#000000').font('Helvetica').fontSize(9);
    records.forEach((rec, idx) => {
      if (y > 760) {
        doc.addPage();
        y = 40;
      }
      const student = store.getStudentById(rec.student_id);
      const row = [
        String(idx + 1),
        student?.name || 'Unknown',
        student?.roll_number || '-',
        rec.date,
        rec.status.charAt(0).toUpperCase() + rec.status.slice(1),
      ];
      doc.rect(startX, y, colWidths.reduce((a, b) => a + b, 0), 20).stroke('#cccccc');
      let rx = startX + 6;
      row.forEach((cell, i) => {
        doc.text(cell, rx, y + 5, { width: colWidths[i] - 8, align: 'left' });
        rx += colWidths[i];
      });
      y += 20;
    });

    const present = records.filter((r) => r.status === 'present').length;
    const absent = records.filter((r) => r.status === 'absent').length;
    const leave = records.filter((r) => r.status === 'leave').length;
    const total = records.length;

    doc.moveDown(1.5);
    if (total > 0) {
      const pct = ((present / total) * 100).toFixed(1);
      doc.font('Helvetica-Bold').fontSize(10).text(
        `Summary: Present: ${present} | Absent: ${absent} | Leave: ${leave} | Total: ${total}`,
        startX
      );
      doc.text(`Overall Attendance: ${pct}%`, startX);
    } else {
      doc.font('Helvetica').fontSize(10).text('No attendance records matched the selected criteria.', startX);
    }

    doc.end();
  });
}

export function generateFeeReportPdf(fees: Fee[], schoolName = 'Attendance Management System'): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).font('Helvetica-Bold').text(schoolName, { align: 'center' });
    doc.fontSize(13).font('Helvetica').text('Fee Report', { align: 'center' });
    doc.moveDown(1);

    const startX = 40;
    let y = doc.y;
    const colWidths = [30, 140, 100, 65, 65, 65, 55];
    const headers = ['#', 'Student', 'Roll No.', 'Total', 'Paid', 'Due', 'Status'];

    doc.rect(startX, y, colWidths.reduce((a, b) => a + b, 0), 22).fill('#4e73df');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
    let x = startX + 4;
    headers.forEach((h, i) => {
      doc.text(h, x, y + 6, { width: colWidths[i] - 6 });
      x += colWidths[i];
    });
    y += 22;

    let totalFee = 0;
    let totalPaid = 0;
    let totalDue = 0;

    doc.fillColor('#000000').font('Helvetica').fontSize(9);
    fees.forEach((fee, idx) => {
      if (y > 760) {
        doc.addPage();
        y = 40;
      }
      const student = store.getStudentById(fee.student_id);
      totalFee += fee.total_fee;
      totalPaid += fee.paid_fee;
      totalDue += fee.due_fee;

      const row = [
        String(idx + 1),
        student?.name || 'Unknown',
        student?.roll_number || '-',
        `$${fee.total_fee.toFixed(2)}`,
        `$${fee.paid_fee.toFixed(2)}`,
        `$${fee.due_fee.toFixed(2)}`,
        fee.payment_status.charAt(0).toUpperCase() + fee.payment_status.slice(1),
      ];
      doc.rect(startX, y, colWidths.reduce((a, b) => a + b, 0), 20).stroke('#cccccc');
      let rx = startX + 4;
      row.forEach((cell, i) => {
        doc.text(cell, rx, y + 5, { width: colWidths[i] - 6 });
        rx += colWidths[i];
      });
      y += 20;
    });

    doc.rect(startX, y, colWidths.reduce((a, b) => a + b, 0), 22).fill('#e0e0e0');
    doc.fillColor('#000000').font('Helvetica-Bold').fontSize(9);
    const totalsRow = ['', '', 'TOTAL', `$${totalFee.toFixed(2)}`, `$${totalPaid.toFixed(2)}`, `$${totalDue.toFixed(2)}`, ''];
    let tx = startX + 4;
    totalsRow.forEach((cell, i) => {
      doc.text(cell, tx, y + 6, { width: colWidths[i] - 6 });
      tx += colWidths[i];
    });

    doc.end();
  });
}

export function generateFeeReceiptPdf(payment: FeePayment): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const fee = store.fees.find((f) => f.id === payment.fee_id);
    const student = fee ? store.getStudentById(fee.student_id) : undefined;
    const cls = student ? store.getClassById(student.class_group_id) : undefined;

    doc.fontSize(22).font('Helvetica-Bold').text('FEE RECEIPT', { align: 'center' });
    doc.moveDown(1.5);

    const rows: [string, string][] = [
      ['Receipt No:', payment.receipt_number],
      ['Student Name:', student?.name || '-'],
      ['Roll Number:', student?.roll_number || '-'],
      ['Class:', cls?.name || '-'],
      ['Amount Paid:', `$${payment.amount.toFixed(2)}`],
      ['Payment Date:', payment.payment_date.toISOString().slice(0, 16).replace('T', ' ')],
      ['Payment Method:', payment.payment_method.charAt(0).toUpperCase() + payment.payment_method.slice(1)],
    ];

    let y = doc.y;
    rows.forEach(([label, val]) => {
      doc.rect(70, y, 160, 26).stroke('#999999');
      doc.rect(230, y, 290, 26).stroke('#999999');
      doc.font('Helvetica-Bold').fontSize(11).text(label, 78, y + 7, { width: 145 });
      doc.font('Helvetica').fontSize(11).text(val, 238, y + 7, { width: 275 });
      y += 26;
    });

    doc.moveDown(3);
    doc.font('Helvetica').fontSize(10).text('This is a computer-generated receipt.', 70, y + 30);

    doc.end();
  });
}

export async function exportAttendanceExcel(records: Attendance[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Attendance Report');

  ws.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Student Name', key: 'name', width: 24 },
    { header: 'Roll Number', key: 'roll', width: 18 },
    { header: 'Class', key: 'cls', width: 14 },
    { header: 'Section', key: 'section', width: 12 },
    { header: 'Subject', key: 'subject', width: 20 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Status', key: 'status', width: 12 },
  ];

  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4E73DF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  records.forEach((rec, idx) => {
    const student = store.getStudentById(rec.student_id);
    const cls = store.getClassById(rec.class_group_id);
    const sec = store.getSectionById(rec.section_id);
    const sub = store.getSubjectById(rec.subject_id);
    ws.addRow({
      sno: idx + 1,
      name: student?.name || '',
      roll: student?.roll_number || '',
      cls: cls?.name || '',
      section: sec?.name || '',
      subject: sub?.name || '',
      date: rec.date,
      status: rec.status.charAt(0).toUpperCase() + rec.status.slice(1),
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function exportFeeExcel(fees: Fee[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Fee Report');

  ws.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Student Name', key: 'name', width: 24 },
    { header: 'Roll Number', key: 'roll', width: 18 },
    { header: 'Total Fee', key: 'total', width: 14 },
    { header: 'Paid Fee', key: 'paid', width: 14 },
    { header: 'Due Fee', key: 'due', width: 14 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Due Date', key: 'dueDate', width: 14 },
  ];

  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4E73DF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  fees.forEach((fee, idx) => {
    const student = store.getStudentById(fee.student_id);
    ws.addRow({
      sno: idx + 1,
      name: student?.name || '',
      roll: student?.roll_number || '',
      total: fee.total_fee,
      paid: fee.paid_fee,
      due: fee.due_fee,
      status: fee.payment_status.charAt(0).toUpperCase() + fee.payment_status.slice(1),
      dueDate: fee.due_date || 'N/A',
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
