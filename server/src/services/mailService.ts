import nodemailer from 'nodemailer';
import { config } from '../config';
import { HttpError } from '../utils/errors';

export const emailEnabled = () => !!(config.smtp.host && config.smtp.from);

export async function sendReceiptEmail(o: { to: string; orgName: string; receiptNumber: number; donorName: string; amount: number; pdf: Buffer; duplicate?: boolean }) {
  if (!emailEnabled()) throw new HttpError(503, 'Email is not configured on the server (set SMTP_HOST, SMTP_FROM, etc. in .env)');
  const t = nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure, auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined });
  try {
    await t.sendMail({
      from: config.smtp.from, to: o.to,
      subject: `Donation receipt No. ${o.receiptNumber} – ${o.orgName}`,
      text: `Dear ${o.donorName},\n\nThank you for your generous donation of Rs. ${o.amount.toLocaleString('en-IN')}/-.\nPlease find your receipt No. ${o.receiptNumber} attached${o.duplicate ? ' (duplicate copy)' : ''}.\n\nWith gratitude,\n${o.orgName}`,
      attachments: [{ filename: `receipt-${o.receiptNumber}.pdf`, content: o.pdf, contentType: 'application/pdf' }],
    });
  } catch (e: any) { throw new HttpError(502, `Could not send email: ${e.message}`); }
}
