import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, CATEGORIES, errMsg, fmtDate, inr, Receipt } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { Modal, Pager, PageTitle, Spinner, StatusBadge, useDebounced } from '../components/ui';
import ReceiptActions from '../components/ReceiptActions';
import ReceiptForm from '../components/ReceiptForm';

interface Filters { q: string; dateFrom: string; dateTo: string; category: string; minAmount: string; maxAmount: string; status: string }
const empty: Filters = { q: '', dateFrom: '', dateTo: '', category: '', minAmount: '', maxAmount: '', status: '' };

export default function ReceiptHistory() {
  const { user } = useAuth(); const toast = useToast(); const admin = user?.role === 'ADMIN';
  const [sp] = useSearchParams();
  const [f, setF] = useState<Filters>({ ...empty, q: sp.get('q') || '' });
  const df = useDebounced(f, 300);
  const [page, setPage] = useState(1); const [sortBy, setSortBy] = useState('receiptNumber'); const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [data, setData] = useState<{ items: Receipt[]; total: number; pages: number } | null>(null);
  const [editing, setEditing] = useState<Receipt | null>(null); const [cancelling, setCancelling] = useState<Receipt | null>(null); const [reason, setReason] = useState('');
  const [audit, setAudit] = useState<any[] | null>(null);

  const load = useCallback(() => { api.get('/receipts', { params: { ...Object.fromEntries(Object.entries(df).filter(([, v]) => v)), page, sortBy, sortDir } }).then((r) => setData(r.data)).catch((e) => toast.err(errMsg(e))); }, [df, page, sortBy, sortDir]); // eslint-disable-line
  useEffect(load, [load]); useEffect(() => setPage(1), [df]);
  const sort = (k: string) => { if (k === sortBy) setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); else { setSortBy(k); setSortDir('desc'); } };
  const arrow = (k: string) => (sortBy === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');
  const set = (k: keyof Filters, v: string) => setF((p) => ({ ...p, [k]: v }));
  const doCancel = async () => { try { await api.post(`/receipts/${cancelling!._id}/cancel`, { reason }); toast.ok(`Receipt #${cancelling!.receiptNumber} cancelled`); setCancelling(null); setReason(''); load(); } catch (e) { toast.err(errMsg(e)); } };
  const exportXlsx = async () => {
    const { downloadFile } = await import('../api');
    const p = new URLSearchParams(Object.entries(df).filter(([, v]) => v) as any).toString();
    downloadFile(`/reports/export/receipts?${p}`, 'receipts.xlsx').catch((e) => toast.err(errMsg(e)));
  };

  return (<div>
    <PageTitle right={admin && <button className="btn-ghost" onClick={exportXlsx}>Export filtered to Excel</button>}>Receipt History</PageTitle>
    <div className="card mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <input className="input lg:col-span-2" placeholder="Search receipt no., donor, mobile, description…" value={f.q} onChange={(e) => set('q', e.target.value)} />
      <select className="input" value={f.category} onChange={(e) => set('category', e.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      <select className="input" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">All statuses</option><option>ACTIVE</option><option>CANCELLED</option></select>
      <input className="input" type="date" aria-label="From date" value={f.dateFrom} onChange={(e) => set('dateFrom', e.target.value)} />
      <input className="input" type="date" aria-label="To date" value={f.dateTo} onChange={(e) => set('dateTo', e.target.value)} />
      <input className="input" inputMode="numeric" placeholder="Min amount" value={f.minAmount} onChange={(e) => set('minAmount', e.target.value.replace(/\D/g, ''))} />
      <div className="flex gap-2"><input className="input" inputMode="numeric" placeholder="Max amount" value={f.maxAmount} onChange={(e) => set('maxAmount', e.target.value.replace(/\D/g, ''))} /><button className="btn-ghost" onClick={() => setF(empty)}>Clear</button></div>
    </div>
    <div className="card overflow-x-auto p-0">
      {!data ? <Spinner /> : <table className="min-w-full divide-y divide-stone-200">
        <thead className="bg-stone-50"><tr>
          {[['receiptNumber', 'Receipt No.'], ['receiptDate', 'Date'], ['donor.name', 'Donor'], ['donationCategory', 'Category'], ['amount', 'Amount'], ['status', 'Status']].map(([k, l]) =>
            <th key={k} className="th cursor-pointer select-none" onClick={() => sort(k)}>{l}{arrow(k)}</th>)}<th className="th">Actions</th></tr></thead>
        <tbody className="divide-y divide-stone-100">
          {data.items.map((r) => (<tr key={r._id} className={r.status === 'CANCELLED' ? 'bg-red-50/50 text-stone-500' : ''}>
            <td className="td font-semibold">{r.receiptNumber}</td><td className="td">{fmtDate(r.receiptDate)}</td>
            <td className="td">{r.donor.name}<div className="text-xs text-stone-500">{r.donor.mobileNumber}</div></td><td className="td">{r.donationCategory}</td>
            <td className={`td font-medium ${r.status === 'CANCELLED' ? 'line-through' : ''}`}>{inr(r.amount)}</td><td className="td"><StatusBadge s={r.status} /></td>
            <td className="td"><ReceiptActions r={r} compact extra={admin && <>
              {r.status === 'ACTIVE' && <button className="btn-ghost btn-sm" onClick={() => setEditing(r)}>Edit</button>}
              {r.status === 'ACTIVE' && <button className="btn-ghost btn-sm text-red-700" onClick={() => setCancelling(r)}>Cancel</button>}
              <button className="btn-ghost btn-sm" onClick={async () => setAudit((await api.get(`/receipts/${r._id}/audit`)).data)}>History</button></>} /></td></tr>))}
          {!data.items.length && <tr><td colSpan={7} className="td py-8 text-center text-stone-500">No receipts found</td></tr>}
        </tbody></table>}
    </div>
    {data && <Pager page={page} pages={data.pages} total={data.total} onPage={setPage} />}
    {editing && <Modal title="Edit receipt" onClose={() => setEditing(null)} wide><ReceiptForm initial={editing} onSaved={() => { setEditing(null); load(); }} onCancel={() => setEditing(null)} /></Modal>}
    {cancelling && <Modal title={`Cancel receipt #${cancelling.receiptNumber}?`} onClose={() => setCancelling(null)}>
      <p className="mb-3 text-sm">This marks the receipt as <b>CANCELLED</b> ({inr(cancelling.amount)} from {cancelling.donor.name}). It stays in the records, is excluded from totals, and its number is never reused. This cannot be undone.</p>
      <label className="label">Reason (required)</label><input className="input mb-4" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setCancelling(null)}>Keep receipt</button><button className="btn" disabled={reason.trim().length < 3} onClick={doCancel}>Cancel receipt</button></div></Modal>}
    {audit && <Modal title="Edit history" onClose={() => setAudit(null)} wide>
      <div className="max-h-[60vh] space-y-3 overflow-auto text-sm">{audit.map((a) => <div key={a._id} className="rounded border p-2"><b>{a.action}</b> by {a.performedByName} · {new Date(a.timestamp).toLocaleString()}
        {a.action !== 'CREATE' && <pre className="mt-1 overflow-auto bg-stone-50 p-2 text-xs">{JSON.stringify({ before: a.previous, after: a.updated }, null, 1)}</pre>}</div>)}</div></Modal>}
  </div>);
}
