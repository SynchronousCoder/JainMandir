import { useEffect, useState } from 'react';
import { api, downloadFile, errMsg, fmtDate, inr, Donor, Receipt } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { Modal, Pager, PageTitle, Spinner, StatusBadge, useDebounced } from '../components/ui';
import ReceiptActions from '../components/ReceiptActions';

export default function Donors() {
  const toast = useToast(); const admin = useAuth().user?.role === 'ADMIN';
  const [q, setQ] = useState(''); const dq = useDebounced(q); const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Donor[]; total: number; pages: number } | null>(null);
  const [detail, setDetail] = useState<{ donor: Donor; receipts: Receipt[] } | null>(null);
  useEffect(() => setPage(1), [dq]);
  useEffect(() => { api.get('/donors', { params: { q: dq, page } }).then((r) => setData(r.data)).catch((e) => toast.err(errMsg(e))); }, [dq, page]); // eslint-disable-line
  const open = async (id: string) => setDetail((await api.get(`/donors/${id}`)).data);
  const csv = () => {
    if (!detail) return; const esc = (s: any) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const rows = [['Receipt No', 'Date', 'Category', 'Description', 'Amount', 'Status'], ...detail.receipts.map((r) => [r.receiptNumber, fmtDate(r.receiptDate), r.donationCategory, r.donationDescription, r.amount, r.status])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' })); a.download = `donor-${detail.donor.name}.csv`; a.click();
  };
  return (<div>
    <PageTitle right={admin && <button className="btn-ghost" onClick={() => downloadFile('/reports/export/donors', 'donors.xlsx').catch((e) => toast.err(errMsg(e)))}>Export donors to Excel</button>}>Donors</PageTitle>
    <input className="input mb-4 max-w-md" placeholder="Search by name, mobile or address…" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="card overflow-x-auto p-0">{!data ? <Spinner /> : <table className="min-w-full divide-y divide-stone-200">
      <thead className="bg-stone-50"><tr>{['Donor', 'Mobile', 'Address', 'Total donations', 'Receipts', 'Last donation'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-stone-100">{data.items.map((d) => <tr key={d._id} className="cursor-pointer hover:bg-stone-50" onClick={() => open(d._id)}>
        <td className="td font-medium text-brand">{d.name}</td><td className="td">{d.mobileNumber}</td><td className="td">{d.address}</td><td className="td">{inr(d.totalDonations)}</td><td className="td">{d.totalReceipts}</td><td className="td">{d.lastDonationDate ? fmtDate(d.lastDonationDate) : '—'}</td></tr>)}
        {!data.items.length && <tr><td colSpan={6} className="td py-8 text-center text-stone-500">No donors found</td></tr>}</tbody></table>}</div>
    {data && <Pager page={page} pages={data.pages} total={data.total} onPage={setPage} />}
    {detail && <Modal title={detail.donor.name} onClose={() => setDetail(null)} wide>
      <div className="mb-3 grid gap-1 text-sm sm:grid-cols-2"><div>Father/Husband: {detail.donor.fatherOrHusbandName || '—'}</div><div>Mobile: {detail.donor.mobileNumber || '—'}</div><div>Email: {detail.donor.email || '—'}</div><div className="sm:col-span-2">Address: {detail.donor.address || '—'}</div>
        <div>Total donated: <b>{inr(detail.donor.totalDonations)}</b></div><div>Active receipts: <b>{detail.donor.totalReceipts}</b></div></div>
      <div className="max-h-[50vh] overflow-auto"><table className="min-w-full text-sm"><thead><tr><th className="th">No.</th><th className="th">Date</th><th className="th">Category</th><th className="th">Amount</th><th className="th">Status</th><th className="th"></th></tr></thead>
        <tbody>{detail.receipts.map((r) => <tr key={r._id} className="border-t"><td className="td">{r.receiptNumber}</td><td className="td">{fmtDate(r.receiptDate)}</td><td className="td">{r.donationCategory}<div className="text-xs text-stone-500">{r.donationDescription}</div></td>
          <td className="td">{inr(r.amount)}</td><td className="td"><StatusBadge s={r.status} /></td><td className="td"><ReceiptActions r={r} compact /></td></tr>)}</tbody></table></div>
      <div className="mt-3 text-right"><button className="btn-ghost" onClick={csv}>Download donation history (CSV)</button></div></Modal>}
  </div>);
}
