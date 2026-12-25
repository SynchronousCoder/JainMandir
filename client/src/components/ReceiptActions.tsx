import { useState } from 'react';
import { api, downloadPdf, errMsg, openPdf, printPdf, Receipt } from '../api';
import { useToast } from '../toast';

export default function ReceiptActions({ r, compact = false, extra }: { r: Receipt; compact?: boolean; extra?: React.ReactNode }) {
  const toast = useToast(); const [size, setSize] = useState<'A5' | 'A4'>('A5');
  const run = (fn: () => Promise<any>) => async () => { try { await fn(); } catch (e) { toast.err(errMsg(e)); } };
  const cls = compact ? 'btn-ghost btn-sm' : 'btn-ghost';
  return (<div className="flex flex-wrap items-center gap-1">
    <button className={cls} onClick={run(() => openPdf(r._id, { size }))}>View</button>
    <button className={cls} onClick={run(() => downloadPdf(r, { size }))}>PDF</button>
    <button className={cls} onClick={run(() => printPdf(r._id, { size }))}>Print</button>
    <button className={cls} title="Original number, DUPLICATE watermark" onClick={run(() => openPdf(r._id, { duplicate: true, size }))}>Duplicate</button>
    <select className="rounded border border-stone-300 px-1 py-1 text-xs" value={size} onChange={(e) => setSize(e.target.value as any)} aria-label="Paper size"><option>A5</option><option>A4</option></select>
    <button className={cls} onClick={run(async () => {
      const to = window.prompt('Send receipt PDF to this email address:', r.donor.email || ''); if (!to) return;
      await api.post(`/receipts/${r._id}/email`, { to }); toast.ok(`Receipt #${r.receiptNumber} emailed to ${to}`);
    })}>Email</button>
    {extra}</div>);
}
