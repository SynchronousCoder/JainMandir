import { FormEvent, useEffect, useState } from 'react';
import { api, errMsg, fmtDate } from '../api';
import { useToast } from '../toast';
import { Field, Modal, PageTitle } from '../components/ui';

interface U { id: string; name: string; username: string; role: 'ADMIN' | 'OPERATOR'; active: boolean; lastLogin?: string }
export default function Users() {
  const toast = useToast(); const [list, setList] = useState<U[]>([]); const [edit, setEdit] = useState<Partial<U> & { password?: string } | null>(null);
  const load = () => api.get('/users').then((r) => setList(r.data)).catch((e) => toast.err(errMsg(e)));
  useEffect(() => { load(); }, []); // eslint-disable-line
  const save = async (e: FormEvent) => { e.preventDefault(); try {
    if (edit!.id) await api.put(`/users/${edit!.id}`, { name: edit!.name, role: edit!.role, ...(edit!.password ? { password: edit!.password } : {}) });
    else await api.post('/users', { name: edit!.name, username: edit!.username, password: edit!.password, role: edit!.role });
    toast.ok('User saved'); setEdit(null); load(); } catch (x) { toast.err(errMsg(x)); } };
  const toggle = async (u: U) => { try { await api.put(`/users/${u.id}`, { active: !u.active }); load(); } catch (x) { toast.err(errMsg(x)); } };
  return (<div><PageTitle right={<button className="btn" onClick={() => setEdit({ role: 'OPERATOR' })}>Add user</button>}>User Management</PageTitle>
    <div className="card overflow-x-auto p-0"><table className="min-w-full"><thead className="bg-stone-50"><tr>{['Name', 'Username', 'Role', 'Status', 'Last login', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody className="divide-y">{list.map((u) => <tr key={u.id}><td className="td">{u.name}</td><td className="td">{u.username}</td><td className="td">{u.role === 'ADMIN' ? 'Admin' : 'Receipt Operator'}</td>
        <td className="td">{u.active ? 'Active' : <span className="text-red-600">Deactivated</span>}</td><td className="td">{u.lastLogin ? fmtDate(u.lastLogin) : '—'}</td>
        <td className="td space-x-1"><button className="btn-ghost btn-sm" onClick={() => setEdit(u)}>Edit</button><button className="btn-ghost btn-sm" onClick={() => toggle(u)}>{u.active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div>
    {edit && <Modal title={edit.id ? 'Edit user' : 'Add user'} onClose={() => setEdit(null)}><form onSubmit={save} className="space-y-3">
      <Field label="Name"><input className="input" required value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
      {!edit.id && <Field label="Username"><input className="input" required minLength={3} value={edit.username || ''} onChange={(e) => setEdit({ ...edit, username: e.target.value })} /></Field>}
      <Field label={edit.id ? 'New password (leave blank to keep)' : 'Password (min 8 characters)'}><input className="input" type="password" minLength={8} required={!edit.id} value={edit.password || ''} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="new-password" /></Field>
      <Field label="Role"><select className="input" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as any })}><option value="OPERATOR">Receipt Operator</option><option value="ADMIN">Admin</option></select></Field>
      <button className="btn w-full">Save</button></form></Modal>}</div>);
}
