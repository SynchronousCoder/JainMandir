import { useEffect, useState } from 'react';
import { api, downloadFile, errMsg, inr } from '../api';
import { useToast } from '../toast';
import { PageTitle, Spinner } from '../components/ui';
import { fyOptions } from './Dashboard';

const GROUPS = [['day', 'Daily'], ['month', 'Monthly'], ['year', 'Yearly'], ['category', 'By category'], ['donor', 'By donor']] as const;
export default function Reports() {
  const toast = useToast();
  const [g, setG] = useState<string>('month'); const [fy, setFy] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [rows, setRows] = useState<any[] | null>(null);
  const params = fy ? { fy } : { from, to };
  useEffect(() => { setRows(null); api.get('/reports/series', { params: { group: g, ...params } }).then((r) => setRows(r.data)).catch((e) => toast.err(errMsg(e))); }, [g, fy, from, to]); // eslint-disable-line
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as any).toString();
  const dl = (u: string, n: string) => downloadFile(u, n).catch((e) => toast.err(errMsg(e)));
  const total = (rows || []).reduce((a, r) => a + r.total, 0), count = (rows || []).reduce((a, r) => a + r.count, 0);
  return (<div>
    <PageTitle right={<div className="flex flex-wrap gap-2">
      <button className="btn-ghost" onClick={() => dl(`/reports/export/receipts?${qs.replace('from=', 'dateFrom=').replace('to=', 'dateTo=')}`, 'receipts.xlsx')}>Export receipts</button>
      <button className="btn-ghost" onClick={() => dl('/reports/export/donors', 'donors.xlsx')}>Export donors</button>
      <button className="btn" onClick={() => dl(`/reports/export/summary?${qs}`, 'donation-summary.xlsx')}>Download summary</button></div>}>Financial Reports</PageTitle>
    <div className="card mb-4 flex flex-wrap gap-2">
      <div className="flex gap-1">{GROUPS.map(([k, l]) => <button key={k} className={g === k ? 'btn btn-sm' : 'btn-ghost btn-sm'} onClick={() => setG(k)}>{l}</button>)}</div>
      <select className="input w-auto" value={fy} onChange={(e) => { setFy(e.target.value); setFrom(''); setTo(''); }}><option value="">Custom / all time</option>{fyOptions().map((y) => <option key={y} value={y}>FY {y}-{String(y + 1).slice(2)}</option>)}</select>
      <input className="input w-auto" type="date" disabled={!!fy} value={from} onChange={(e) => setFrom(e.target.value)} /><input className="input w-auto" type="date" disabled={!!fy} value={to} onChange={(e) => setTo(e.target.value)} /></div>
    <div className="card overflow-x-auto p-0">{!rows ? <Spinner /> : <table className="min-w-full"><thead className="bg-stone-50"><tr><th className="th">{g === 'donor' ? 'Donor' : g === 'category' ? 'Category' : 'Period'}</th><th className="th">Receipts</th><th className="th">Total</th></tr></thead>
      <tbody className="divide-y">{rows.map((r) => <tr key={r.key}><td className="td">{r.label}{r.mobile ? <span className="text-xs text-stone-500"> · {r.mobile}</span> : null}</td><td className="td">{r.count}</td><td className="td">{inr(r.total)}</td></tr>)}
        {!rows.length && <tr><td colSpan={3} className="td py-6 text-center text-stone-500">No data for this range</td></tr>}</tbody>
      <tfoot className="bg-stone-50 font-semibold"><tr><td className="td">Total (active receipts)</td><td className="td">{count}</td><td className="td">{inr(total)}</td></tr></tfoot></table>}</div>
  </div>);
}
