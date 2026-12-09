import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X, Loader2, Inbox, CheckCircle2, AlertCircle } from 'lucide-react';
import { fmtDate, fmtDateTime, toDateInput, toLocalInput, fromLocalInput, STATUS_COLOR } from '../lib';

const Ctx = createContext(null);
export const useUI = () => useContext(Ctx);
export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]); const [confirm, setConfirm] = useState(null);
  const toast = useCallback((msg, type = 'success') => { const id = Math.random(); setToasts((t) => [...t, { id, msg, type }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000); }, []);
  const ask = useCallback((message, opts = {}) => new Promise((resolve) => setConfirm({ message, resolve, ...opts })), []);
  return (
    <Ctx.Provider value={{ toast, confirm: ask }}>
      {children}
      <div className="fixed top-4 right-4 z-[100] space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm shadow-xl max-w-sm ${t.type === 'error' ? 'bg-red-950 border-red-500/60 text-red-100' : 'bg-emerald-950 border-emerald-500/60 text-emerald-100'}`}>
            {t.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{t.msg}
          </div>))}
      </div>
      {confirm && (
        <Modal title={confirm.title || 'Please confirm'} onClose={() => { confirm.resolve(false); setConfirm(null); }} small>
          <p className="text-sm text-slate-300 mb-5">{confirm.message}</p>
          <div className="flex justify-end gap-2">
            <button className="btn" onClick={() => { confirm.resolve(false); setConfirm(null); }}>Cancel</button>
            <button className={`btn ${confirm.danger === false ? 'btn-primary' : 'btn-danger'}`} onClick={() => { confirm.resolve(true); setConfirm(null); }}>{confirm.okText || 'Delete'}</button>
          </div>
        </Modal>)}
    </Ctx.Provider>
  );
}
export function Modal({ title, children, onClose, small, wide }) {
  useEffect(() => { const h = (e) => e.key === 'Escape' && onClose?.(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 bg-black/70 backdrop-blur-sm overflow-y-auto" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`card w-full ${small ? 'max-w-md' : wide ? 'max-w-4xl' : 'max-w-2xl'} p-5 my-4`}>
        <div className="flex items-center justify-between mb-4"><h3 className="text-base font-semibold text-white">{title}</h3><button className="btn-ghost btn !p-1" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        {children}
      </div>
    </div>);
}
export const Spinner = ({ label = 'Loading…' }) => <div className="flex items-center justify-center gap-2 py-12 text-slate-400 text-sm"><Loader2 className="animate-spin" size={18} />{label}</div>;
export const Empty = ({ text = 'No records found' }) => <div className="flex flex-col items-center py-12 text-slate-500 text-sm gap-2"><Inbox size={28} />{text}</div>;
export const ErrorBox = ({ error, retry }) => <div className="card border-red-500/50 p-4 text-sm text-red-300 flex items-center justify-between"><span>{error}</span>{retry && <button className="btn" onClick={retry}>Retry</button>}</div>;
const BADGE = { online: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', offline: 'bg-red-500/15 text-red-300 border-red-500/40', unknown: 'bg-slate-500/15 text-slate-300 border-slate-500/40', maintenance: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  pending: 'bg-amber-500/15 text-amber-300 border-amber-500/40', in_progress: 'bg-blue-500/15 text-blue-300 border-blue-500/40', completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', cancelled: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
  low: 'bg-slate-500/15 text-slate-300 border-slate-500/40', medium: 'bg-blue-500/15 text-blue-300 border-blue-500/40', high: 'bg-orange-500/15 text-orange-300 border-orange-500/40', critical: 'bg-red-500/15 text-red-300 border-red-500/40',
  info: 'bg-blue-500/15 text-blue-300 border-blue-500/40', warning: 'bg-amber-500/15 text-amber-300 border-amber-500/40', active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', running: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', stopped: 'bg-red-500/15 text-red-300 border-red-500/40' };
export const Badge = ({ value }) => value ? <span className={`badge ${BADGE[value] || BADGE.unknown}`}>{['online', 'offline'].includes(value) && <i className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_COLOR[value] }} />}{String(value).replace('_', ' ')}</span> : <span className="text-slate-500">—</span>;

