import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Download, Search, Eye } from 'lucide-react';
import { api } from '../api';
import { Empty, ErrorBox, FormModal, Modal, PageHeader, Spinner, useDebounced, useLoad, useUI } from './ui';
import { useAuth } from '../auth';
import { can } from '../lib';

// Generic table + form page driven by a config. Everything comes from the API (no local data).
export default function CrudPage({ title, subtitle, resource, columns, fields: fieldsProp, filters = [], refs: refNames = [], writeRole = 'it_staff', createRole, exportable = true, extra, detail, defaults = {}, rowActions, tabs, searchPlaceholder = 'Search…' }) {
  const { user } = useAuth(); const { toast, confirm } = useUI();
  const [q, setQ] = useState(''); const dq = useDebounced(q); const [flt, setFlt] = useState(() => Object.fromEntries(filters.map((f) => [f.key, new URLSearchParams(window.location.search).get(f.key) || '']).filter(([, v]) => v))); const [edit, setEdit] = useState(null); const [view, setView] = useState(null);
  const [refs, setRefs] = useState({}); const [page, setPage] = useState(0); const PAGE = 25;
  const fields = typeof fieldsProp === 'function' ? fieldsProp(user) : fieldsProp;
  const canWrite = can(user, writeRole), canCreate = can(user, createRole || writeRole);
  useEffect(() => { refNames.forEach(async (r) => { try { const path = r === 'technicians' ? '/users/lookup' : '/' + r; const d = await api.get(path, { limit: 2000 }); setRefs((p) => ({ ...p, [r]: (r === 'users' || r === 'technicians') ? d.rows.map((u) => ({ ...u, name: u.full_name })) : d.rows })); } catch { /* refs optional */ } }); }, []); // eslint-disable-line
  useEffect(() => setPage(0), [dq, flt]);
  const params = { q: dq, ...flt };
  const { loading, data, error, reload } = useLoad(() => api.get('/' + resource, { ...params, limit: PAGE, offset: page * PAGE }), [resource, dq, JSON.stringify(flt), page]);
  const rows = data?.rows || [], total = data?.total || 0;
  const save = async (v) => {
    const body = {}; fields.forEach((f) => { if (v[f.key] !== undefined) body[f.key] = v[f.key]; });
    if (edit.id) await api.put(`/${resource}/${edit.id}`, body); else await api.post('/' + resource, body);
    toast(edit.id ? 'Changes saved' : 'Record created'); setEdit(null); reload();
  };
  const remove = async (r) => { if (!(await confirm(`Delete "${r.name || r.title || r.full_name || '#' + r.id}"? This cannot be undone.`))) return; try { await api.del(`/${resource}/${r.id}`); toast('Record deleted'); reload(); } catch (e) { toast(e.message, 'error'); } };
  const opt = (f) => (f.ref ? (refs[f.ref] || []).map((r) => ({ value: r.id, label: r[f.refLabel || 'name'] })) : f.options.map((o) => (typeof o === 'string' ? { value: o, label: o.replace('_', ' ') } : o)));
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle}>
        {extra}
        {exportable && can(user, 'it_staff') && <button className="btn" onClick={() => api.download(`/${resource}/export.csv`, params, `${resource}.csv`).catch((e) => toast(e.message, 'error'))}><Download size={15} />Export CSV</button>}
        {canCreate && <button className="btn btn-primary" onClick={() => setEdit({ ...defaults })}><Plus size={15} />Add</button>}
      </PageHeader>
      {tabs}
      <div className="card p-3 mb-3 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]"><Search size={15} className="absolute left-2.5 top-2.5 text-slate-500" /><input className="input !pl-8" placeholder={searchPlaceholder} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {filters.map((f) => <select key={f.key} className="input !w-auto" value={flt[f.key] || ''} onChange={(e) => setFlt((p) => ({ ...p, [f.key]: e.target.value }))}><option value="">{f.label}: all</option>{opt(f).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>)}
        {(q || Object.values(flt).some(Boolean)) && <button className="btn" onClick={() => { setQ(''); setFlt({}); }}>Clear</button>}
      </div>
      <div className="card overflow-hidden">
        {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBox error={error} retry={reload} /></div> : !rows.length ? <Empty /> : (
          <div className="overflow-x-auto"><table className="w-full"><thead className="bg-navy-900/60 border-b border-navy-500/50"><tr>{columns.map((c) => <th key={c.key} className="th">{c.label}</th>)}<th className="th text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-navy-500/30">{rows.map((r) => (
              <tr key={r.id} className="hover:bg-navy-600/30 transition">{columns.map((c) => <td key={c.key} className="td">{c.render ? c.render(r, reload) : (r[c.key] ?? '—')}</td>)}
                <td className="td text-right space-x-1">{rowActions?.(r, reload)}{detail && <button className="btn btn-ghost !p-1.5" title="View details" onClick={() => setView(r)}><Eye size={15} /></button>}
                  {(canWrite || (rowActions && false)) && <><button className="btn btn-ghost !p-1.5" title="Edit" onClick={() => setEdit(r)}><Pencil size={15} /></button><button className="btn btn-ghost !p-1.5 text-red-400" title="Delete" onClick={() => remove(r)}><Trash2 size={15} /></button></>}</td></tr>))}</tbody></table></div>)}
        <div className="flex items-center justify-between px-3 py-2 border-t border-navy-500/40 text-xs text-slate-400"><span>{total} record{total === 1 ? '' : 's'}</span>
          <div className="flex gap-2 items-center"><button className="btn !py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button><span>Page {page + 1} / {Math.max(1, Math.ceil(total / PAGE))}</span><button className="btn !py-1" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(page + 1)}>Next</button></div></div>
      </div>
      {edit && <FormModal title={edit.id ? 'Edit record' : 'Add record'} fields={fields} initial={edit} refs={refs} onSubmit={save} onClose={() => setEdit(null)} />}
      {view && <Modal title="Details" wide onClose={() => setView(null)}>{detail(view, refs)}</Modal>}
    </div>);
}
export const DetailGrid = ({ items }) => <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">{items.filter(Boolean).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-navy-500/30 pb-1.5"><dt className="text-slate-400">{k}</dt><dd className="text-right text-slate-100 break-all">{v ?? '—'}</dd></div>)}</dl>;
