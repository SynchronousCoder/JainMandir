import { ReactNode, useEffect, useState } from 'react';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (<div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/50 p-4" onMouseDown={onClose}>
    <div role="dialog" aria-modal className={`mt-10 w-full ${wide ? 'max-w-3xl' : 'max-w-md'} rounded-lg bg-white p-5 shadow-xl`} onMouseDown={(e) => e.stopPropagation()}>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button onClick={onClose} className="text-2xl leading-none text-stone-400" aria-label="Close">×</button></div>{children}
    </div></div>);
}
export const Field = ({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) => (<div className={className}><label className="label">{label}</label>{children}</div>);
export const StatusBadge = ({ s }: { s: string }) => (<span className={`rounded px-2 py-0.5 text-xs font-semibold ${s === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>{s}</span>);
export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  return (<div className="mt-3 flex items-center justify-between text-sm text-stone-600"><span>{total} record{total === 1 ? '' : 's'}</span>
    <div className="flex items-center gap-2"><button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button><span>Page {page} / {Math.max(pages, 1)}</span>
      <button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></div></div>);
}
export const PageTitle = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (<div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h1 className="text-xl font-semibold text-stone-900">{children}</h1>{right}</div>);
export const Spinner = () => <div className="p-6 text-center text-sm text-stone-500">Loading…</div>;

export function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}
