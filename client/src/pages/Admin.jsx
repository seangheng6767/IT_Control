import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Database, Download, FileClock, LayoutDashboard, Network, Settings, ShieldCheck, Trash2, Plus, Upload, Users, Wrench, Monitor, Map } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Empty, FormModal, PageHeader, Spinner, useDebounced, useLoad, useUI } from '../components/ui';
import { CATS, catLabel, fmtDate, fmtDateTime, can } from '../lib';

const CARDS = [['departments', 'Departments'], ['devices', 'Registered devices'], ['online', 'Online'], ['offline', 'Offline'], ['network', 'Network status'], ['maintenance', 'Active maintenance'], ['notifications', 'Unresolved alerts']];
const SECTIONS = [['charts', 'Charts'], ['networkActivity', 'Recent network activities'], ['deviceActivity', 'Recent device activities'], ['departmentStatus', 'Department status']];
const TABS = [['overview', 'Overview', LayoutDashboard], ['dashboard', 'Dashboard settings', LayoutDashboard], ['system', 'System settings', Settings], ['dates', 'Date & time corrections', FileClock], ['backup', 'Backup & restore', Database], ['access', 'Admin access', ShieldCheck]];

export default function Admin() {
  const { user, settings, refreshSettings } = useAuth(); const { toast, confirm } = useUI(); const [tab, setTab] = useState('overview');
  return (
    <div><PageHeader title="Admin Dashboard" subtitle="Full control over data, settings and users — no code editing required" />
      <div className="flex gap-1 mb-4 flex-wrap">{TABS.filter(([k]) => (k !== 'backup' && k !== 'access') || can(user, 'super_admin')).map(([k, l, I]) => <button key={k} onClick={() => setTab(k)} className={`btn ${tab === k ? 'btn-primary' : ''}`}><I size={15} />{l}</button>)}</div>
      {tab === 'overview' && <Overview />}
      {tab === 'dashboard' && <DashboardSettings settings={settings} refresh={refreshSettings} toast={toast} />}
      {tab === 'system' && <SystemSettings settings={settings} refresh={refreshSettings} toast={toast} />}
      {tab === 'dates' && <DateCorrections toast={toast} />}
      {tab === 'access' && <AccessEmails toast={toast} confirm={confirm} />}
      {tab === 'backup' && <Backup toast={toast} confirm={confirm} />}
    </div>);
}
function Overview() {
  const L = [[Map, 'Buildings & floor plans', '/floor-plan', 'Add, move, rotate and delete buildings; edit floors'], [Building2, 'Departments', '/departments', 'Create, edit, assign managers and locations'], [Monitor, 'Devices', '/devices', 'Every device field incl. IP, MAC, dates, status'],
    [Network, 'Network', '/network', 'IP, DHCP, DNS, MAC and VLAN records'], [Wrench, 'Maintenance', '/maintenance', 'Requests, technicians, statuses, documents'], [Users, 'Users & roles', '/users', 'Create users, change roles, reset passwords, activate/deactivate']];
  return <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{L.map(([I, t, to, d]) => <Link key={to} to={to} className="card p-4 hover:border-accent/60 transition"><I size={20} className="text-accent" /><div className="font-medium mt-2">{t}</div><div className="text-xs text-slate-400 mt-1">{d}</div></Link>)}</div>;
}
function DashboardSettings({ settings, refresh, toast }) {
  const [v, setV] = useState(() => ({ cards: {}, sections: {}, ...(settings.dashboard || {}) }));
  const flip = (g, k) => setV((p) => ({ ...p, [g]: { ...p[g], [k]: p[g][k] === false } }));
  return <div className="card p-5 space-y-5 max-w-3xl"><div><h3 className="font-semibold mb-2">Dashboard cards</h3><div className="grid sm:grid-cols-2 gap-2">{CARDS.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-cyan-400" checked={v.cards[k] !== false} onChange={() => flip('cards', k)} />{l}</label>)}</div></div>
    <div><h3 className="font-semibold mb-2">Dashboard sections</h3><div className="grid sm:grid-cols-2 gap-2">{SECTIONS.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-cyan-400" checked={v.sections[k] !== false} onChange={() => flip('sections', k)} />{l}</label>)}</div></div>
    <button className="btn btn-primary" onClick={async () => { try { await api.put('/settings/dashboard', { value: v }); await refresh(); toast('Dashboard settings saved'); } catch (e) { toast(e.message, 'error'); } }}>Save</button></div>;
}
function SystemSettings({ settings, refresh, toast }) {
  const [s, setS] = useState({ name: '', subtitle: '', logo: null, timezone: 'Asia/Phnom_Penh', contact: '', ...(settings.system || {}) });
  const [pref, setPref] = useState({ pingThreshold: 2, dateFormat: 'DD/MM/YYYY HH:mm', ...(settings.preferences || {}) });
  const [cats, setCats] = useState((settings.categories || CATS).join(', '));
  const onLogo = (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 300000) return toast('Logo must be under 300 KB', 'error'); const r = new FileReader(); r.onload = () => setS((p) => ({ ...p, logo: r.result })); r.readAsDataURL(f); };
  const save = async () => { try { await api.put('/settings/system', { value: s }); await api.put('/settings/preferences', { value: { ...pref, pingThreshold: Number(pref.pingThreshold) } }); await api.put('/settings/categories', { value: cats.split(',').map((x) => x.trim()).filter(Boolean) }); await refresh(); toast('System settings saved'); } catch (e) { toast(e.message, 'error'); } };
  return <div className="card p-5 max-w-3xl grid sm:grid-cols-2 gap-3">
    <div><label className="label">System name</label><input className="input" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></div>
    <div><label className="label">Subtitle</label><input className="input" value={s.subtitle || ''} onChange={(e) => setS({ ...s, subtitle: e.target.value })} /></div>
    <div><label className="label">Timezone</label><input className="input" value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })} /><p className="text-[11px] text-slate-500 mt-1">Dates are displayed in Asia/Phnom_Penh (UTC+7).</p></div>
    <div><label className="label">Contact / support info</label><input className="input" value={s.contact || ''} onChange={(e) => setS({ ...s, contact: e.target.value })} /></div>
    <div className="sm:col-span-2"><label className="label">Logo (PNG/JPG/SVG, max 300 KB)</label><div className="flex items-center gap-3">{s.logo && <img src={s.logo} alt="" className="w-10 h-10 object-contain" />}<input type="file" accept="image/*" onChange={onLogo} className="text-xs" />{s.logo && <button className="btn" onClick={() => setS({ ...s, logo: null })}>Remove</button>}</div></div>
    <div className="sm:col-span-2"><label className="label">Device categories (comma separated, informational)</label><input className="input" value={cats} onChange={(e) => setCats(e.target.value)} /></div>
    <div><label className="label">Offline threshold (failed checks)</label><input type="number" min="1" className="input" value={pref.pingThreshold} onChange={(e) => setPref({ ...pref, pingThreshold: e.target.value })} /></div>
    <div className="sm:col-span-2"><button className="btn btn-primary" onClick={save}>Save settings</button></div></div>;
}
const DATE_RES = { devices: [['purchase_date', 'Purchase date', 'date'], ['warranty_until', 'Warranty until', 'date'], ['last_seen', 'Last seen', 'datetime']], maintenance: [['scheduled_date', 'Scheduled', 'date'], ['completed_date', 'Completed', 'date']], notifications: [['created_at', 'Created', 'datetime']] };
function DateCorrections({ toast }) {
  const [res, setRes] = useState('devices'); const [q, setQ] = useState(''); const dq = useDebounced(q); const [edit, setEdit] = useState(null);
  const { loading, data, reload } = useLoad(() => api.get('/' + res, { q: dq, limit: 50 }), [res, dq]);
  const fields = DATE_RES[res].map(([key, label, type]) => ({ key, label, type }));
  return <div><p className="text-sm text-slate-400 mb-3">Correct purchase, warranty, maintenance and notification dates. Every change is written to the audit log with the old and new value.</p>
    <div className="card p-3 mb-3 flex gap-2 flex-wrap"><select className="input !w-auto" value={res} onChange={(e) => setRes(e.target.value)}><option value="devices">Devices</option><option value="maintenance">Maintenance</option><option value="notifications">Notifications</option></select><input className="input !w-64" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <div className="card overflow-hidden">{loading && !data ? <Spinner /> : !data?.rows.length ? <Empty /> : <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Record</th>{DATE_RES[res].map(([, l]) => <th key={l} className="th">{l}</th>)}<th className="th" /></tr></thead><tbody className="divide-y divide-navy-500/30">{data.rows.map((r) => <tr key={r.id}><td className="td">{r.name || r.title}</td>{DATE_RES[res].map(([k, , t]) => <td key={k} className="td">{t === 'date' ? fmtDate(r[k]) : fmtDateTime(r[k])}</td>)}<td className="td"><button className="btn !py-0.5" onClick={() => setEdit(r)}>Edit dates</button></td></tr>)}</tbody></table></div>}</div>
    {edit && <FormModal title={`Edit dates: ${edit.name || edit.title}`} fields={fields} initial={edit} onClose={() => setEdit(null)} onSubmit={async (v) => { const body = {}; fields.forEach((f) => { body[f.key] = v[f.key] || null; }); await api.put(`/${res}/${edit.id}`, body); toast('Dates updated (audit entry written)'); setEdit(null); reload(); }} />}</div>;
}
function Backup({ toast, confirm }) {
  const ref = useRef(); const [busy, setBusy] = useState(false);
  const restore = async (file) => {
    if (!file) return; if (!(await confirm('Restoring REPLACES all current data (users, devices, departments, …) with the backup file. Continue?', { okText: 'Restore', title: 'Restore backup' }))) return;
    setBusy(true); try { await api.post('/admin/restore', JSON.parse(await file.text())); toast('Backup restored. Please sign in again if your account changed.'); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); ref.current.value = ''; }
  };
  return <div className="card p-5 max-w-2xl space-y-4"><div><h3 className="font-semibold">Backup</h3><p className="text-sm text-slate-400 mb-2">Downloads a JSON file with all core data (including password hashes — store it securely). Uploaded files are not included.</p><button className="btn btn-primary" onClick={() => api.download('/admin/backup', {}, `itcs-backup-${new Date().toISOString().slice(0, 10)}.json`).catch((e) => toast(e.message, 'error'))}><Download size={15} />Download backup</button></div>
    <div><h3 className="font-semibold">Restore</h3><p className="text-sm text-slate-400 mb-2">Replaces the current data with a backup file created by this system.</p><input ref={ref} type="file" accept="application/json" className="hidden" onChange={(e) => restore(e.target.files[0])} /><button className="btn" disabled={busy} onClick={() => ref.current.click()}><Upload size={15} />Choose backup file…</button></div></div>;
}

