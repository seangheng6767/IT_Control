import { Link } from 'react-router-dom';
import { Building2, Monitor, Wifi, WifiOff, Network, Wrench, Bell } from 'lucide-react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { api } from '../api';
import { useAuth } from '../auth';
import { catLabel, fmtDateTime } from '../lib';
import { Empty, ErrorBox, PageHeader, Spinner, useLoad } from '../components/ui';

const COLORS = ['#3b82f6', '#22d3ee', '#a855f7', '#f59e0b', '#22c55e', '#ec4899', '#94a3b8', '#ef4444', '#14b8a6'];
const Stat = ({ icon: Icon, label, value, color, to, sub }) => <Link to={to || '#'} className="card p-4 hover:border-accent/60 transition block"><Icon size={20} style={{ color }} /><div className="text-3xl font-bold mt-2" style={{ color }}>{value}</div><div className="text-xs text-slate-400 mt-1">{label}</div>{sub && <div className="text-[11px] text-slate-500">{sub}</div>}</Link>;
export default function Dashboard() {
  const { settings } = useAuth(); const { loading, data: d, error, reload } = useLoad(() => api.get('/dashboard'), []);
  if (loading && !d) return <Spinner />; if (error) return <ErrorBox error={error} retry={reload} />;
  const cfg = settings.dashboard || { cards: {}, sections: {} }; const show = (k) => cfg.cards?.[k] !== false; const sec = (k) => cfg.sections?.[k] !== false;
  const netColor = { healthy: '#22c55e', degraded: '#f59e0b', critical: '#ef4444', unknown: '#94a3b8' }[d.network.status];
  // timeline: group by hour
  const tl = {}; d.timeline.forEach((r) => { const k = new Date(r.h).getHours() + ':00'; (tl[k] ||= { hour: k, critical: 0, warning: 0, info: 0 })[r.severity] = r.c; });
  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Live overview from the database"><button className="btn" onClick={reload}>Refresh</button></PageHeader>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-4">
        {show('departments') && <Stat icon={Building2} label="Departments" value={d.departments} color="#3b82f6" to="/departments" />}
        {show('devices') && <Stat icon={Monitor} label="Registered devices" value={d.devices.total} color="#22d3ee" to="/devices" sub={`${d.devices.unknown} unknown`} />}
        {show('online') && <Stat icon={Wifi} label="Online" value={d.devices.online} color="#22c55e" to="/devices" />}
        {show('offline') && <Stat icon={WifiOff} label="Offline" value={d.devices.offline} color="#ef4444" to="/devices" />}
        {show('network') && <Stat icon={Network} label="Network status" value={d.network.status.toUpperCase()} color={netColor} to="/network" sub={`${d.network.online}/${d.network.total} network devices up`} />}
        {show('maintenance') && <Stat icon={Wrench} label="Active maintenance" value={d.activeMaintenance} color="#f59e0b" to="/maintenance" />}
        {show('notifications') && <Stat icon={Bell} label="Unresolved alerts" value={d.unresolvedNotifications} color="#a855f7" to="/notifications" />}
      </div>
      {sec('charts') && <div className="grid lg:grid-cols-3 gap-3 mb-4">
        <div className="card p-4"><h3 className="text-sm font-semibold mb-2">Device types</h3>{d.byCategory.length ? <ResponsiveContainer width="100%" height={220}><PieChart><Pie data={d.byCategory.map((c) => ({ name: catLabel(c.category), value: c.c }))} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={2}>{d.byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="none" />)}</Pie><Tooltip contentStyle={{ background: '#0b1a33', border: '1px solid #1e3f78' }} /><Legend /></PieChart></ResponsiveContainer> : <Empty text="No devices yet" />}</div>
        <div className="card p-4 lg:col-span-2"><h3 className="text-sm font-semibold mb-2">Alert timeline (24h)</h3>{Object.keys(tl).length ? <ResponsiveContainer width="100%" height={220}><BarChart data={Object.values(tl)}><XAxis dataKey="hour" stroke="#64748b" fontSize={11} /><YAxis stroke="#64748b" fontSize={11} allowDecimals={false} /><Tooltip contentStyle={{ background: '#0b1a33', border: '1px solid #1e3f78' }} /><Bar dataKey="critical" stackId="a" fill="#ef4444" /><Bar dataKey="warning" stackId="a" fill="#f59e0b" /><Bar dataKey="info" stackId="a" fill="#3b82f6" /></BarChart></ResponsiveContainer> : <Empty text="No alerts in the last 24 hours" />}</div>
      </div>}
      <div className="grid lg:grid-cols-2 gap-3 mb-4">
        {sec('networkActivity') && <Feed title="Recent network activities" rows={d.networkActivity} />}
        {sec('deviceActivity') && <Feed title="Recent device activities" rows={d.deviceActivity} />}
      </div>
      {sec('departmentStatus') && <div className="card p-4"><h3 className="text-sm font-semibold mb-3">Department status</h3>
        {d.departmentStatus.length ? <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">{d.departmentStatus.map((x) => <Link key={x.id} to={`/department-floorplan?dept=${x.id}`} className="border border-navy-500/50 rounded-lg p-3 hover:border-accent/60 transition"><div className="flex justify-between text-sm"><span className="font-medium">{x.name}</span><span className={x.offline ? 'text-red-400' : 'text-emerald-400'}>{x.offline ? `${x.offline} offline` : 'OK'}</span></div><div className="h-1.5 bg-navy-900 rounded mt-2 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: x.devices ? `${(x.online / x.devices) * 100}%` : 0 }} /></div><div className="text-[11px] text-slate-500 mt-1">{x.online}/{x.devices} online</div></Link>)}</div> : <Empty />}</div>}
    </div>);
}
const Feed = ({ title, rows }) => <div className="card p-4"><h3 className="text-sm font-semibold mb-2">{title}</h3>{rows.length ? <ul className="divide-y divide-navy-500/30">{rows.map((r) => <li key={r.id} className="py-2 flex justify-between gap-3 text-sm"><span>{r.message}</span><span className="text-xs text-slate-500 whitespace-nowrap">{fmtDateTime(r.created_at)}</span></li>)}</ul> : <Empty text="No activity recorded yet. Real events appear when devices change state." />}</div>;
