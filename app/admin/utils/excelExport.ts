import * as XLSX from 'xlsx';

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

export function exportOrdersToExcel(orders: ExportOrder[], filename: string = 'orders_export') {
  const activeOrders = orders.filter(o => o.status !== 'CANCELLED');

  // Sheet 1: รายละเอียดออเดอร์ทั้งหมด
  const orderRows = orders.map((order) => ({
    'เลขที่': order.id,
    'รอบ': order.round?.roundName || '-',
    'ผู้สั่งซื้อ': order.member?.name || '-',
    'กลุ่มงาน': order.member?.group?.name || '-',
    'รายการสินค้า': order.items?.map(i => `${i.product.name} x${i.quantity}`).join(', ') || '-',
    'จำนวนแพ็ครวม': order.items?.reduce((s, i) => s + i.quantity, 0) ?? 0,
    'ยอดรวม (บาท)': order.total,
    'สถานะ': getStatusDisplay(order.status),
    'แนบสลิป': order.slipUrl || (order.slips && order.slips.length > 0) ? 'มี' : 'ไม่มี',
    'วันที่': new Date(order.createdAt).toLocaleDateString('th-TH'),
    'เวลา': new Date(order.createdAt).toLocaleTimeString('th-TH'),
  }));

  const wsOrders = XLSX.utils.json_to_sheet(orderRows);
  wsOrders['!cols'] = [
    { wch: 8 },
    { wch: 18 },
    { wch: 24 },
    { wch: 24 },
    { wch: 32 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 12 },
  ];

  // Sheet 2: สรุปยอดสินค้าสำหรับสั่งโรงน้ำ (ไม่รวมที่ยกเลิก)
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

  const productRows = Array.from(productMap.values()).map(p => ({
    'สินค้า': p.name,
    'จำนวนรวม (แพ็ค)': p.quantity,
    'ยอดเงินรวม (บาท)': p.amount,
  }));
  const wsProducts = XLSX.utils.json_to_sheet(
    productRows.length > 0 ? productRows : [{ 'สินค้า': 'ไม่มีข้อมูล', 'จำนวนรวม (แพ็ค)': 0, 'ยอดเงินรวม (บาท)': 0 }]
  );
  wsProducts['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 18 }];

  // Sheet 3: สรุปแยกตามกลุ่มงาน (ไม่รวมที่ยกเลิก)
  const groupMap = new Map<string, { group: string; orders: number; packs: number; amount: number }>();
  activeOrders.forEach(order => {
    const gName = order.member?.group?.name || 'ไม่ระบุกลุ่ม';
    const cur = groupMap.get(gName) || { group: gName, orders: 0, packs: 0, amount: 0 };
    cur.orders += 1;
    cur.packs += order.items?.reduce((s, i) => s + i.quantity, 0) ?? 0;
    cur.amount += order.total;
    groupMap.set(gName, cur);
  });

  const groupRows = Array.from(groupMap.values()).map(g => ({
    'กลุ่มงาน': g.group,
    'จำนวนออเดอร์': g.orders,
    'จำนวนแพ็ครวม': g.packs,
    'ยอดเงินรวม (บาท)': g.amount,
  }));
  const wsGroups = XLSX.utils.json_to_sheet(
    groupRows.length > 0 ? groupRows : [{ 'กลุ่มงาน': 'ไม่มีข้อมูล', 'จำนวนออเดอร์': 0, 'จำนวนแพ็ครวม': 0, 'ยอดเงินรวม (บาท)': 0 }]
  );
  wsGroups['!cols'] = [{ wch: 28 }, { wch: 15 }, { wch: 15 }, { wch: 18 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, wsOrders, 'รายการคำสั่งซื้อ');
  XLSX.utils.book_append_sheet(workbook, wsProducts, 'สรุปยอดสินค้า');
  XLSX.utils.book_append_sheet(workbook, wsGroups, 'สรุปตามกลุ่มงาน');

  const timestamp = new Date().toISOString().split('T')[0];
  XLSX.writeFile(workbook, `${filename}_${timestamp}.xlsx`);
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
