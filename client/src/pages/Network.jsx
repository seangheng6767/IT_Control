import { useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import CrudPage from '../components/CrudPage';
import { Badge, Empty, ErrorBox, PageHeader, Spinner, useLoad } from '../components/ui';
import { catLabel, fmtDateTime, STATUS_COLOR } from '../lib';

function Topology({ nodes, links }) {
  const [sel, setSel] = useState(null);
  const layout = useMemo(() => {
    const byId = Object.fromEntries(nodes.map((n) => [n.id, { ...n, kids: [] }])); const roots = [];
    nodes.forEach((n) => { if (n.uplink_id && byId[n.uplink_id]) byId[n.uplink_id].kids.push(byId[n.id]); else if (['router', 'switch', 'server', 'access_point'].includes(n.category) || nodes.some((x) => x.uplink_id === n.id)) roots.push(byId[n.id]); });
    const pos = {}; let x = 0; const W = 90, H = 95;
    const place = (n, d) => { if (!n.kids.length) { pos[n.id] = { x: x * W + 50, y: d * H + 40 }; x++; return; } n.kids.forEach((k) => place(k, d + 1)); const xs = n.kids.map((k) => pos[k.id].x); pos[n.id] = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: d * H + 40 }; };
    roots.filter((r) => !r.uplink_id || !byId[r.uplink_id]).forEach((r) => place(r, 0));
    return { pos, width: Math.max(600, x * W + 100), height: Math.max(...Object.values(pos).map((p) => p.y), 100) + 70 };
  }, [nodes]);
  const shown = nodes.filter((n) => layout.pos[n.id]);
  if (!shown.length) return <Empty text="No linked devices yet. Set an 'uplink device' on devices to draw the topology." />;
  return (<div className="overflow-auto"><svg width={layout.width} height={layout.height} className="mx-auto">
    {links.filter((l) => layout.pos[l.from] && layout.pos[l.to]).map((l, i) => <line key={i} x1={layout.pos[l.from].x} y1={layout.pos[l.from].y} x2={layout.pos[l.to].x} y2={layout.pos[l.to].y} stroke="#1e3f78" strokeWidth="2" />)}
    {shown.map((n) => { const p = layout.pos[n.id]; return <g key={n.id} transform={`translate(${p.x},${p.y})`} className="cursor-pointer" onClick={() => setSel(n)}><circle r="18" fill="#0b1a33" stroke={STATUS_COLOR[n.status]} strokeWidth="3" /><text textAnchor="middle" y="4" fontSize="9" fill="#e2e8f0">{n.category.slice(0, 3).toUpperCase()}</text><text textAnchor="middle" y="34" fontSize="9" fill="#94a3b8">{n.name.length > 14 ? n.name.slice(0, 13) + '…' : n.name}</text></g>; })}
  </svg>{sel && <div className="card p-3 mt-3 text-sm flex flex-wrap gap-x-6 gap-y-1"><b>{sel.name}</b><span>{catLabel(sel.category)}</span><span>IP {sel.ip_address || '—'}</span><span>MAC {sel.mac_address || '—'}</span><Badge value={sel.status} /><span>Last seen {fmtDateTime(sel.last_seen)}</span></div>}</div>);
}
export default function NetworkPage() {
  const [tab, setTab] = useState('topology'); const { loading, data, error, reload } = useLoad(() => api.get('/network/overview'), []);
  const tabs = [['topology', 'Topology'], ['equipment', 'Routers, switches, APs, servers'], ['subnets', 'IP / subnets'], ['records', 'DHCP / DNS / MAC / VLAN'], ['activity', 'Activity log']];
  const nodeStats = useMemo(() => { if (!data) return []; const m = {}; data.nodes.forEach((n) => { (m[n.category] ||= { category: catLabel(n.category), online: 0, offline: 0 })[n.status === 'online' ? 'online' : 'offline']++; }); return Object.values(m); }, [data]);
  if (loading && !data) return <Spinner />; if (error) return <ErrorBox error={error} retry={reload} />;
  const net = data.nodes.filter((n) => ['router', 'switch', 'access_point', 'server'].includes(n.category));
  return (
    <div><PageHeader title="Network" subtitle="Topology and connectivity. Status values come from the monitoring agent or manual edits."><button className="btn" onClick={reload}>Refresh</button></PageHeader>
      <div className="flex gap-1 mb-3 flex-wrap">{tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`btn ${tab === k ? 'btn-primary' : ''}`}>{l}</button>)}</div>
      {tab === 'topology' && <div className="card p-4"><Topology nodes={data.nodes} links={data.links} /></div>}
      {tab === 'equipment' && <div className="grid lg:grid-cols-3 gap-3"><div className="card p-4"><h3 className="text-sm font-semibold mb-2">Connectivity by type</h3><ResponsiveContainer width="100%" height={220}><BarChart data={nodeStats}><XAxis dataKey="category" stroke="#64748b" fontSize={11} /><YAxis stroke="#64748b" allowDecimals={false} fontSize={11} /><Tooltip contentStyle={{ background: '#0b1a33', border: '1px solid #1e3f78' }} /><Bar dataKey="online" stackId="a" fill="#22c55e" /><Bar dataKey="offline" stackId="a" fill="#ef4444" /></BarChart></ResponsiveContainer></div>
        <div className="card overflow-x-auto lg:col-span-2"><table className="w-full"><thead><tr>{['Name', 'Type', 'IP', 'MAC', 'Status', 'Last seen'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody className="divide-y divide-navy-500/30">{net.map((n) => <tr key={n.id}><td className="td">{n.name}</td><td className="td">{catLabel(n.category)}</td><td className="td">{n.ip_address}</td><td className="td">{n.mac_address}</td><td className="td"><Badge value={n.status} /></td><td className="td">{fmtDateTime(n.last_seen)}</td></tr>)}</tbody></table>{!net.length && <Empty />}</div></div>}
      {tab === 'subnets' && <div className="card p-4">{data.subnets.length ? <ResponsiveContainer width="100%" height={Math.max(200, data.subnets.length * 40)}><BarChart data={data.subnets} layout="vertical"><XAxis type="number" stroke="#64748b" allowDecimals={false} /><YAxis type="category" dataKey="subnet" stroke="#64748b" width={110} fontSize={11} /><Tooltip contentStyle={{ background: '#0b1a33', border: '1px solid #1e3f78' }} /><Bar dataKey="online" fill="#22c55e" name="Online" /><Bar dataKey="total" fill="#3b82f6" name="Total" /></BarChart></ResponsiveContainer> : <Empty text="No IP addresses recorded" />}</div>}
      {tab === 'records' && <CrudPage title="Network records" subtitle="IP address management, MAC records, DHCP and DNS information" resource="network-records" refs={['devices']} defaults={{ kind: 'ip', status: 'active' }}
        filters={[{ key: 'kind', label: 'Kind', options: ['ip', 'mac', 'dhcp', 'dns', 'vlan'] }]} columns={[{ key: 'kind', label: 'Kind' }, { key: 'name', label: 'Name' }, { key: 'address', label: 'Address / scope' }, { key: 'mac_address', label: 'MAC' }, { key: 'value', label: 'Value / details' }, { key: 'status', label: 'Status', render: (r) => <Badge value={r.status} /> }]}
        fields={[{ key: 'kind', label: 'Kind', type: 'select', options: ['ip', 'mac', 'dhcp', 'dns', 'vlan'], required: true }, { key: 'name', label: 'Name', required: true }, { key: 'address', label: 'Address / scope' }, { key: 'mac_address', label: 'MAC address' }, { key: 'value', label: 'Value / details', wide: true }, { key: 'device_id', label: 'Device', type: 'select', ref: 'devices' }, { key: 'status', label: 'Status', type: 'select', options: ['active', 'reserved', 'inactive'] }, { key: 'notes', label: 'Notes', type: 'textarea', wide: true }]} />}
      {tab === 'activity' && <div className="card divide-y divide-navy-500/30">{data.activity.length ? data.activity.map((a) => <div key={a.id} className="px-4 py-2.5 flex justify-between text-sm"><span>{a.message}</span><span className="text-xs text-slate-500">{fmtDateTime(a.created_at)}</span></div>) : <Empty text="No network activity recorded yet" />}</div>}
    </div>);
}
