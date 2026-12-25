import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from './auth';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import GenerateReceipt from './pages/GenerateReceipt';
import ReceiptHistory from './pages/ReceiptHistory';
import Donors from './pages/Donors';
import Reports from './pages/Reports';
import Users from './pages/Users';
import SettingsPage from './pages/Settings';

function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  if (!user) return <Navigate to="/login" replace />;
  const admin = user.role === 'ADMIN';
  const items = [
    ...(admin ? [{ to: '/', label: 'Dashboard' }] : []),
    { to: '/receipts/new', label: 'Generate Receipt' }, { to: '/receipts', label: 'Receipt History' }, { to: '/donors', label: 'Donors' },
    ...(admin ? [{ to: '/reports', label: 'Financial Reports' }, { to: '/users', label: 'User Management' }, { to: '/settings', label: 'Admin Settings' }] : []),
  ];
  return (
    <div className="min-h-screen md:flex">
      <header className="flex items-center justify-between bg-brand px-4 py-3 text-white md:hidden">
        <span className="font-semibold">Jain Samiti Receipts</span><button onClick={() => setOpen(!open)} aria-label="Menu" className="text-2xl">☰</button>
      </header>
      <aside className={`${open ? 'block' : 'hidden'} w-full shrink-0 bg-stone-900 text-stone-200 md:block md:w-60`}>
        <div className="hidden bg-brand px-4 py-4 md:block"><div className="text-xs uppercase tracking-wide opacity-80">Shri 1008 Parshwanath</div><div className="font-semibold">Digambar Jain Samiti</div></div>
        <nav className="flex flex-col p-2">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.to === '/' || i.to === '/receipts'} onClick={() => setOpen(false)}
            className={({ isActive }) => `rounded px-3 py-2 text-sm ${isActive ? 'bg-brand text-white' : 'hover:bg-stone-800'}`}>{i.label}</NavLink>)}
        </nav>
        <div className="border-t border-stone-700 p-4 text-sm"><div>{user.name}</div><div className="text-xs text-stone-400">{user.role === 'ADMIN' ? 'Admin' : 'Receipt Operator'}</div>
          <button onClick={logout} className="mt-2 text-xs text-red-300 underline">Sign out</button></div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6"><Outlet /></main>
    </div>);
}
const AdminOnly = ({ children }: { children: React.ReactElement }) => (useAuth().user?.role === 'ADMIN' ? children : <Navigate to="/receipts/new" replace />);
const Home = () => (useAuth().user?.role === 'ADMIN' ? <Dashboard /> : <Navigate to="/receipts/new" replace />);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="receipts/new" element={<GenerateReceipt />} />
        <Route path="receipts" element={<ReceiptHistory />} />
        <Route path="donors" element={<Donors />} />
        <Route path="reports" element={<AdminOnly><Reports /></AdminOnly>} />
        <Route path="users" element={<AdminOnly><Users /></AdminOnly>} />
        <Route path="settings" element={<AdminOnly><SettingsPage /></AdminOnly>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>);
}
