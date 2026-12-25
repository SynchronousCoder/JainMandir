import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
type T = { id: number; kind: 'ok' | 'err'; msg: string };
const Ctx = createContext<{ ok: (m: string) => void; err: (m: string) => void }>(null as any);
export const useToast = () => useContext(Ctx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<T[]>([]);
  const push = useCallback((kind: T['kind'], msg: string) => {
    const id = Date.now() + Math.random(); setList((l) => [...l, { id, kind, msg }]); setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 5000);
  }, []);
  return (<Ctx.Provider value={{ ok: (m) => push('ok', m), err: (m) => push('err', m) }}>
    {children}
    <div className="fixed right-4 top-4 z-50 space-y-2" role="status">
      {list.map((t) => <div key={t.id} className={`max-w-sm rounded px-4 py-3 text-sm text-white shadow-lg ${t.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>{t.msg}</div>)}
    </div></Ctx.Provider>);
}
