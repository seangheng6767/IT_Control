import { Unlock } from 'lucide-react';
import { api } from '../api';
import { Badge, Empty, ErrorBox, PageHeader, Spinner, useLoad, useUI } from '../components/ui';
import { ROLE_LABEL, fmtDateTime } from '../lib';
export default function LoginControl() {
  const { toast } = useUI(); const { loading, data, error, reload } = useLoad(() => api.get('/login-control'), []);
  if (loading && !data) return <Spinner />; if (error) return <ErrorBox error={error} retry={reload} />;
  const locked = (u) => u.locked_until && new Date(u.locked_until) > new Date();
  return (
    <div><PageHeader title="Login Control" subtitle="Sessions, failed sign-ins and account locks (5 failed attempts lock an account for 15 minutes)"><button className="btn" onClick={reload}>Refresh</button></PageHeader>
      <div className="grid xl:grid-cols-2 gap-3">
        <div className="card overflow-hidden"><h3 className="px-4 py-3 text-sm font-semibold border-b border-navy-500/40">Accounts</h3><div className="overflow-x-auto"><table className="w-full"><thead><tr>{['User', 'Role', 'State', 'Failed', 'Last login', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-navy-500/30">{data.users.map((u) => <tr key={u.id}><td className="td">{u.username}</td><td className="td">{ROLE_LABEL[u.role]}</td><td className="td">{locked(u) ? <Badge value="critical" /> : <Badge value={u.active ? 'active' : 'cancelled'} />}</td><td className="td">{u.failed_logins}</td><td className="td">{fmtDateTime(u.last_login)}</td>
            <td className="td">{(locked(u) || u.failed_logins > 0) && <button className="btn !py-0.5" onClick={async () => { await api.post(`/users/${u.id}/unlock`); toast('Unlocked'); reload(); }}><Unlock size={13} />Unlock</button>}</td></tr>)}</tbody></table></div></div>
        <div className="card overflow-hidden"><h3 className="px-4 py-3 text-sm font-semibold border-b border-navy-500/40">Recent sign-in events</h3>{data.events.length ? <div className="overflow-y-auto max-h-[28rem]"><table className="w-full"><tbody className="divide-y divide-navy-500/30">{data.events.map((e) => <tr key={e.id}><td className="td">{fmtDateTime(e.created_at)}</td><td className="td">{e.username || '—'}</td><td className="td"><span className={`badge ${/fail|blocked/.test(e.action) ? 'bg-red-500/15 text-red-300 border-red-500/40' : 'bg-blue-500/15 text-blue-300 border-blue-500/40'}`}>{e.action}</span></td><td className="td text-slate-500">{e.ip}</td></tr>)}</tbody></table></div> : <Empty />}</div>
      </div></div>);
}
