import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { createOrdersXlsx } from './excelExport';

test('exports all orders and summarizes only non-cancelled orders', () => {
  const workbook = unzipSync(createOrdersXlsx([
    {
      id: 1,
      status: 'PAID',
      total: 20,
      member: { name: 'Member One', group: { name: 'Group One' } },
      round: { roundName: 'Round One' },
      items: [{ quantity: 2, price: 10, product: { name: 'Water' } }],
      createdAt: new Date('2026-01-02T03:04:00.000Z'),
    },
    {
      id: 2,
      status: 'CANCELLED',
      total: 90,
      member: { name: 'Member Two', group: { name: 'Group Two' } },
      items: [{ quantity: 9, price: 10, product: { name: 'Cancelled Water' } }],
      createdAt: new Date('2026-01-03T03:04:00.000Z'),
    },
  ]));
  const orderSheet = strFromU8(workbook['xl/worksheets/sheet1.xml']);
  const productSheet = strFromU8(workbook['xl/worksheets/sheet2.xml']);
  const groupSheet = strFromU8(workbook['xl/worksheets/sheet3.xml']);
  const workbookXml = strFromU8(workbook['xl/workbook.xml']);

  assert.match(workbookXml, /name="รายการคำสั่งซื้อ"/);
  assert.match(workbookXml, /name="สรุปยอดสินค้า"/);
  assert.match(workbookXml, /name="สรุปตามกลุ่มงาน"/);
  assert.match(orderSheet, /<c r="A3"><v>2<\/v><\/c>/);
  assert.match(productSheet, /<t xml:space="preserve">Water<\/t>/);
  assert.match(productSheet, /<c r="B2"><v>2<\/v><\/c>/);
  assert.match(productSheet, /<c r="C2"><v>20<\/v><\/c>/);
  assert.match(groupSheet, /<t xml:space="preserve">Group One<\/t>/);
  assert.match(groupSheet, /<c r="B2"><v>1<\/v><\/c>/);
  assert.match(groupSheet, /<c r="C2"><v>2<\/v><\/c>/);
  assert.match(groupSheet, /<c r="D2"><v>20<\/v><\/c>/);
});

test('exports placeholder rows for empty summaries', () => {
  const workbook = unzipSync(createOrdersXlsx([]));

  assert.match(strFromU8(workbook['xl/worksheets/sheet2.xml']), /<t xml:space="preserve">ไม่มีข้อมูล<\/t>/);
  assert.match(strFromU8(workbook['xl/worksheets/sheet3.xml']), /<t xml:space="preserve">ไม่มีข้อมูล<\/t>/);
});
