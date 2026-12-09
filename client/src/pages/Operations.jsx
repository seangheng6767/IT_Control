import { useState } from 'react';
import { Megaphone, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, FormModal, PageHeader, Spinner, useDebounced, useLoad, useUI } from '../components/ui';
import { can, catLabel } from '../lib';

export default function Operations() {
  const { user } = useAuth(); const { toast, confirm } = useUI(); const [q, setQ] = useState(''); const dq = useDebounced(q); const [sel, setSel] = useState(new Set()); const [bc, setBc] = useState(false);
  const { loading, data, reload } = useLoad(() => api.get('/devices', { q: dq, limit: 300 }), [dq]);
  const rows = data?.rows || []; const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const run = async (fn, msg) => { try { await fn(); toast(msg); setSel(new Set()); reload(); } catch (e) { toast(e.message, 'error'); } };
  return (
    <div><PageHeader title="Operations" subtitle="Bulk actions on devices and system-wide announcements">
      {can(user, 'administrator') && <button className="btn" onClick={() => setBc(true)}><Megaphone size={15} />Broadcast alert</button>}<button className="btn" onClick={reload}><RefreshCw size={15} />Refresh</button></PageHeader>
      <div className="card p-3 mb-3 flex flex-wrap gap-2 items-center"><input className="input !w-64" placeholder="Filter devices…" value={q} onChange={(e) => setQ(e.target.value)} /><span className="text-sm text-slate-400">{sel.size} selected</span>
        {['online', 'offline', 'maintenance', 'unknown'].map((s) => <button key={s} className="btn" disabled={!sel.size} onClick={() => run(() => api.post('/operations/bulk-status', { ids: [...sel], status: s }), `Set ${sel.size} device(s) to ${s}`)}>Set {s}</button>)}
        {can(user, 'administrator') && <button className="btn btn-danger" disabled={!sel.size} onClick={async () => { if (await confirm(`Delete ${sel.size} selected device(s)?`)) run(() => api.post('/operations/bulk-delete', { ids: [...sel] }), 'Devices deleted'); }}><Trash2 size={14} />Delete</button>}</div>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : <div className="overflow-x-auto max-h-[60vh]"><table className="w-full"><thead className="bg-navy-900/60 sticky top-0"><tr><th className="th"><input type="checkbox" className="accent-cyan-400" checked={rows.length > 0 && sel.size === rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th>{['Name', 'Asset', 'Type', 'IP', 'Department', 'Status'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-navy-500/30">{rows.map((r) => <tr key={r.id} className="hover:bg-navy-600/30"><td className="td"><input type="checkbox" className="accent-cyan-400" checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td><td className="td">{r.name}</td><td className="td">{r.asset_id}</td><td className="td">{catLabel(r.category)}</td><td className="td">{r.ip_address}</td><td className="td">{r.department_name}</td><td className="td"><Badge value={r.status} /></td></tr>)}</tbody></table></div>}</div>
      <div className="card p-4 mt-4 text-sm text-slate-300 space-y-2"><h3 className="font-semibold text-white">Live monitoring</h3><p>Browsers and cloud servers cannot ping devices on your private LAN. Real status comes from the small monitoring agent (<code className="text-accent">agent/monitor.js</code>) that you run on any always-on computer inside your network. It fetches the device IP list, checks reachability, and reports results to this system, which then updates device status, raises offline/back-online alerts and sends Telegram messages (if configured). Until an agent runs, status values are those entered manually or from demo data. See the README.</p></div>
      {bc && <FormModal title="Broadcast system alert" initial={{ severity: 'info' }} fields={[{ key: 'title', label: 'Title', required: true, wide: true }, { key: 'severity', label: 'Severity', type: 'select', options: ['info', 'warning', 'critical'] }, { key: 'message', label: 'Message', type: 'textarea', wide: true }]} submitText="Send" onClose={() => setBc(false)} onSubmit={async (v) => { await api.post('/operations/broadcast', v); toast('Alert created'); setBc(false); }} />}
    </div>);
}
