import { Check, CheckCheck, Trash2 } from 'lucide-react';
import CrudPage from '../components/CrudPage';
import { Badge, useUI } from '../components/ui';
import { api } from '../api';
import { useAuth } from '../auth';
import { can, fmtDateTime } from '../lib';
const TYPES = ['network', 'device', 'maintenance', 'login', 'system', 'department'];
export default function Notifications() {
  const { toast, confirm } = useUI(); const { user } = useAuth();
  const key = { v: 0 };
  return <CrudPage title="Notifications" subtitle="Network, device, maintenance, login, system and department alerts" resource="notifications" refs={['devices']} defaults={{ type: 'system', severity: 'info' }}
    filters={[{ key: 'type', label: 'Type', options: TYPES }, { key: 'severity', label: 'Severity', options: ['info', 'warning', 'critical'] }, { key: 'is_read', label: 'State', options: [{ value: 'false', label: 'Unread' }, { value: 'true', label: 'Read (history)' }] }]}
    extra={<><button className="btn" onClick={async (e) => { await api.post('/notifications-actions/read-all'); toast('All notifications marked as read'); window.location.reload(); }}><CheckCheck size={15} />Mark all read</button>
      {can(user, 'administrator') && <button className="btn" onClick={async () => { if (await confirm('Delete all notifications that are already read?')) { const r = await api.post('/notifications-actions/delete-read'); toast(`${r.deleted} deleted`); window.location.reload(); } }}><Trash2 size={15} />Clear read</button>}</>}
    columns={[{ key: 'is_read', label: '', render: (r) => <i className={`inline-block w-2 h-2 rounded-full ${r.is_read ? 'bg-slate-600' : 'bg-accent'}`} /> }, { key: 'severity', label: 'Severity', render: (r) => <Badge value={r.severity} /> }, { key: 'type', label: 'Type' },
      { key: 'title', label: 'Title', render: (r) => <span className={r.is_read ? 'text-slate-400' : 'font-medium text-white'}>{r.title}</span> }, { key: 'message', label: 'Message' }, { key: 'created_at', label: 'Date', render: (r) => fmtDateTime(r.created_at) }]}
    fields={[{ key: 'title', label: 'Title', required: true, wide: true }, { key: 'type', label: 'Type', type: 'select', options: TYPES }, { key: 'severity', label: 'Severity', type: 'select', options: ['info', 'warning', 'critical'] }, { key: 'device_id', label: 'Device', type: 'select', ref: 'devices' },
      { key: 'created_at', label: 'Date & time (Cambodia)', type: 'datetime' }, { key: 'is_read', label: 'Read', type: 'checkbox' }, { key: 'message', label: 'Message', type: 'textarea', wide: true }]}
    rowActions={(r, reload) => <button className="btn btn-ghost !p-1.5" title={r.is_read ? 'Mark unread' : 'Mark read'} onClick={async () => { try { await api.put('/notifications/' + r.id, { is_read: !r.is_read }); reload(); } catch (e) { toast(e.message, 'error'); } }}><Check size={15} /></button>} />;
}
