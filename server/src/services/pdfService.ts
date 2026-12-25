import PDFDocument from 'pdfkit';

const RED = '#b3141c';
const INK = '#14213d';
const PAPER = '#fffdf6';

export interface PdfReceipt {
  receiptNumber: number; receiptDate: Date;
  donor: { name: string; fatherOrHusbandName?: string; address?: string; mobileNumber?: string };
  donationCategory: string; donationDescription?: string; amount: number; amountInWords: string;
  receivedBy?: string; status: string;
}
export interface PdfOrg {
  organizationName: string; headerText: string; registrationNumber: string; address: string; logo?: string; signature?: string;
}

const dataUrlToBuffer = (u?: string) => (u && u.startsWith('data:image/') ? Buffer.from(u.split(',')[1], 'base64') : null);
const fmtDate = (d: Date) => { const x = new Date(d); return `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}/${x.getUTCFullYear()}`; };
export const inr = (n: number) => 'Rs. ' + n.toLocaleString('en-IN') + '/-';

function swastik(doc: PDFKit.PDFDocument, cx: number, cy: number, s: number) {
  const a = s / 2;
  doc.save().lineWidth(s * 0.1).lineCap('butt').strokeColor(RED);
  // four arms with hooks
  doc.moveTo(cx - a, cy).lineTo(cx + a, cy).moveTo(cx, cy - a).lineTo(cx, cy + a);
  doc.moveTo(cx, cy - a).lineTo(cx + a * 0.6, cy - a);
  doc.moveTo(cx + a, cy).lineTo(cx + a, cy + a * 0.6);
  doc.moveTo(cx, cy + a).lineTo(cx - a * 0.6, cy + a);
  doc.moveTo(cx - a, cy).lineTo(cx - a, cy - a * 0.6);
  doc.stroke();
  doc.fillColor(RED);
  for (const [dx, dy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) doc.circle(cx + dx * a, cy + dy * a, s * 0.035).fill();
  doc.restore();
}
function jainHand(doc: PDFKit.PDFDocument, cx: number, cy: number, s: number) {
  doc.save().lineWidth(s * 0.035).strokeColor(RED);
  const pw = s * 0.34, ph = s * 0.34;
  doc.roundedRect(cx - pw / 2, cy - ph / 4, pw, ph, s * 0.07).stroke();          // palm
  const fx = [-0.36, -0.12, 0.12, 0.36].map((k) => cx + k * pw);               // fingers
  fx.forEach((x, i) => doc.roundedRect(x - s * 0.04, cy - ph / 4 - s * (i === 1 || i === 2 ? 0.3 : 0.24), s * 0.08, s * 0.3, s * 0.04).stroke());
  doc.roundedRect(cx - pw / 2 - s * 0.13, cy, s * 0.07, s * 0.22, s * 0.035).stroke(); // thumb
  doc.circle(cx, cy + ph * 0.25, s * 0.09).stroke();                              // wheel
  for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4; doc.moveTo(cx, cy + ph * 0.25).lineTo(cx + Math.cos(t) * s * 0.09, cy + ph * 0.25 + Math.sin(t) * s * 0.09).stroke(); }
  doc.restore();
}
function dotted(doc: PDFKit.PDFDocument, x1: number, x2: number, y: number) {
  doc.save().lineWidth(0.7).strokeColor('#555').dash(0.8, { space: 2.2 }).moveTo(x1, y).lineTo(x2, y).stroke().undash().restore();
}

