import { useState } from 'react';
import { KeyRound, Pencil, Plus, Trash2, Unlock } from 'lucide-react';
import { api } from '../api';
import { Badge, Empty, ErrorBox, FormModal, PageHeader, Spinner, useLoad, useUI } from '../components/ui';
import { useAuth } from '../auth';
import { LEVEL, ROLE_LABEL, fmtDateTime } from '../lib';

export default function UserManagement() {
  const { user: me } = useAuth(); const { toast, confirm } = useUI(); const [edit, setEdit] = useState(null); const [pw, setPw] = useState(null);
  const { loading, data, error, reload } = useLoad(() => api.get('/users'), []); const { data: deps } = useLoad(() => api.get('/departments', { limit: 500 }), []);
  const roles = Object.keys(ROLE_LABEL).filter((r) => me.role === 'super_admin' || LEVEL[r] < LEVEL[me.role]);
  const manageable = (u) => me.role === 'super_admin' || LEVEL[u.role] < LEVEL[me.role];
  const fields = (isNew) => [{ key: 'username', label: 'Username', required: true, hint: isNew ? '3-40 letters, digits, . _ -' : undefined }, { key: 'full_name', label: 'Full name', required: true }, { key: 'email', label: 'Email', type: 'email' },
    { key: 'role', label: 'Role', type: 'select', required: true, options: roles.map((r) => ({ value: r, label: ROLE_LABEL[r] })) }, { key: 'department_id', label: 'Department', type: 'select', ref: 'departments' },
    ...(isNew ? [{ key: 'password', label: 'Initial password (min 8)', type: 'password', required: true }] : []), { key: 'active', label: 'Account active', type: 'checkbox' }];
  const save = async (v) => {
    if (edit.id) { const { username, ...rest } = v; await api.put('/users/' + edit.id, { full_name: rest.full_name, email: rest.email, role: rest.role, department_id: rest.department_id || null, active: !!rest.active }); }
    else await api.post('/users', { ...v, active: v.active !== false });
    toast('User saved'); setEdit(null); reload();
  };
  return (
    <div><PageHeader title="User Management" subtitle="Accounts, roles and permissions"><button className="btn btn-primary" onClick={() => setEdit({ role: 'user', active: true })}><Plus size={15} />New user</button></PageHeader>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox error={error} retry={reload} /></div> : !data.rows.length ? <Empty /> :
        <div className="overflow-x-auto"><table className="w-full"><thead className="bg-navy-900/60"><tr>{['Username', 'Name', 'Role', 'Department', 'Status', 'Last login', 'Actions'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-navy-500/30">{data.rows.map((u) => <tr key={u.id} className="hover:bg-navy-600/30"><td className="td font-medium">{u.username}</td><td className="td">{u.full_name}</td><td className="td">{ROLE_LABEL[u.role]}</td><td className="td">{u.department_name || '—'}</td>
            <td className="td"><Badge value={u.active ? 'active' : 'cancelled'} />{u.locked_until && new Date(u.locked_until) > new Date() && <span className="ml-1 badge bg-red-500/15 text-red-300 border-red-500/40">locked</span>}</td><td className="td">{fmtDateTime(u.last_login)}</td>
            <td className="td space-x-1">{(manageable(u) || u.id === me.id) && <button className="btn btn-ghost !p-1.5" title="Edit" onClick={() => setEdit(u)}><Pencil size={15} /></button>}
              {manageable(u) && <><button className="btn btn-ghost !p-1.5" title="Reset password" onClick={() => setPw(u)}><KeyRound size={15} /></button>
                <button className="btn btn-ghost !p-1.5" title="Unlock" onClick={async () => { await api.post(`/users/${u.id}/unlock`); toast('Unlocked'); reload(); }}><Unlock size={15} /></button>
                {u.id !== me.id && <button className="btn btn-ghost !p-1.5 text-red-400" title="Delete" onClick={async () => { if (await confirm(`Delete user "${u.username}"?`)) { try { await api.del('/users/' + u.id); toast('User deleted'); reload(); } catch (e) { toast(e.message, 'error'); } } }}><Trash2 size={15} /></button>}</>}</td></tr>)}</tbody></table></div>}</div>
      <p className="text-xs text-slate-500 mt-3">Permissions follow the role: Super Admin (everything), Administrator (all modules, users below their level), IT Staff (devices, network, maintenance, logs), Department Manager (own department, read-only elsewhere), Normal User (view own department, submit maintenance requests). Enforced by the API.</p>
      {edit && <FormModal title={edit.id ? 'Edit user' : 'New user'} initial={edit} fields={fields(!edit.id).filter((f) => edit.id ? f.key !== 'username' : true)} refs={{ departments: deps?.rows || [] }} onSubmit={save} onClose={() => setEdit(null)} />}
      {pw && <FormModal title={`Reset password: ${pw.username}`} initial={{}} fields={[{ key: 'password', label: 'New password (min 8)', type: 'password', required: true }]} submitText="Reset" onClose={() => setPw(null)} onSubmit={async (v) => { await api.post(`/users/${pw.id}/reset-password`, v); toast('Password reset'); setPw(null); }} />}
    </div>);
}
