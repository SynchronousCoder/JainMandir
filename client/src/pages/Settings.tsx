import { FormEvent, useEffect, useState } from 'react';
import { api, CATEGORIES, downloadFile, errMsg } from '../api';
import { useToast } from '../toast';
import { Field, PageTitle, Spinner } from '../components/ui';

const readImage = (file: File) => new Promise<string>((res, rej) => { if (file.size > 1.5e6) return rej(new Error('Image must be under 1.5 MB')); const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });

export default function SettingsPage() {
  const toast = useToast(); const [s, setS] = useState<any>(null); const [backups, setBackups] = useState<any[]>([]); const [persistent, setPersistent] = useState(true);
  const load = () => { api.get('/settings').then((r) => setS(r.data)); api.get('/backups').then((r) => { setBackups(r.data.items); setPersistent(r.data.persistent); }); };
  useEffect(load, []);
  if (!s) return <Spinner />;
  const set = (k: string, v: any) => setS({ ...s, [k]: v });
  const img = (k: string) => async (e: any) => { const f = e.target.files?.[0]; if (f) try { set(k, await readImage(f)); } catch (x) { toast.err(errMsg(x)); } };
  const save = async (e: FormEvent) => { e.preventDefault(); try {
    const { _id, createdAt, updatedAt, __v, nextReceiptNumber, ...body } = s; await api.put('/settings', body); toast.ok('Settings saved'); load(); } catch (x) { toast.err(errMsg(x)); } };
  const mk = async () => { try { const r = await api.post('/backups'); toast.ok(`Backup created: ${r.data.name}`); load(); } catch (x) { toast.err(errMsg(x)); } };
  return (<div className="max-w-3xl"><PageTitle>Admin Settings</PageTitle>
    <form onSubmit={save} className="space-y-4">
      <div className="card grid gap-3 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Organization (printed on every receipt)</h2>
        <Field label="Organization name" className="md:col-span-2"><input className="input" value={s.organizationName} onChange={(e) => set('organizationName', e.target.value)} required /></Field>
        <Field label="Header text" className="md:col-span-2"><input className="input" value={s.headerText} onChange={(e) => set('headerText', e.target.value)} /></Field>
        <Field label="Registration number"><input className="input" value={s.registrationNumber} onChange={(e) => set('registrationNumber', e.target.value)} /></Field>
        <Field label="Address"><input className="input" value={s.address} onChange={(e) => set('address', e.target.value)} /></Field>
        <Field label="Logo (PNG/JPEG; blank = built-in Swastik & Jain hand symbol)">{s.logo && <img src={s.logo} className="mb-1 h-14" alt="logo" />}<input type="file" accept="image/png,image/jpeg" onChange={img('logo')} />{s.logo && <button type="button" className="ml-2 text-xs underline" onClick={() => set('logo', '')}>Remove</button>}</Field>
        <Field label="Authorized signature image (PNG/JPEG, optional)">{s.signature && <img src={s.signature} className="mb-1 h-12" alt="signature" />}<input type="file" accept="image/png,image/jpeg" onChange={img('signature')} />{s.signature && <button type="button" className="ml-2 text-xs underline" onClick={() => set('signature', '')}>Remove</button>}</Field></div>
      <div className="card grid gap-3 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Receipts</h2>
        <Field label="Starting receipt number (used only before the first receipt)"><input className="input" type="number" min={1} value={s.startingReceiptNumber} onChange={(e) => set('startingReceiptNumber', Number(e.target.value))} /></Field>
        <Field label={`Last issued number (next will be ${s.nextReceiptNumber}) — can only be increased`}><input className="input" type="number" min={0} value={s.currentReceiptNumber} onChange={(e) => set('currentReceiptNumber', Number(e.target.value))} /></Field>
        <Field label="Default donation category"><select className="input" value={s.defaultCategory} onChange={(e) => set('defaultCategory', e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Default receipt date"><select className="input" value={s.defaultReceiptDate} onChange={(e) => set('defaultReceiptDate', e.target.value)}><option value="TODAY">Today</option><option value="BLANK">Leave blank</option></select></Field></div>
      <button className="btn">Save settings</button></form>
    <div className="card mt-6"><div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Database backups</h2><div className="flex gap-2"><button className="btn-ghost" onClick={() => downloadFile('/backups/download', 'backup.json.gz').catch((x) => toast.err(errMsg(x)))}>Download backup now</button>{persistent && <button className="btn" onClick={mk}>Save backup on server</button>}</div></div>
      <p className="mb-2 text-xs text-stone-500">Backups contain every collection (including password hashes). Store them securely. Restore with <code>npm run restore -- &lt;file&gt;</code> on the server.</p>
      {!persistent && <p className="mb-2 text-xs text-amber-700">This host has no persistent disk: download backups to your computer and also enable Atlas Cloud Backup.</p>}
      <ul className="divide-y text-sm">{backups.map((b) => <li key={b.name} className="flex items-center justify-between py-2"><span>{b.name} <span className="text-stone-500">({(b.size / 1024).toFixed(0)} KB)</span></span><button className="btn-ghost btn-sm" onClick={() => downloadFile(`/backups/${b.name}`, b.name)}>Download</button></li>)}{!backups.length && <li className="py-2 text-stone-500">No backups yet</li>}</ul></div>
  </div>);
}
