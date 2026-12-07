import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import path from 'path';

type ReceiptOrder = {
  id: number;
  total: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  transferInfo: string | null;
  member: { name: string; group: { name: string } };
  round: { roundName: string } | null;
  items: { quantity: number; price: number; product: { name: string } }[];
  statusHistory: { toStatus: string; createdAt: Date }[];
};

const COLORS = {
  navy: '#17324D',
  blue: '#0F6CBD',
  lightBlue: '#EAF4FB',
  text: '#243447',
  muted: '#6B7C8F',
  line: '#D9E2EA',
  soft: '#F6F8FA',
  green: '#16803C',
  lightGreen: '#EAF8EF',
};

function formatThaiDate(date: Date) {
  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date).replace(',', ' เวลา') + ' น.';
}

function formatMoney(value: number) {
  return value.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function readThaiNumber(value: string): string {
  const digits = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const places = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  const normalized = value.replace(/^0+/, '') || '0';
  if (normalized === '0') return 'ศูนย์';

  if (normalized.length > 6) {
    const head = normalized.slice(0, -6);
    const tail = normalized.slice(-6);
    return `${readThaiNumber(head)}ล้าน${Number(tail) ? readThaiNumber(tail) : ''}`;
  }

  return normalized.split('').map((char, index) => {
    const digit = Number(char);
    if (digit === 0) return '';
    const position = normalized.length - index - 1;
    if (position === 1 && digit === 1) return 'สิบ';
    if (position === 1 && digit === 2) return 'ยี่สิบ';
    if (position === 0 && digit === 1 && normalized.length > 1) return 'เอ็ด';
    return `${digits[digit]}${places[position]}`;
  }).join('');
}

function thaiBahtText(amount: number) {
  const fixed = amount.toFixed(2);
  const [baht, satang] = fixed.split('.');
  const bahtText = `${readThaiNumber(baht)}บาท`;
  return Number(satang) === 0 ? `${bahtText}ถ้วน` : `${bahtText}${readThaiNumber(satang)}สตางค์`;
}

function drawLine(doc: PDFKit.PDFDocument, y: number, x1 = 48, x2 = 547) {
  doc.moveTo(x1, y).lineTo(x2, y).lineWidth(0.7).strokeColor(COLORS.line).stroke();
}

export async function createReceiptPdf(order: ReceiptOrder, verificationUrl: string): Promise<Buffer> {
  const regularFont = path.join(process.cwd(), 'public/fonts/Prompt-Regular.ttf');
  const semiboldFont = path.join(process.cwd(), 'public/fonts/Prompt-SemiBold.ttf');
  const paidAt = order.statusHistory.find(item => item.toStatus === 'PAID')?.createdAt || order.updatedAt;
  const receiptNumber = `RC-${order.id.toString().padStart(6, '0')}`;
  const qrBuffer = await QRCode.toBuffer(verificationUrl, { width: 220, margin: 1, errorCorrectionLevel: 'M' });

  const doc = new PDFDocument({
    size: 'A4',
    font: regularFont,
    margins: { top: 42, right: 48, bottom: 42, left: 48 },
    info: {
      Title: `ใบเสร็จรับเงิน ${receiptNumber}`,
      Author: 'ระบบสั่งน้ำดื่ม สำนักวิทยาการสารสนเทศ',
      Subject: `ใบเสร็จรับเงินสำหรับออเดอร์ ${order.id}`,
      CreationDate: new Date(),
    },
    bufferPages: true,
  });

  doc.registerFont('Prompt', regularFont);
  doc.registerFont('Prompt-Semibold', semiboldFont);
  doc.font('Prompt');

  const chunks: Buffer[] = [];
  doc.on('data', chunk => chunks.push(Buffer.from(chunk)));
  const completed = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.rect(0, 0, 595.28, 11).fill(COLORS.navy);
  doc.roundedRect(48, 40, 42, 42, 12).fill(COLORS.lightBlue);
  doc.font('Prompt-Semibold').fontSize(20).fillColor(COLORS.blue).text('W', 57, 48, { width: 24, align: 'center' });
  doc.font('Prompt-Semibold').fontSize(12).fillColor(COLORS.navy).text('ระบบสั่งน้ำดื่ม', 102, 43);
  doc.font('Prompt').fontSize(8.5).fillColor(COLORS.muted).text('สวัสดิการสำนักวิทยาการสารสนเทศ', 102, 60);
  doc.text('สำนักงานศาลปกครอง', 102, 72);

  doc.image(qrBuffer, 487, 35, { width: 60, height: 60 });
  doc.fontSize(6.5).fillColor(COLORS.muted).text('สแกนเพื่อตรวจสอบ', 477, 96, { width: 80, align: 'center' });

  doc.font('Prompt-Semibold').fontSize(25).fillColor(COLORS.navy).text('ใบเสร็จรับเงิน', 48, 122);
  doc.font('Prompt').fontSize(9).fillColor(COLORS.muted).text('RECEIPT', 49, 154, { characterSpacing: 2.2 });
  doc.roundedRect(396, 121, 151, 45, 8).fill(COLORS.soft);
  doc.font('Prompt').fontSize(7.5).fillColor(COLORS.muted).text('เลขที่ใบเสร็จ', 409, 130);
  doc.font('Prompt-Semibold').fontSize(12.5).fillColor(COLORS.blue).text(receiptNumber, 409, 143);

  drawLine(doc, 184);

  doc.font('Prompt').fontSize(7.5).fillColor(COLORS.muted).text('ได้รับเงินจาก', 48, 201);
  doc.font('Prompt-Semibold').fontSize(11).fillColor(COLORS.text).text(order.member.name, 48, 216, { width: 235 });
  doc.font('Prompt').fontSize(8.5).fillColor(COLORS.muted).text(order.member.group.name, 48, 234, { width: 235 });

  doc.fontSize(7.5).fillColor(COLORS.muted).text('วันที่รับชำระ', 310, 201);
  doc.font('Prompt-Semibold').fontSize(9.2).fillColor(COLORS.text).text(formatThaiDate(paidAt), 310, 216, { width: 237 });
  doc.font('Prompt').fontSize(8).fillColor(COLORS.muted).text(`รอบ: ${order.round?.roundName || '-'}`, 310, 234, { width: 237 });

  const tableTop = 270;
  const columns = { no: 48, description: 82, qty: 337, price: 397, amount: 477, end: 547 };
  doc.roundedRect(48, tableTop, 499, 31, 7).fill(COLORS.navy);
  doc.font('Prompt-Semibold').fontSize(8).fillColor('#FFFFFF');
  doc.text('ลำดับ', columns.no, tableTop + 10, { width: 34, align: 'center' });
  doc.text('รายการ', columns.description + 8, tableTop + 10, { width: 240 });
  doc.text('จำนวน', columns.qty, tableTop + 10, { width: 60, align: 'center' });
  doc.text('ราคา/หน่วย', columns.price, tableTop + 10, { width: 80, align: 'right' });
  doc.text('จำนวนเงิน', columns.amount, tableTop + 10, { width: 70, align: 'right' });

  let y = tableTop + 31;
  order.items.forEach((item, index) => {
    const rowHeight = 36;
    if (index % 2 === 1) doc.rect(48, y, 499, rowHeight).fill(COLORS.soft);
    doc.font('Prompt').fontSize(8.5).fillColor(COLORS.text);
    doc.text(String(index + 1), columns.no, y + 12, { width: 34, align: 'center' });
    doc.text(item.product.name, columns.description + 8, y + 10, { width: 240 });
    doc.text(String(item.quantity), columns.qty, y + 10, { width: 60, align: 'center' });
    doc.text(formatMoney(item.price), columns.price, y + 10, { width: 80, align: 'right' });
    doc.font('Prompt-Semibold').text(formatMoney(item.quantity * item.price), columns.amount, y + 10, { width: 70, align: 'right' });
    y += rowHeight;
    drawLine(doc, y);
  });

  y += 15;
  doc.font('Prompt').fontSize(8.5).fillColor(COLORS.muted).text('รวมเป็นเงิน', 337, y, { width: 120, align: 'right' });
  doc.font('Prompt-Semibold').fontSize(10).fillColor(COLORS.text).text(formatMoney(order.total), 477, y, { width: 70, align: 'right' });
  y += 24;
  doc.roundedRect(310, y, 237, 46, 8).fill(COLORS.lightBlue);
  doc.font('Prompt-Semibold').fontSize(9).fillColor(COLORS.navy).text('ยอดรวมสุทธิ', 324, y + 8);
  doc.fontSize(17).fillColor(COLORS.blue).text(`${formatMoney(order.total)} บาท`, 395, y + 9, { width: 138, align: 'right' });
  y += 56;
  doc.font('Prompt').fontSize(8).fillColor(COLORS.muted).text(`(${thaiBahtText(order.total)})`, 48, y, { width: 499, align: 'right' });

  y += 29;
  doc.roundedRect(48, y, 499, 45, 8).fill(COLORS.lightGreen);
  doc.font('Prompt-Semibold').fontSize(10).fillColor(COLORS.green).text('ชำระเงินเรียบร้อยแล้ว', 63, y + 9);
  doc.font('Prompt').fontSize(7.5).fillColor(COLORS.green).text(`วิธีชำระเงิน: ${order.transferInfo ? 'เงินโอน (อ้างอิงข้อมูลการโอนในระบบ)' : 'เงินโอน'}`, 63, y + 25);

  const signatureY = Math.max(y + 85, 650);
  doc.font('Prompt').fontSize(8).fillColor(COLORS.muted);
  doc.text('ลงชื่อ ........................................................', 66, signatureY, { width: 195, align: 'center' });
  doc.text('ลงชื่อ ........................................................', 334, signatureY, { width: 195, align: 'center' });
  doc.text('ผู้ชำระเงิน / ผู้รับสินค้า', 66, signatureY + 20, { width: 195, align: 'center' });
  doc.text('ผู้รับเงิน / ผู้ส่งมอบสินค้า', 334, signatureY + 20, { width: 195, align: 'center' });
  doc.text('วันที่ ........../........../..........', 66, signatureY + 38, { width: 195, align: 'center' });
  doc.text('วันที่ ........../........../..........', 334, signatureY + 38, { width: 195, align: 'center' });

  drawLine(doc, 756);
  doc.font('Prompt').fontSize(7).fillColor(COLORS.muted).text(
    'เอกสารนี้ออกจากระบบอิเล็กทรอนิกส์ ใช้เป็นหลักฐานการรับชำระเงินสำหรับสวัสดิการสั่งน้ำดื่ม ไม่ใช่ใบกำกับภาษี',
    48, 766, { width: 499, align: 'center' }
  );
  doc.text(`รหัสอ้างอิง: WATER-ORDER:${order.id}`, 48, 783, { width: 499, align: 'center' });

  doc.end();
  return completed;
}
