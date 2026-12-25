import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errMsg, fmtDate, inr, Receipt } from '../api';
import { useToast } from '../toast';
import { PageTitle, Spinner, StatusBadge } from '../components/ui';

const COLORS = ['#b3141c', '#1d4e89', '#d98e04', '#2f7d4f', '#6b5b95'];
export const fyOptions = () => { const y = new Date().getFullYear() + (new Date().getMonth() >= 3 ? 0 : -1); return Array.from({ length: 6 }, (_, i) => y - i); };

export default function Dashboard() {
  const toast = useToast();
  const [fy, setFy] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [d, setD] = useState<any>(null);
  useEffect(() => { setD(null); api.get('/dashboard', { params: fy ? { fy } : { from, to } }).then((r) => setD(r.data)).catch((e) => toast.err(errMsg(e))); }, [fy, from, to]); // eslint-disable-line
  const cards = d && [['Total receipts', d.cards.totalReceipts], ['Total donations', inr(d.cards.totalDonations)], ["Today's collection", inr(d.cards.today)], ["This month", inr(d.cards.month)], ['This year', inr(d.cards.year)], ['Unique donors', d.cards.uniqueDonors]];
  const tip = (v: any, n: any) => [n === 'Amount' ? inr(v) : v, n];
  return (<div>
    <PageTitle right={<div className="flex flex-wrap gap-2">
      <select className="input w-auto" value={fy} onChange={(e) => { setFy(e.target.value); setFrom(''); setTo(''); }}><option value="">Custom / all time</option>{fyOptions().map((y) => <option key={y} value={y}>FY {y}-{String(y + 1).slice(2)}</option>)}</select>
      <input className="input w-auto" type="date" disabled={!!fy} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" /><input className="input w-auto" type="date" disabled={!!fy} value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" /></div>}>Dashboard</PageTitle>
    {!d ? <Spinner /> : <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-6">{cards!.map(([l, v]: any[]) => <div key={l as string} className="card"><div className="text-xs text-stone-500">{l}</div><div className="mt-1 text-xl font-semibold text-brand">{v}</div></div>)}</div>
      <p className="mb-2 text-xs text-stone-500">Cancelled receipts are excluded from all collection figures. Charts follow the selected range.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card"><h3 className="mb-2 font-medium">Monthly collection</h3><ResponsiveContainer width="100%" height={250}><BarChart data={d.monthly}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={tip} /><Bar dataKey="total" name="Amount" fill="#b3141c" /></BarChart></ResponsiveContainer></div>
        <div className="card"><h3 className="mb-2 font-medium">Yearly collection</h3><ResponsiveContainer width="100%" height={250}><BarChart data={d.yearly}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" fontSize={11} /><YAxis fontSize={11} /><Tooltip formatter={tip} /><Bar dataKey="total" name="Amount" fill="#1d4e89" /></BarChart></ResponsiveContainer></div>
        <div className="card"><h3 className="mb-2 font-medium">Category-wise distribution</h3><ResponsiveContainer width="100%" height={250}><PieChart><Pie data={d.category} dataKey="total" nameKey="label" outerRadius={90} label={(e: any) => e.label}>{d.category.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % 5]} />)}</Pie><Tooltip formatter={(v: any) => inr(v)} /><Legend /></PieChart></ResponsiveContainer></div>
        <div className="card"><h3 className="mb-2 font-medium">Receipts generated per month</h3><ResponsiveContainer width="100%" height={250}><LineChart data={d.monthly}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Line dataKey="count" name="Receipts" stroke="#2f7d4f" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
        <div className="card lg:col-span-2"><h3 className="mb-2 font-medium">Top donors</h3><ResponsiveContainer width="100%" height={Math.max(180, d.topDonors.length * 32)}><BarChart data={d.topDonors} layout="vertical" margin={{ left: 60 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" fontSize={11} /><YAxis type="category" dataKey="label" fontSize={11} width={110} /><Tooltip formatter={tip} /><Bar dataKey="total" name="Amount" fill="#d98e04" /></BarChart></ResponsiveContainer></div>
      </div>
      <div className="card mt-4 overflow-x-auto p-0"><div className="flex items-center justify-between p-4"><h3 className="font-medium">Recent receipts</h3><Link className="text-sm text-brand underline" to="/receipts">View all</Link></div>
        <table className="min-w-full"><thead className="bg-stone-50"><tr>{['No.', 'Date', 'Donor', 'Category', 'Amount', 'Status'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y">{d.recent.map((r: Receipt) => <tr key={r._id}><td className="td font-semibold">{r.receiptNumber}</td><td className="td">{fmtDate(r.receiptDate)}</td><td className="td">{r.donor.name}</td><td className="td">{r.donationCategory}</td><td className="td">{inr(r.amount)}</td><td className="td"><StatusBadge s={r.status} /></td></tr>)}</tbody></table></div></>}
  </div>);
}