function AccessEmails({ toast, confirm }) {
  const { loading, data, error, reload } = useLoad(() => api.get('/admin/access-emails'), []); const [email, setEmail] = useState('');
  const add = async (e) => { e.preventDefault(); try { await api.post('/admin/access-emails', { email }); setEmail(''); toast('E-mail added'); reload(); } catch (er) { toast(er.message, 'error'); } };
  const del = async (r) => { if (!(await confirm(`Remove ${r.email}? They will lose Admin Dashboard access.`))) return; try { await api.del('/admin/access-emails/' + r.id); toast('Removed'); reload(); } catch (er) { toast(er.message, 'error'); } };
  return (
    <div className="card p-5 max-w-3xl space-y-4">
      <div><h3 className="font-semibold">Who can open the Admin Dashboard</h3><p className="text-sm text-slate-400">Only these e-mail addresses can use the Admin Dashboard, User Management and Login Control. They can sign in with Google (an Administrator account is created on first sign-in) or with a username if an account already has that e-mail.</p></div>
      <form onSubmit={add} className="flex gap-2"><input type="email" className="input flex-1" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} required /><button className="btn btn-primary"><Plus size={15} />Add e-mail</button></form>
      {loading && !data ? <Spinner /> : error ? <p className="text-red-400 text-sm">{error.message || String(error)}</p> : (
        <div className="divide-y divide-navy-500/30">{data.rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 py-2 text-sm"><div className="flex-1 min-w-0"><div className="truncate">{r.email} {r.is_primary && <span className="badge ml-1">primary</span>}</div>
            <div className="text-xs text-slate-400">{r.username ? `Account: ${r.username} (${r.role})${r.active ? '' : ' - deactivated'}` : 'No account yet - created on first Google sign-in'}</div></div>
            {!r.is_primary && <button className="btn !py-0.5" onClick={() => del(r)} aria-label="Remove"><Trash2 size={14} /></button>}</div>))}</div>)}
    </div>);
}
