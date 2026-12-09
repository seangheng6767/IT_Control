import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { api } from '../api';
import { Empty, ErrorBox, Modal, PageHeader, Spinner, useDebounced, useLoad, useUI } from '../components/ui';
import { fmtDateTime } from '../lib';
const ACTIONS = ['login', 'logout', 'login_failed', 'create', 'update', 'delete', 'export', 'upload', 'bulk_status', 'bulk_delete', 'backup', 'restore', 'password_reset', 'unlock', 'broadcast'];
const ENTITIES = ['auth', 'devices', 'departments', 'buildings', 'maintenance', 'notifications', 'network_records', 'services', 'users', 'settings', 'logs', 'files', 'system', 'employees'];
export default function Logs() {
  const { toast } = useUI(); const [f, setF] = useState({ q: '', action: '', entity: '', from: '', to: '' }); const [page, setPage] = useState(0); const [sel, setSel] = useState(null); const dq = useDebounced(f.q); const PAGE = 50;
  const params = { ...f, q: dq };
  const { loading, data, error, reload } = useLoad(() => api.get('/logs', { ...params, limit: PAGE, offset: page * PAGE }), [dq, f.action, f.entity, f.from, f.to, page]);
  const set = (k) => (e) => { setPage(0); setF({ ...f, [k]: e.target.value }); };
  return (
    <div><PageHeader title="Logs" subtitle="Audit trail of all important system activities"><button className="btn" onClick={() => api.download('/logs/export.csv', params, 'logs.csv').catch((e) => toast(e.message, 'error'))}><Download size={15} />Export CSV</button></PageHeader>
      <div className="card p-3 mb-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-2"><div className="relative"><Search size={15} className="absolute left-2.5 top-2.5 text-slate-500" /><input className="input !pl-8" placeholder="Search…" value={f.q} onChange={set('q')} /></div>
        <select className="input" value={f.action} onChange={set('action')}><option value="">All actions</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select>
        <select className="input" value={f.entity} onChange={set('entity')}><option value="">All entities</option>{ENTITIES.map((a) => <option key={a}>{a}</option>)}</select>
        <input type="date" className="input" value={f.from} onChange={set('from')} title="From" /><input type="date" className="input" value={f.to} onChange={set('to')} title="To" /></div>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox error={error} retry={reload} /></div> : !data.rows.length ? <Empty /> :
        <div className="overflow-x-auto"><table className="w-full"><thead className="bg-navy-900/60"><tr>{['Date & time (Cambodia)', 'User', 'Action', 'Entity', 'ID', 'IP', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-navy-500/30">{data.rows.map((r) => <tr key={r.id} className="hover:bg-navy-600/30"><td className="td">{fmtDateTime(r.created_at)}</td><td className="td">{r.username || '—'}</td><td className="td"><span className={`badge ${/fail|delete|blocked/.test(r.action) ? 'bg-red-500/15 text-red-300 border-red-500/40' : 'bg-blue-500/15 text-blue-300 border-blue-500/40'}`}>{r.action}</span></td><td className="td">{r.entity}</td><td className="td">{r.entity_id}</td><td className="td text-slate-500">{r.ip}</td><td className="td text-right">{r.details && <button className="btn !py-0.5" onClick={() => setSel(r)}>Details</button>}</td></tr>)}</tbody></table></div>}
        <div className="flex items-center justify-between px-3 py-2 border-t border-navy-500/40 text-xs text-slate-400"><span>{data?.total ?? 0} entries</span><div className="flex gap-2 items-center"><button className="btn !py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button><span>Page {page + 1}</span><button className="btn !py-1" disabled={(page + 1) * PAGE >= (data?.total || 0)} onClick={() => setPage(page + 1)}>Next</button></div></div></div>
      {sel && <Modal title="Log details" onClose={() => setSel(null)}><pre className="text-xs bg-navy-900 rounded-lg p-3 overflow-auto max-h-96">{JSON.stringify(sel.details, null, 2)}</pre></Modal>}
    </div>);
}