export function Field({ f, value, onChange, refs }) {
  const common = { id: 'f_' + f.key, className: 'input', value: value ?? '', required: f.required };
  let el;
  const opts = f.ref ? (refs[f.ref] || []).map((r) => ({ value: r.id, label: r[f.refLabel || 'name'] })) : (f.options || []).map((o) => (typeof o === 'string' ? { value: o, label: o.replace('_', ' ') } : o));
  if (f.type === 'select') el = <select {...common} onChange={(e) => onChange(e.target.value)}><option value="">{f.required ? 'Select…' : '— none —'}</option>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
  else if (f.type === 'textarea') el = <textarea {...common} rows={3} onChange={(e) => onChange(e.target.value)} />;
  else if (f.type === 'checkbox') el = <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4 accent-cyan-400" />;
  else if (f.type === 'date') el = <input {...common} type="date" value={toDateInput(value)} onChange={(e) => onChange(e.target.value)} />;
  else if (f.type === 'datetime') el = <input {...common} type="datetime-local" value={toLocalInput(value)} onChange={(e) => onChange(fromLocalInput(e.target.value))} />;
  else if (f.type === 'file') el = <FileField value={value} onChange={onChange} />;
  else el = <input {...common} type={f.type || 'text'} step={f.type === 'number' ? 'any' : undefined} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
  return <div className={f.wide ? 'sm:col-span-2' : ''}><label className="label" htmlFor={'f_' + f.key}>{f.label}{f.required && <span className="text-red-400"> *</span>}</label>{el}{f.hint && <p className="text-[11px] text-slate-500 mt-1">{f.hint}</p>}</div>;
}
function FileField({ value, onChange }) {
  const { toast } = useUI(); const [busy, setBusy] = useState(false);
  return <div className="flex items-center gap-2"><input type="file" className="text-xs text-slate-300 file:btn file:mr-2" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx" disabled={busy}
    onChange={async (e) => { const file = e.target.files[0]; if (!file) return; setBusy(true); try { const { api } = await import('../api'); const r = await api.upload(file); onChange(r.id); toast('File uploaded'); } catch (er) { toast(er.message, 'error'); } finally { setBusy(false); } }} />
    {value && <span className="text-xs text-emerald-300">File #{value} attached</span>}</div>;
}
export function FormModal({ title, fields, initial, refs = {}, onSubmit, onClose, submitText = 'Save' }) {
  const [v, setV] = useState(() => ({ ...initial })); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { await onSubmit(v); } catch (er) { setErr(er.message); } finally { setBusy(false); } }}>
        <div className="grid sm:grid-cols-2 gap-3">{fields.map((f) => <Field key={f.key} f={f} refs={refs} value={v[f.key]} onChange={(x) => setV((p) => ({ ...p, [f.key]: x }))} />)}</div>
        {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
        <div className="flex justify-end gap-2 mt-5"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" />}{submitText}</button></div>
      </form>
    </Modal>);
}
export const useDebounced = (v, ms = 300) => { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; };
export function useLoad(fn, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: '' }); const n = useRef(0);
  const run = useCallback(async () => { const id = ++n.current; setState((s) => ({ ...s, loading: true, error: '' })); try { const data = await fn(); if (id === n.current) setState({ loading: false, data, error: '' }); } catch (e) { if (id === n.current) setState({ loading: false, data: null, error: e.message }); } }, deps); // eslint-disable-line
  useEffect(() => { run(); }, [run]);
  return { ...state, reload: run };
}
export const PageHeader = ({ title, subtitle, children }) => <div className="flex flex-wrap items-center justify-between gap-3 mb-4"><div><h1 className="text-xl font-semibold text-white">{title}</h1>{subtitle && <p className="text-sm text-slate-400">{subtitle}</p>}</div><div className="flex flex-wrap gap-2 items-center">{children}</div></div>;
export const fmt = { dt: fmtDateTime, d: fmtDate };
