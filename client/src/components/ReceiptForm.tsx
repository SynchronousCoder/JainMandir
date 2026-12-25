import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, CATEGORIES, Donor, errMsg, fetchBlob, isoDate, Receipt } from '../api';
import { amountToWords } from '../words';
import { useToast } from '../toast';
import { Field, Modal, useDebounced } from './ui';

interface Form { receiptDate: string; name: string; father: string; address: string; mobile: string; email: string; category: string; description: string; amount: string; words: string; receivedBy: string }
const today = () => new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD

export default function ReceiptForm({ initial, onSaved, onCancel }: { initial?: Receipt; onSaved: (r: Receipt) => void; onCancel?: () => void }) {
  const toast = useToast();
  const editing = !!initial;
  const blank = (defaults?: { category?: string; date?: string }): Form => ({
    receiptDate: defaults?.date ?? today(), name: '', father: '', address: '', mobile: '', email: '', category: defaults?.category ?? CATEGORIES[1], description: '', amount: '', words: '', receivedBy: '' });
  const [f, setF] = useState<Form>(() => initial ? {
    receiptDate: isoDate(initial.receiptDate), name: initial.donor.name, father: initial.donor.fatherOrHusbandName || '', address: initial.donor.address || '', mobile: initial.donor.mobileNumber || '', email: initial.donor.email || '',
    category: initial.donationCategory, description: initial.donationDescription || '', amount: String(initial.amount), words: initial.amountInWords, receivedBy: initial.receivedBy || '' } : blank());
  const [wordsEdited, setWordsEdited] = useState(editing);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [mailOn, setMailOn] = useState(false); const [sendMail, setSendMail] = useState(false);
  useEffect(() => { api.get('/receipts/email/status').then((r) => setMailOn(r.data.enabled)).catch(() => {}); }, []);
  const [preview, setPreview] = useState<string | null>(null);
  const [sugg, setSugg] = useState<Donor[]>([]); const [showSugg, setShowSugg] = useState(false);
  const idemKey = useRef(crypto.randomUUID());
  const set = (k: keyof Form, v: string) => setF((p) => ({ ...p, [k]: v }));

  // organisation defaults + remember who is receiving
  useEffect(() => { if (editing) return;
    api.get('/settings').then(({ data }) => setF((p) => ({ ...p, category: data.defaultCategory || p.category, receiptDate: data.defaultReceiptDate === 'BLANK' ? '' : p.receiptDate, receivedBy: localStorage.getItem('receivedBy') || p.receivedBy }))).catch(() => {});
  }, [editing]);

  useEffect(() => { if (!wordsEdited) setF((p) => ({ ...p, words: amountToWords(Number(p.amount)) })); }, [f.amount, wordsEdited]);

  const q = useDebounced(f.name.length >= 2 ? f.name : f.mobile.length >= 3 ? f.mobile : '', 250);
  useEffect(() => { if (!q || !showSugg) { setSugg([]); return; } api.get('/donors/suggest', { params: { q } }).then((r) => setSugg(r.data)).catch(() => {}); }, [q, showSugg]);
  const pick = (d: Donor) => { setF((p) => ({ ...p, name: d.name, father: d.fatherOrHusbandName || '', address: d.address || '', mobile: d.mobileNumber || '', email: d.email || '' })); setShowSugg(false); setSugg([]); };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Donor name is required';
    if (!/^\d+$/.test(f.amount) || Number(f.amount) < 1) e.amount = 'Enter a whole amount greater than zero';
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = 'Invalid email address';
    if (f.mobile && !/^[0-9+\- ]{7,15}$/.test(f.mobile)) e.mobile = 'Invalid mobile number';
    if (!f.receiptDate) e.receiptDate = 'Date is required';
    setErrs(e); return !Object.keys(e).length;
  };
  const payload = () => ({ receiptDate: f.receiptDate, donor: { name: f.name, fatherOrHusbandName: f.father, address: f.address, mobileNumber: f.mobile, email: f.email }, donationCategory: f.category,
    donationDescription: f.description, amount: Number(f.amount), amountInWords: f.words || amountToWords(Number(f.amount)), receivedBy: f.receivedBy });

  const doPreview = async () => { if (!validate()) return; try { setPreview(URL.createObjectURL(await fetchBlob('/receipts/preview/pdf', { method: 'post', data: payload() }))); } catch (x) { toast.err(errMsg(x)); } };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busy || !validate()) return; setBusy(true);
    try {
      const { data } = editing ? await api.put(`/receipts/${initial!._id}`, payload()) : await api.post('/receipts', payload(), { headers: { 'Idempotency-Key': idemKey.current } });
      const rec: Receipt = editing ? data : data.receipt;
      if (!editing) { localStorage.setItem('receivedBy', f.receivedBy); idemKey.current = crypto.randomUUID(); }
      toast.ok(editing ? `Receipt #${rec.receiptNumber} updated` : data.replayed ? `Receipt #${rec.receiptNumber} was already saved` : `Receipt #${rec.receiptNumber} saved`);
      if (!editing && sendMail && f.email) { try { await api.post(`/receipts/${rec._id}/email`, {}); toast.ok(`Receipt emailed to ${f.email}`); } catch (x) { toast.err(`Saved, but email failed: ${errMsg(x)}`); } }
      onSaved(rec);
      if (!editing) { setF(blank({ category: f.category })); setWordsEdited(false); }
    } catch (x) { toast.err(errMsg(x)); } finally { setBusy(false); }
  };
  const err = (k: string) => errs[k] && <p className="mt-1 text-xs text-red-600">{errs[k]}</p>;

  return (
    <form onSubmit={submit} className="card grid gap-4 md:grid-cols-2" noValidate>
      {editing && <p className="md:col-span-2 text-sm text-stone-600">Receipt No. <b>{initial!.receiptNumber}</b> (cannot be changed). Previous values are kept in the audit log.</p>}
      <div className="relative md:col-span-2">
        <Field label="Donor name (Shri / Smt.) *"><input className="input" value={f.name} autoComplete="off" onChange={(e) => { set('name', e.target.value); setShowSugg(true); }} onBlur={() => setTimeout(() => setShowSugg(false), 150)} autoFocus />{err('name')}</Field>
        {showSugg && sugg.length > 0 && <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded border bg-white shadow-lg">
          {sugg.map((d) => <li key={d._id}><button type="button" onMouseDown={() => pick(d)} className="block w-full px-3 py-2 text-left text-sm hover:bg-stone-100"><b>{d.name}</b> <span className="text-stone-500">{d.mobileNumber} · {d.address}</span></button></li>)}</ul>}
      </div>
      <Field label="Mobile number (find existing donor)"><input className="input" inputMode="tel" value={f.mobile} onChange={(e) => { set('mobile', e.target.value); setShowSugg(true); }} />{err('mobile')}</Field>
      <Field label="Email address (optional)"><input className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />{err('email')}
        {!editing && mailOn && f.email && <label className="mt-1 flex items-center gap-2 text-xs"><input type="checkbox" checked={sendMail} onChange={(e) => setSendMail(e.target.checked)} /> Email the receipt after saving</label>}</Field>
      <Field label="Father / Husband name"><input className="input" value={f.father} onChange={(e) => set('father', e.target.value)} /></Field>
      <Field label="Address" className="md:col-span-2"><input className="input" value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
      <Field label="Receipt date *"><input className="input" type="date" value={f.receiptDate} onChange={(e) => set('receiptDate', e.target.value)} />{err('receiptDate')}</Field>
      <Field label="Donation category *"><select className="input" value={f.category} onChange={(e) => set('category', e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Donation description (purpose, month, etc.)" className="md:col-span-2"><input className="input" value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
      <Field label="Amount (₹) *"><input className="input" inputMode="numeric" value={f.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d]/g, ''))} />{err('amount')}</Field>
      <Field label="Received by"><input className="input" value={f.receivedBy} onChange={(e) => set('receivedBy', e.target.value)} /></Field>
      <Field label="Amount in words (auto — editable)" className="md:col-span-2">
        <input className="input" value={f.words} onChange={(e) => { setWordsEdited(true); set('words', e.target.value); }} />
        {wordsEdited && !editing && <button type="button" className="mt-1 text-xs text-brand underline" onClick={() => setWordsEdited(false)}>Reset to automatic</button>}</Field>
      <div className="flex flex-wrap gap-2 md:col-span-2">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Save & generate receipt'}</button>
        <button type="button" className="btn-ghost" onClick={doPreview}>Preview</button>
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Close</button>}
      </div>
      {preview && <Modal title="Receipt preview (not saved yet)" onClose={() => { URL.revokeObjectURL(preview); setPreview(null); }} wide><iframe title="preview" src={preview} className="h-[70vh] w-full rounded border" /></Modal>}
    </form>);
}