/** Draw one receipt in a W x H box at the current origin. */
function drawReceipt(doc: PDFKit.PDFDocument, r: PdfReceipt, org: PdfOrg, duplicate: boolean, W: number, H: number) {
  doc.rect(0, 0, W, H).fill(PAPER);
  doc.lineWidth(2.2).strokeColor(RED).rect(14, 14, W - 28, H - 28).stroke();
  doc.lineWidth(0.6).rect(19, 19, W - 38, H - 38).stroke();
  const L = 36, R = W - 36;

  // header
  const logo = dataUrlToBuffer(org.logo);
  if (logo) doc.image(logo, L - 4, 30, { fit: [62, 62] });
  else { swastik(doc, L + 12, 52, 26); jainHand(doc, L + 40, 62, 50); }
  doc.fillColor(RED).font('Times-Italic').fontSize(10).text(org.headerText, L + 66, 30, { width: R - L - 132, align: 'center' });
  doc.font('Times-Bold').fontSize(17).text(org.organizationName, L + 60, 46, { width: R - L - 120, align: 'center', lineGap: 1 });
  const yAfter = doc.y + 2;
  doc.font('Times-Roman').fontSize(9.5).fillColor(INK).text(`Regd. No. ${org.registrationNumber}`, L, yAfter, { width: R - L, align: 'center' });
  doc.fontSize(9.5).text(org.address, L, doc.y + 1, { width: R - L, align: 'center' });
  const hy = doc.y + 6;
  doc.lineWidth(1.2).strokeColor(RED).moveTo(L, hy).lineTo(R, hy).stroke();
  doc.lineWidth(0.4).moveTo(L, hy + 3).lineTo(R, hy + 3).stroke();

  // number + date
  let y = hy + 16;
  doc.font('Times-Bold').fontSize(12).fillColor(RED).text('No.', L, y, { continued: true }).fillColor('#000').text(`  ${r.receiptNumber}`);
  doc.font('Times-Bold').fillColor(RED).text('Date:', R - 120, y, { continued: true }).fillColor(INK).font('Times-Roman').text(`  ${fmtDate(r.receiptDate)}`);
  dotted(doc, R - 85, R, y + 13);

  // written lines
  const lineH = 30;
  const field = (label: string, value: string | undefined, yy: number, x = L, x2 = R) => {
    doc.font('Times-Roman').fontSize(11.5).fillColor('#000').text(label, x, yy, { lineBreak: false });
    const lx = x + doc.widthOfString(label) + 6;
    dotted(doc, lx, x2, yy + 13);
    if (value) doc.font('Helvetica').fontSize(10.5).fillColor(INK).text(value, lx + 3, yy + 1, { width: x2 - lx - 6, height: 13, ellipsis: true, lineBreak: false });
    return lx;
  };
  y += 34;
  field('Received with thanks from Shri / Smt.', r.donor.name, y); y += lineH;
  field('S/o, D/o, W/o', r.donor.fatherOrHusbandName, y); y += lineH;
  field('Address', r.donor.address, y); y += lineH;
  field('Mobile No.', r.donor.mobileNumber, y, L, L + 165);
  field('Category', r.donationCategory, y, L + 180, R); y += lineH;
  field('Towards', r.donationDescription, y); y += lineH;
  const lx = field('A sum of', undefined, y);
  doc.font('Helvetica').fontSize(10.5).fillColor(INK);
  const words = r.amountInWords.split(' ');
  let l1 = ''; let i = 0;
  while (i < words.length && doc.widthOfString((l1 + ' ' + words[i]).trim()) < R - lx - 8) { l1 = (l1 + ' ' + words[i]).trim(); i++; }
  const l2 = words.slice(i).join(' ');
  doc.text(l1, lx + 3, y + 1, { lineBreak: false });
  y += lineH - 4;
  dotted(doc, L, R, y + 13);
  if (l2) doc.text(l2, L + 3, y + 1, { width: R - L - 6, height: 13, ellipsis: true, lineBreak: false });
  y += lineH;
  field('Received by', r.receivedBy, y, L, L + 200);

  // bottom: amount box (left) and signature (right)
  const by = H - 112;
  doc.lineWidth(1.6).strokeColor(RED).rect(L, by, 140, 44).stroke();
  doc.lineWidth(0.5).rect(L + 3, by + 3, 134, 38).stroke();
  doc.font('Times-Bold').fontSize(17).fillColor('#000').text(inr(r.amount), L, by + 13, { width: 140, align: 'center' });
  doc.font('Times-Roman').fontSize(8).fillColor(INK).text('Donations are acknowledged with gratitude.', L, by + 52, { width: 170 });

  const sig = dataUrlToBuffer(org.signature);
  if (sig) doc.image(sig, R - 120, by - 6, { fit: [100, 34], align: 'center' });
  doc.font('Times-Bold').fontSize(10.5).fillColor(RED).text(`For ${org.organizationName}`, R - 190, by + 32, { width: 190, align: 'right' });
  doc.lineWidth(0.7).strokeColor('#444').moveTo(R - 150, by + 28).lineTo(R, by + 28).stroke();
  doc.font('Times-Roman').fontSize(10).fillColor('#000').text('Authorized Signature', R - 190, by + 56, { width: 190, align: 'right' });

  // status marks
  if (duplicate || r.status === 'CANCELLED') {
    const label = r.status === 'CANCELLED' ? 'CANCELLED' : 'DUPLICATE';
    doc.save().translate(W / 2, H / 2).rotate(-35).fillColor(RED).fillOpacity(0.14).font('Helvetica-Bold').fontSize(W * 0.2);
    doc.text(label, -W * 0.45, -W * 0.1, { width: W * 0.9, align: 'center', lineBreak: false }).restore();
  }
}

export function renderReceiptPdf(r: PdfReceipt, org: PdfOrg, opts: { duplicate?: boolean; size?: 'A5' | 'A4' } = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const A5 = { w: 419.53, h: 595.28 };
    const doc = new PDFDocument({ size: opts.size === 'A4' ? 'A4' : [A5.w, A5.h], margin: 0, info: { Title: `Receipt ${r.receiptNumber}`, Author: org.organizationName } });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    if (opts.size === 'A4') {
      // A5 receipt centred on A4 with crop frame so it can be cut out
      doc.save().translate((595.28 - A5.w) / 2, 40);
      drawReceipt(doc, r, org, !!opts.duplicate, A5.w, A5.h);
      doc.restore();
    } else drawReceipt(doc, r, org, !!opts.duplicate, A5.w, A5.h);
    doc.end();
  });
}
