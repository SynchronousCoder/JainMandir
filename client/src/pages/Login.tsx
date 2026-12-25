import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { errMsg } from '../api';

export default function Login() {
  const { user, login } = useAuth(); const nav = useNavigate();
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await login(u, p); nav('/'); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } };
  return (<div className="flex min-h-screen items-center justify-center bg-stone-100 p-4">
    <form onSubmit={submit} className="w-full max-w-sm rounded-lg border-2 border-brand bg-paper p-6 shadow">
      <p className="text-center text-xs italic text-brand">Om Shri Parshwanathaya Namah Om</p>
      <h1 className="mb-1 mt-1 text-center text-xl font-bold text-brand">Shri 1008 Parshwanath Digambar Jain Samiti</h1>
      <p className="mb-5 text-center text-sm text-stone-600">Receipt Management — Sign in</p>
      {err && <div className="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{err}</div>}
      <label className="label">Username</label><input className="input mb-3" value={u} onChange={(e) => setU(e.target.value)} autoFocus autoComplete="username" required />
      <label className="label">Password</label><input className="input mb-4" type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" required />
      <button className="btn w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form></div>);
}
