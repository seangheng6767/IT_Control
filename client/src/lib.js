const TZ = 'Asia/Phnom_Penh';
export const fmtDateTime = (v) => { if (!v) return '—'; const d = new Date(v); if (isNaN(d)) return '—'; const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`; };
export const fmtDate = (v) => { if (!v) return '—'; const s = typeof v === 'string' ? v.slice(0, 10) : new Date(v).toISOString().slice(0, 10); const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
export const toDateInput = (v) => (v ? String(v).slice(0, 10) : '');
// <input type=datetime-local> value in Phnom Penh time
export const toLocalInput = (v) => { if (!v) return ''; const d = new Date(new Date(v).getTime() + 7 * 3600000); return d.toISOString().slice(0, 16); };
export const fromLocalInput = (s) => (s ? new Date(new Date(s + ':00Z').getTime() - 7 * 3600000).toISOString() : null);
export const ROLE_LABEL = { super_admin: 'Super Admin', administrator: 'Administrator', it_staff: 'IT Staff', dept_manager: 'Department Manager', user: 'Normal User' };
export const LEVEL = { user: 1, dept_manager: 2, it_staff: 3, administrator: 4, super_admin: 5 };
export const canAdmin = (user) => !!user && LEVEL[user.role] >= LEVEL.administrator && !!user.admin_access;
export const can = (user, min) => !!user && LEVEL[user.role] >= LEVEL[min];
export const CATS = ['desktop', 'laptop', 'printer', 'server', 'router', 'switch', 'access_point', 'cctv', 'other'];
export const catLabel = (c) => (c || '').replace('_', ' ').replace(/^\w/, (x) => x.toUpperCase());
export const STATUS_COLOR = { online: '#22c55e', offline: '#ef4444', unknown: '#94a3b8', maintenance: '#f59e0b' };
