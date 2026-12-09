import { lazy, Suspense, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { LayoutDashboard, Map, Building2, Layers, Monitor, Wrench, Network, Cog, Bell, ScrollText, Server, Users, KeyRound, ShieldCheck, LogOut, Menu, X, Cpu } from 'lucide-react';
import { useAuth } from './auth';
import { can, canAdmin, ROLE_LABEL } from './lib';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Departments from './pages/Departments';
import Devices from './pages/Devices';
import Maintenance from './pages/Maintenance';
import NetworkPage from './pages/Network';
import Operations from './pages/Operations';
import Notifications from './pages/Notifications';
import Logs from './pages/Logs';
import ComputerServices from './pages/ComputerServices';
import UserManagement from './pages/UserManagement';
import LoginControl from './pages/LoginControl';
import Admin from './pages/Admin';
const FloorPlan = lazy(() => import('./pages/FloorPlan'));
const DepartmentFloorplan = lazy(() => import('./pages/DepartmentFloorplan'));

const NAV = [
  ['/', 'Dashboard', LayoutDashboard, 'user'], ['/floor-plan', 'Floor Plan', Map, 'user'], ['/departments', 'Departments', Building2, 'user'],
  ['/department-floorplan', 'Department Floorplan', Layers, 'user'], ['/devices', 'Devices', Monitor, 'user'], ['/maintenance', 'Maintenance', Wrench, 'user'],
  ['/network', 'Network', Network, 'user'], ['/operations', 'Operations', Cog, 'it_staff'], ['/notifications', 'Notifications', Bell, 'it_staff'],
  ['/logs', 'Logs', ScrollText, 'it_staff'], ['/computer-services', 'Computer Services', Server, 'it_staff'], ['/users', 'User Management', Users, 'admin'],
  ['/login-control', 'Login Control', KeyRound, 'admin'], ['/admin', 'Admin Dashboard', ShieldCheck, 'admin'],
];
function Guard({ min, children }) { const { user } = useAuth(); return (min === 'admin' ? canAdmin(user) : can(user, min)) ? children : <div className="card p-8 text-center text-slate-400">You do not have permission to view this page.</div>; }

export default function App() {
  const { user, loading, logout, sys } = useAuth(); const [open, setOpen] = useState(false); const loc = useLocation();
  if (loading) return <Spinner label="Starting…" />;
  if (!user) return <Login />;
  const items = NAV.filter(([, , , min]) => (min === 'admin' ? canAdmin(user) : can(user, min)));
  const SideNav = (
    <nav className="flex-1 overflow-y-auto py-2 space-y-0.5">
      {items.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-2.5 mx-2 px-3 py-2 rounded-lg text-sm transition ${isActive ? 'bg-accent-blue/20 text-accent border border-accent-blue/40' : 'text-slate-300 hover:bg-navy-600/60 border border-transparent'}`}><Icon size={16} />{label}</NavLink>))}
    </nav>);
  return (
    <div className="h-full flex">
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-navy-950/90 border-r border-navy-500/50">
        <Brand sys={sys} />{SideNav}<UserBox user={user} logout={logout} />
      </aside>
      {open && <div className="lg:hidden fixed inset-0 z-40 bg-black/60" onClick={() => setOpen(false)}><aside className="w-64 h-full flex flex-col bg-navy-950 border-r border-navy-500/50" onClick={(e) => e.stopPropagation()}><Brand sys={sys} />{SideNav}<UserBox user={user} logout={logout} /></aside></div>}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden flex items-center gap-3 px-4 h-12 border-b border-navy-500/50 bg-navy-950/80"><button onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X size={20} /> : <Menu size={20} />}</button><span className="font-semibold text-sm">{sys.name || 'IT Control System'}</span></header>
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Suspense fallback={<Spinner label="Loading 3D engine…" />}>
            <Routes key={loc.pathname.split('/')[1]}>
              <Route path="/" element={<Dashboard />} /><Route path="/floor-plan" element={<FloorPlan />} /><Route path="/departments" element={<Departments />} />
              <Route path="/department-floorplan" element={<DepartmentFloorplan />} /><Route path="/devices" element={<Devices />} /><Route path="/maintenance" element={<Maintenance />} />
              <Route path="/network" element={<NetworkPage />} />
              <Route path="/operations" element={<Guard min="it_staff"><Operations /></Guard>} /><Route path="/notifications" element={<Guard min="it_staff"><Notifications /></Guard>} />
              <Route path="/logs" element={<Guard min="it_staff"><Logs /></Guard>} /><Route path="/computer-services" element={<Guard min="it_staff"><ComputerServices /></Guard>} />
              <Route path="/users" element={<Guard min="admin"><UserManagement /></Guard>} /><Route path="/login-control" element={<Guard min="admin"><LoginControl /></Guard>} />
              <Route path="/admin" element={<Guard min="admin"><Admin /></Guard>} /><Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </div>);
}
const Brand = ({ sys }) => <div className="px-4 py-4 border-b border-navy-500/40 flex items-center gap-2.5">{sys.logo ? <img src={sys.logo} alt="" className="w-8 h-8 rounded object-contain" /> : <div className="w-8 h-8 rounded-lg bg-accent-blue/25 border border-accent-blue/50 grid place-items-center text-accent"><Cpu size={17} /></div>}<div className="min-w-0"><div className="text-sm font-semibold text-white truncate">{sys.name || 'IT Control System'}</div><div className="text-[11px] text-slate-400 truncate">{sys.subtitle || 'Workspace'}</div></div></div>;
const UserBox = ({ user, logout }) => <div className="p-3 border-t border-navy-500/40 flex items-center gap-2"><div className="w-8 h-8 rounded-full bg-accent-blue/30 grid place-items-center text-xs font-semibold">{user.full_name?.[0]?.toUpperCase()}</div><div className="min-w-0 flex-1"><div className="text-xs font-medium truncate">{user.full_name}</div><div className="text-[11px] text-slate-400">{ROLE_LABEL[user.role]}</div></div><button className="btn btn-ghost !p-1.5" onClick={() => logout()} title="Sign out"><LogOut size={16} /></button></div>;
