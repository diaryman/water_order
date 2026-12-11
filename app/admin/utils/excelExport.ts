import { strToU8, zipSync } from 'fflate';

interface ExportOrder {
  id: number;
  status: string;
  total: number;
  member: {
    name: string;
    group: {
      name: string;
    };
  };
  round?: { roundName: string } | null;
  items?: {
    quantity: number;
    price: number;
    product: { name: string; type?: string };
  }[];
  createdAt: string | Date;
  slipUrl?: string | null;
  slips?: { url: string; bank?: string | null; amount?: number | null }[];
}

type CellValue = string | number;

interface WorksheetData {
  name: string;
  headers: string[];
  widths: number[];
  rows: CellValue[][];
}

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnName(column: number): string {
  let name = '';
  while (column > 0) {
    const remainder = (column - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    column = Math.floor((column - 1) / 26);
  }
  return name;
}

function worksheetXml(sheet: WorksheetData): string {
  const rows = [sheet.headers, ...sheet.rows];
  const lastCell = `${columnName(sheet.headers.length)}${rows.length}`;
  const columns = sheet.widths.map((width, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
  ).join('');
  const sheetRows = rows.map((row, rowIndex) => {
    const rowNumber = rowIndex + 1;
    const cells = row.map((value, columnIndex) => {
      const reference = `${columnName(columnIndex + 1)}${rowNumber}`;
      if (typeof value === 'number' && Number.isFinite(value)) {
        return `<c r="${reference}"><v>${value}</v></c>`;
      }
      return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value))}</t></is></c>`;
    }).join('');
    return `<row r="${rowNumber}">${cells}</row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastCell}"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols>${columns}</cols><sheetData>${sheetRows}</sheetData></worksheet>`;
}

export function createOrdersXlsx(orders: ExportOrder[]): Uint8Array {
  const activeOrders = orders.filter(o => o.status !== 'CANCELLED');

  const orderRows = orders.map((order) => [
    order.id,
    order.round?.roundName || '-',
    order.member?.name || '-',
    order.member?.group?.name || '-',
    order.items?.map(i => `${i.product.name} x${i.quantity}`).join(', ') || '-',
    order.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0,
    order.total,
    getStatusDisplay(order.status),
    order.slipUrl || (order.slips && order.slips.length > 0) ? 'มี' : 'ไม่มี',
    new Date(order.createdAt).toLocaleDateString('th-TH'),
    new Date(order.createdAt).toLocaleTimeString('th-TH'),
  ]);

  const productMap = new Map<string, { name: string; quantity: number; amount: number }>();
  activeOrders.forEach(order => {
    order.items?.forEach(item => {
      const key = item.product.name;
      const cur = productMap.get(key) || { name: key, quantity: 0, amount: 0 };
      cur.quantity += item.quantity;
      cur.amount += item.price * item.quantity;
      productMap.set(key, cur);
    });
  });

  const groupMap = new Map<string, { group: string; orders: number; packs: number; amount: number }>();
  activeOrders.forEach(order => {
    const gName = order.member?.group?.name || 'ไม่ระบุกลุ่ม';
    const cur = groupMap.get(gName) || { group: gName, orders: 0, packs: 0, amount: 0 };
    cur.orders += 1;
    cur.packs += order.items?.reduce((s, i) => s + i.quantity, 0) ?? 0;
    cur.amount += order.total;
    groupMap.set(gName, cur);
  });

  const sheets: WorksheetData[] = [
    {
      name: 'รายการคำสั่งซื้อ',
      headers: ['เลขที่', 'รอบ', 'ผู้สั่งซื้อ', 'กลุ่มงาน', 'รายการสินค้า', 'จำนวนแพ็ครวม', 'ยอดรวม (บาท)', 'สถานะ', 'แนบสลิป', 'วันที่', 'เวลา'],
      widths: [8, 18, 24, 24, 32, 14, 14, 14, 10, 14, 12],
      rows: orderRows,
    },
    {
      name: 'สรุปยอดสินค้า',
      headers: ['สินค้า', 'จำนวนรวม (แพ็ค)', 'ยอดเงินรวม (บาท)'],
      widths: [28, 18, 18],
      rows: productMap.size > 0
        ? Array.from(productMap.values(), product => [product.name, product.quantity, product.amount])
        : [['ไม่มีข้อมูล', 0, 0]],
    },
    {
      name: 'สรุปตามกลุ่มงาน',
      headers: ['กลุ่มงาน', 'จำนวนออเดอร์', 'จำนวนแพ็ครวม', 'ยอดเงินรวม (บาท)'],
      widths: [28, 15, 15, 18],
      rows: groupMap.size > 0
        ? Array.from(groupMap.values(), group => [group.group, group.orders, group.packs, group.amount])
        : [['ไม่มีข้อมูล', 0, 0, 0]],
    },
  ];

  const sheetOverrides = sheets.map((_, index) =>
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');
  const workbookRelationships = sheets.map((_, index) =>
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
  ).join('');
  const workbookSheets = sheets.map((sheet, index) =>
    `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
  ).join('');
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheetOverrides}</Types>`),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${workbookSheets}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${workbookRelationships}</Relationships>`),
  };
  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheetXml(sheet));
  });
  return zipSync(files);
}

export function exportOrdersToExcel(orders: ExportOrder[], filename: string = 'orders_export') {
  const timestamp = new Date().toISOString().split('T')[0];
  const blob = new Blob([createOrdersXlsx(orders) as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}_${timestamp}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getStatusDisplay(status: string): string {
  const statusMap: { [key: string]: string } = {
    PENDING: 'รอตรวจสอบ',
    SLIP_REVIEW: 'รอตรวจสลิป',
    PAID: 'ชำระแล้ว',
    COMPLETED: 'เสร็จสิ้น',
    CANCELLED: 'ยกเลิก',
  };
  return statusMap[status] || status;
}
