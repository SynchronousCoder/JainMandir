import ExcelJS from 'exceljs';
import { Receipt, Donor } from '../models';
import { series } from './reportService';

const HEAD = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB3141C' } } } as const;
const styleHeader = (ws: ExcelJS.Worksheet) => { ws.getRow(1).eachCell((c) => Object.assign(c, HEAD)); ws.views = [{ state: 'frozen', ySplit: 1 }]; };
// Prevent spreadsheet formula injection from user-entered text
const safe = (v: any) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v);

export async function receiptsWorkbook(filter: any) {
  const wb = new ExcelJS.Workbook(); wb.created = new Date();
  const ws = wb.addWorksheet('Receipts');
  ws.columns = [
    { header: 'Receipt Number', key: 'n', width: 14 }, { header: 'Receipt Date', key: 'd', width: 13 },
    { header: 'Donor Name', key: 'name', width: 26 }, { header: 'Father/Husband Name', key: 'f', width: 26 },
    { header: 'Address', key: 'a', width: 36 }, { header: 'Mobile Number', key: 'm', width: 15 }, { header: 'Email', key: 'em', width: 26 },
    { header: 'Donation Category', key: 'c', width: 20 }, { header: 'Donation Description', key: 'desc', width: 30 },
    { header: 'Amount', key: 'amt', width: 12, style: { numFmt: '#,##0' } }, { header: 'Amount in Words', key: 'w', width: 40 },
    { header: 'Received By', key: 'rb', width: 18 }, { header: 'Status', key: 's', width: 12 },
  ];
  styleHeader(ws);
  let activeTotal = 0, cancelled = 0;
  for await (const r of Receipt.find(filter).sort({ receiptNumber: 1 }).lean().cursor()) {
    const row = ws.addRow({
      n: r.receiptNumber, d: r.receiptDate, name: safe(r.donor!.name), f: safe(r.donor!.fatherOrHusbandName), a: safe(r.donor!.address),
      m: safe(r.donor!.mobileNumber), em: safe(r.donor!.email), c: r.donationCategory, desc: safe(r.donationDescription), amt: r.amount, w: safe(r.amountInWords),
      rb: safe(r.receivedBy), s: r.status,
    });
    row.getCell('d').numFmt = 'dd/mm/yyyy';
    if (r.status === 'CANCELLED') { cancelled++; row.eachCell((c) => { c.font = { color: { argb: 'FFB3141C' }, strike: true }; }); row.getCell('s').font = { bold: true, color: { argb: 'FFB3141C' } }; }
    else activeTotal += r.amount;
  }
  ws.addRow([]);
  const t = ws.addRow({ w: 'Total (ACTIVE receipts only)', amt: activeTotal }); t.font = { bold: true };
  if (cancelled) ws.addRow({ w: `Cancelled receipts excluded from total: ${cancelled}` });
  ws.autoFilter = { from: 'A1', to: 'M1' };
  return wb;
}

export async function donorsWorkbook() {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Donors');
  ws.columns = [
    { header: 'Donor Name', key: 'n', width: 26 }, { header: 'Father/Husband Name', key: 'f', width: 26 }, { header: 'Mobile Number', key: 'm', width: 15 }, { header: 'Email', key: 'em', width: 26 },
    { header: 'Address', key: 'a', width: 36 }, { header: 'Total Donations', key: 't', width: 15, style: { numFmt: '#,##0' } },
    { header: 'Total Receipts', key: 'c', width: 14 }, { header: 'Last Donation Date', key: 'l', width: 16, style: { numFmt: 'dd/mm/yyyy' } },
  ];
  styleHeader(ws);
  for await (const d of Donor.find().sort({ name: 1 }).lean().cursor())
    ws.addRow({ n: safe(d.name), f: safe(d.fatherOrHusbandName), m: safe(d.mobileNumber), em: safe(d.email), a: safe(d.address), t: d.totalDonations, c: d.totalReceipts, l: d.lastDonationDate });
  return wb;
}

export async function summaryWorkbook(range: { from?: Date; to?: Date }) {
  const wb = new ExcelJS.Workbook();
  for (const [name, group] of [['Daily', 'day'], ['Monthly', 'month'], ['Yearly', 'year'], ['By Category', 'category'], ['By Donor', 'donor']] as const) {
    const ws = wb.addWorksheet(name);
    ws.columns = [{ header: group === 'donor' ? 'Donor' : group === 'category' ? 'Category' : 'Period', key: 'k', width: 30 }, { header: 'Receipts', key: 'c', width: 12 }, { header: 'Total Amount', key: 't', width: 16, style: { numFmt: '#,##0' } }];
    styleHeader(ws);
    const rows = await series(group, range);
    rows.forEach((r) => ws.addRow({ k: safe(r.label), c: r.count, t: r.total }));
    ws.addRow({ k: 'TOTAL', c: rows.reduce((a, r) => a + r.count, 0), t: rows.reduce((a, r) => a + r.total, 0) }).font = { bold: true };
  }
  return wb;
}
