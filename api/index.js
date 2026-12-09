const express = require('express');
const bcrypt = require('bcryptjs');
const { query, getPool } = require('./_lib/db');
const { LEVEL, sign, requireAuth, requireRole, requireAdminAccess, hasAdminAccess, audit } = require('./_lib/auth');
const { R } = require('./_lib/resources');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store' }); next(); });

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const api = express.Router();
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// ---------- helpers ----------
function coerce(type, v, field) {
  const t = type.replace('!', '');
  if (v === undefined) return undefined;
  if (v === '' || v === null) return null;
  switch (t) {
    case 's': return String(v).trim().slice(0, 4000);
    case 'i': { const n = parseInt(v, 10); if (Number.isNaN(n)) throw new HttpError(400, `${field} must be an integer`); return n; }
    case 'n': { const n = Number(v); if (!Number.isFinite(n)) throw new HttpError(400, `${field} must be a number`); return n; }
    case 'b': return v === true || v === 'true' || v === 1 || v === '1';
    case 'd': { const s = String(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s))) throw new HttpError(400, `${field} must be YYYY-MM-DD`); return s; }
    case 't': { const d = new Date(v); if (isNaN(d)) throw new HttpError(400, `${field} must be a valid date-time`); return d.toISOString(); }
    default: return v;
  }
}
function validate(def, body, creating) {
  const out = {};
  for (const [f, type] of Object.entries(def.cols)) {
    const v = coerce(type, body[f], f);
    if (v !== undefined) out[f] = v;
    if (type.includes('!') && (creating ? (out[f] == null || out[f] === '') : (f in out && (out[f] == null || out[f] === ''))))
      throw new HttpError(400, `${f} is required`);
    if (def.enums?.[f] && out[f] != null && !def.enums[f].includes(out[f])) throw new HttpError(400, `${f} must be one of: ${def.enums[f].join(', ')}`);
  }
  if (def.table === 'devices') {
    if (out.ip_address && !/^(\d{1,3}\.){3}\d{1,3}$/.test(out.ip_address) && !/^[0-9a-f]*:[0-9a-f:]+$/i.test(out.ip_address)) throw new HttpError(400, 'Invalid IP address');
    if (out.mac_address && !/^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(out.mac_address)) throw new HttpError(400, 'Invalid MAC address (use AA:BB:CC:DD:EE:FF)');
    if (out.mac_address) out.mac_address = out.mac_address.toUpperCase().replace(/-/g, ':');
  }
  return out;
}
const csvCell = (v) => { if (v == null) return ''; const s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function toCsv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n');
}
async function telegram(text) {
  const t = process.env.TELEGRAM_BOT_TOKEN, c = process.env.TELEGRAM_CHAT_ID;
  if (!t || !c) return;
  try { await fetch(`https://api.telegram.org/bot${t}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: c, text }) }); } catch (e) { console.error('telegram', e.message); }
}
async function notify(type, severity, title, message, device_id) {
  await query('insert into notifications(type,severity,title,message,device_id) values ($1,$2,$3,$4,$5)', [type, severity, title, message, device_id || null]);
}
function pgError(e) {
  if (e.code === '23505') return new HttpError(409, 'A record with the same unique value already exists');
  if (e.code === '23503') return new HttpError(409, 'Related record not found, or this record is still in use by other records');
  if (e.code === '23514' || e.code === '22P02') return new HttpError(400, 'Invalid value supplied');
  return e;
}

// ---------- auth ----------
api.post('/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) throw new HttpError(400, 'Username and password are required');
  const { rows } = await query('select * from users where lower(username)=lower($1)', [String(username)]);
  const u = rows[0];
  if (!u) { await audit(req, 'login_failed', 'auth', null, { reason: 'unknown user' }); throw new HttpError(401, 'Invalid username or password'); }
  if (!u.active) { await audit(req, 'login_blocked', 'auth', u.id, { reason: 'inactive' }); throw new HttpError(403, 'Account is deactivated'); }
  if (u.locked_until && new Date(u.locked_until) > new Date()) throw new HttpError(423, 'Account temporarily locked. Try again later or ask an administrator to unlock it.');
  if (!(await bcrypt.compare(String(password), u.password_hash))) {
    const n = u.failed_logins + 1;
    await query('update users set failed_logins=$1, locked_until=$2 where id=$3', [n, n >= 5 ? new Date(Date.now() + 15 * 60000) : null, u.id]);
    await audit(req, 'login_failed', 'auth', u.id, { attempts: n });
    if (n >= 5) await notify('login', 'warning', 'Account locked', `User ${u.username} locked after 5 failed logins`);
    throw new HttpError(401, 'Invalid username or password');
  }
  await query('update users set failed_logins=0, locked_until=null, last_login=now() where id=$1', [u.id]);
  req.user = u; await audit(req, 'login', 'auth', u.id);
  res.json({ token: sign(u), user: await publicUser(u) });
}));
const publicUser = async (u) => ({ id: u.id, username: u.username, full_name: u.full_name, email: u.email, role: u.role, department_id: u.department_id, admin_access: await hasAdminAccess(u.email) });

// ---------- Google sign-in ----------
// The browser sends the Google ID token ("credential"); we verify it with Google and match the verified e-mail to a user.
async function verifyGoogle(credential) {
  const cid = process.env.GOOGLE_CLIENT_ID;
  if (!cid) throw new HttpError(503, 'Google sign-in is not configured (GOOGLE_CLIENT_ID missing)');
  if (!credential || typeof credential !== 'string' || credential.length > 4096) throw new HttpError(400, 'Missing Google credential');
  let p;
  try {
    const r = await fetch((process.env.GOOGLE_TOKENINFO_URL || 'https://oauth2.googleapis.com/tokeninfo') + '?id_token=' + encodeURIComponent(credential));
    p = r.ok ? await r.json() : null;
  } catch (e) { throw new HttpError(502, 'Could not reach Google to verify the sign-in'); }
  const okIss = p && ['accounts.google.com', 'https://accounts.google.com'].includes(p.iss);
  if (!p || p.aud !== cid || !okIss || String(p.email_verified) !== 'true' || !p.email || Number(p.exp) * 1000 < Date.now())
    throw new HttpError(401, 'Google sign-in failed');
  return p;
}
api.post('/auth/google', wrap(async (req, res) => {
  const g = await verifyGoogle(req.body?.credential);
  const email = String(g.email).toLowerCase();
  let { rows } = await query('select * from users where lower(email)=$1 order by active desc, id limit 1', [email]);
  let u = rows[0];
  if (!u) {
    const { rows: al } = await query('select is_primary from admin_emails where lower(email)=$1', [email]);
    if (!al[0]) { await audit(req, 'login_failed', 'auth', null, { reason: 'google account not registered', email }); throw new HttpError(403, 'This Google account is not registered. Ask an administrator to add your e-mail.'); }
    // Allow-listed e-mail with no account yet: create it (primary e-mail = Super Admin, others = Administrator).
    let base = email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 30) || 'admin', name = base;
    for (let i = 2; (await query('select 1 from users where lower(username)=lower($1)', [name])).rows.length; i++) name = base + i;
    const pw = await bcrypt.hash(require('crypto').randomBytes(24).toString('hex'), 10);
    u = (await query("insert into users(username, full_name, email, password_hash, role) values ($1,$2,$3,$4,$5) returning *", [name, String(g.name || email).slice(0, 100), email, pw, al[0].is_primary ? 'super_admin' : 'administrator'])).rows[0];
    req.user = u; await audit(req, 'create', 'users', u.id, { username: name, via: 'google', role: u.role });
  }
  if (!u.active) { await audit(req, 'login_blocked', 'auth', u.id, { reason: 'inactive', via: 'google' }); throw new HttpError(403, 'Account is deactivated'); }
  await query('update users set failed_logins=0, locked_until=null, last_login=now() where id=$1', [u.id]);
  req.user = u; await audit(req, 'login', 'auth', u.id, { via: 'google' });
  res.json({ token: sign(u), user: await publicUser(u) });
}));
api.get('/auth/me', requireAuth, (req, res) => res.json({ user: req.user }));
api.post('/auth/logout', requireAuth, wrap(async (req, res) => { await audit(req, 'logout', 'auth', req.user.id); res.json({ ok: true }); }));
api.post('/auth/change-password', requireAuth, wrap(async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!new_password || String(new_password).length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
  const { rows } = await query('select password_hash from users where id=$1', [req.user.id]);
  if (!(await bcrypt.compare(String(current_password || ''), rows[0].password_hash))) throw new HttpError(401, 'Current password is incorrect');
  await query('update users set password_hash=$1 where id=$2', [await bcrypt.hash(String(new_password), 10), req.user.id]);
  await audit(req, 'password_change', 'users', req.user.id); res.json({ ok: true });
}));

// public settings (system name / logo) so the login page can brand itself
api.get('/public-settings', wrap(async (req, res) => {
  const { rows } = await query("select key, value from settings where key in ('system')");
  res.json({ ...Object.fromEntries(rows.map((r) => [r.key, r.value])), googleClientId: process.env.GOOGLE_CLIENT_ID || null });
}));

// ---------- agent (on-site monitor) ----------
const agentAuth = (req, res, next) => {
  if (!process.env.AGENT_KEY || req.headers['x-agent-key'] !== process.env.AGENT_KEY) return res.status(401).json({ error: 'Invalid agent key' });
  next();
};
api.get('/agent/targets', agentAuth, wrap(async (req, res) => {
  const { rows } = await query("select id, name, asset_id, ip_address from devices where ip_address is not null and ip_address<>'' and status<>'maintenance'");
  res.json({ targets: rows });
}));
api.post('/agent/report', agentAuth, wrap(async (req, res) => {
  const results = Array.isArray(req.body?.results) ? req.body.results.slice(0, 2000) : [];
  const threshold = 2; // consecutive failed checks before a device is declared offline
  let changed = 0;
  for (const r of results) {
    const { rows } = await query('select id, name, asset_id, status, category, offline_count from devices where id=$1', [parseInt(r.id, 10)]);
    const d = rows[0]; if (!d || d.status === 'maintenance') continue;
    if (r.online) {
      await query("update devices set last_seen=now(), offline_count=0, status='online' where id=$1", [d.id]);
      if (d.status === 'offline') {
        changed++;
        const kind = ['router', 'switch', 'access_point', 'server'].includes(d.category) ? 'network' : 'device';
        await query('insert into activity(kind, device_id, message) values ($1,$2,$3)', [kind, d.id, `${d.name} is back online${r.latency_ms ? ` (${Math.round(r.latency_ms)} ms)` : ''}`]);
        await notify('device', 'info', `${d.name} back online`, `Asset ${d.asset_id} is reachable again`, d.id);
        await telegram(`IT CONTROL SYSTEM\nDEVICE BACK ONLINE\n${d.name} (${d.asset_id})`);
      }
    } else {
      const n = d.offline_count + 1;
      if (n >= threshold && d.status !== 'offline') {
        changed++;
        await query("update devices set offline_count=$1, status='offline' where id=$2", [n, d.id]);
        const net = ['router', 'switch', 'access_point', 'server'].includes(d.category);
        await query('insert into activity(kind, device_id, message) values ($1,$2,$3)', [net ? 'network' : 'device', d.id, `${d.name} stopped responding after ${n} checks`]);
        await notify(net ? 'network' : 'device', net ? 'critical' : 'warning', `${d.name} is offline`, `Asset ${d.asset_id} did not reply to ${n} consecutive checks`, d.id);
        await telegram(`IT CONTROL SYSTEM\nDEVICE OFFLINE\n${d.name} (${d.asset_id})`);
      } else await query('update devices set offline_count=$1 where id=$2', [n, d.id]);
    }
  }
  res.json({ processed: results.length, changed });
}));

// Vercel cron: housekeeping (warranty reminders, stale devices)
api.get('/cron/offline-check', wrap(async (req, res) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'unauthorized' });
  const { rows } = await query(`select id, name, asset_id, warranty_until from devices where warranty_until between current_date and current_date + 30
    and not exists (select 1 from notifications n where n.device_id=devices.id and n.title like 'Warranty expiring%' and n.created_at > now() - interval '30 days')`);
  for (const d of rows) await notify('device', 'warning', `Warranty expiring: ${d.name}`, `Asset ${d.asset_id} warranty ends ${new Date(d.warranty_until).toISOString().slice(0, 10)}`, d.id);
  res.json({ warrantyNotices: rows.length });
}));

// everything below needs a logged in user
api.use(requireAuth);

// ---------- dashboard ----------
api.get('/dashboard', wrap(async (req, res) => {
  const scoped = LEVEL[req.user.role] < 3;
  const dep = scoped ? req.user.department_id || -1 : null;
  const w = scoped ? 'where department_id=' + parseInt(dep, 10) : '';
  const [dc, dv, byCat, maint, unread, netAct, devAct, depts, timeline, netDev] = await Promise.all([
    query('select count(*)::int c from departments'),
    query(`select count(*)::int total, count(*) filter (where status='online')::int online, count(*) filter (where status='offline')::int offline,
      count(*) filter (where status='unknown')::int unknown, count(*) filter (where status='maintenance')::int maintenance from devices ${w}`),
    query(`select category, count(*)::int c from devices ${w} group by category order by c desc`),
    query("select count(*)::int c from maintenance where status in ('pending','in_progress')" + (scoped ? ' and department_id=' + parseInt(dep, 10) : '')),
    LEVEL[req.user.role] >= 3 ? query('select count(*)::int c from notifications where is_read=false') : { rows: [{ c: 0 }] },
    query("select a.*, d.name device_name from activity a left join devices d on d.id=a.device_id where a.kind='network' order by a.created_at desc limit 8"),
    query("select a.*, d.name device_name from activity a left join devices d on d.id=a.device_id where a.kind='device' order by a.created_at desc limit 8"),
    query(`select d.id, d.name, count(v.id)::int devices, count(v.id) filter (where v.status='online')::int online, count(v.id) filter (where v.status='offline')::int offline
      from departments d left join devices v on v.department_id=d.id ${scoped ? 'where d.id=' + parseInt(dep, 10) : ''} group by d.id order by d.name`),
    LEVEL[req.user.role] >= 3 ? query(`select date_trunc('hour', created_at) h, severity, count(*)::int c from notifications where created_at > now() - interval '24 hours' group by 1,2 order by 1`) : { rows: [] },
    query("select count(*)::int total, count(*) filter (where status='online')::int online from devices where category in ('router','switch','access_point','server')"),
  ]);
  const nn = netDev.rows[0];
  res.json({
    departments: dc.rows[0].c, devices: dv.rows[0], byCategory: byCat.rows, activeMaintenance: maint.rows[0].c, unresolvedNotifications: unread.rows[0].c,
    network: { total: nn.total, online: nn.online, status: nn.total === 0 ? 'unknown' : nn.online === nn.total ? 'healthy' : nn.online / nn.total >= 0.8 ? 'degraded' : 'critical' },
    networkActivity: netAct.rows, deviceActivity: devAct.rows, departmentStatus: depts.rows, timeline: timeline.rows,
  });
}));

// ---------- generic CRUD ----------
function buildList(def, req) {
  const a = def.alias ? def.alias + '.' : '';
  const where = [], params = [];
  if (def.scopeDept && LEVEL[req.user.role] < 3) {
    params.push(req.user.department_id || -1);
    where.push(`${a}department_id=$${params.length}`);
  }
  for (const f of def.filters || []) {
    if (req.query[f] !== undefined && req.query[f] !== '') {
      params.push(req.query[f]); where.push(`${a}${f}::text=$${params.length}::text`);
    }
  }
  if (req.query.q) {
    params.push('%' + String(req.query.q).trim() + '%');
    where.push('(' + def.search.map((c) => `${a}${c}::text ilike $${params.length}`).join(' or ') + ')');
  }
  const base = def.select || `select * from ${def.table}`;
  return { base, where: where.length ? ' where ' + where.join(' and ') : '', params };
}
for (const [name, def] of Object.entries(R)) {
  const r = express.Router();
  const readGuard = requireRole(def.read);
  r.get('/', readGuard, wrap(async (req, res) => {
    const { base, where, params } = buildList(def, req);
    const limit = Math.min(parseInt(req.query.limit, 10) || 500, 2000), offset = parseInt(req.query.offset, 10) || 0;
    const sql = `${base}${where} order by ${def.order || 'id'}`;
    const [rows, total] = await Promise.all([
      query(`${sql} limit ${limit} offset ${offset}`, params),
      query(`select count(*)::int c from (${base}${where}) t`, params),
    ]);
    res.json({ rows: rows.rows, total: total.rows[0].c });
  }));
  r.get('/export.csv', readGuard, wrap(async (req, res) => {
    const { base, where, params } = buildList(def, req);
    const { rows } = await query(`${base}${where} order by ${def.order || 'id'}`, params);
    await audit(req, 'export', name, null, { rows: rows.length });
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.csv"` }).send('\ufeff' + toCsv(rows));
  }));
  r.get('/:id(\\d+)', readGuard, wrap(async (req, res) => {
    const { base, params } = buildList(def, req);
    params.push(req.params.id);
    const a = def.alias ? def.alias + '.' : '';
    const extra = buildList(def, req).where;
    const sql = `${base}${extra ? extra + ' and' : ' where'} ${a}id=$${params.length}`;
    const { rows } = await query(sql, params);
    if (!rows[0]) throw new HttpError(404, 'Not found');
    res.json(rows[0]);
  }));
  r.post('/', requireRole(def.createRole || def.write), wrap(async (req, res) => {
    const data = validate(def, req.body || {}, true);
    if (def.ownCreate && LEVEL[req.user.role] < 3) { // normal users / dept managers only submit requests
      data.status = 'pending'; data.technician_id = null; data.completed_date = null; data.repair_notes = null; data.document_id = null;
      data.department_id = req.user.department_id || null;
    }
    if (name === 'maintenance') data.requested_by = req.user.id;
    const keys = Object.keys(data);
    if (!keys.length) throw new HttpError(400, 'No data supplied');
    let row;
    try {
      ({ rows: [row] } = await query(`insert into ${def.table} (${keys.join(',')}) values (${keys.map((_, i) => '$' + (i + 1)).join(',')}) returning *`, keys.map((k) => data[k])));
    } catch (e) { throw pgError(e); }
    await audit(req, 'create', name, row.id, { values: data });
    if (name === 'devices') await query('insert into activity(kind, device_id, message) values ($1,$2,$3)', ['device', row.id, `${row.name} registered`]);
    if (name === 'maintenance') await notify('maintenance', row.priority === 'critical' ? 'critical' : 'info', `New maintenance request: ${row.title}`, `Priority ${row.priority}`, row.device_id);
    res.status(201).json(row);
  }));
  r.put('/:id(\\d+)', wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    let allowed = LEVEL[req.user.role] >= LEVEL[def.write];
    let body = req.body || {};
    if (name === 'departments' && !allowed && req.user.role === 'dept_manager') { // managers edit only their own department's descriptive fields
      const { rows } = await query('select manager_id from departments where id=$1', [id]);
      if (rows[0]?.manager_id === req.user.id) { allowed = true; body = { description: body.description, employees: body.employees, location: body.location }; }
    }
    if (!allowed) throw new HttpError(403, 'Insufficient permissions');
    const { rows: oldRows } = await query(`select * from ${def.table} where id=$1`, [id]);
    if (!oldRows[0]) throw new HttpError(404, 'Not found');
    const data = validate(def, body, false);
    for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
    const keys = Object.keys(data);
    if (!keys.length) throw new HttpError(400, 'No data supplied');
    if (name === 'maintenance' && data.status === 'completed' && !data.completed_date && !oldRows[0].completed_date) { data.completed_date = new Date().toISOString().slice(0, 10); keys.push('completed_date'); }
    let row;
    try {
      ({ rows: [row] } = await query(`update ${def.table} set ${keys.map((k, i) => `${k}=$${i + 1}`).join(',')} where id=$${keys.length + 1} returning *`, [...keys.map((k) => data[k]), id]));
    } catch (e) { throw pgError(e); }
    const changes = {};
    const norm = (v) => (v instanceof Date ? v.toISOString() : v);
    for (const k of keys) { const a = norm(oldRows[0][k]), b = norm(row[k]); if (String(a ?? '') !== String(b ?? '')) changes[k] = { from: a ?? null, to: b ?? null }; }
    if (Object.keys(changes).length) {
      await audit(req, 'update', name, id, { changes });
      if (name === 'devices' && changes.status) await query('insert into activity(kind, device_id, message) values ($1,$2,$3)', ['device', id, `${row.name} status changed to ${row.status}`]);
      if (name === 'maintenance' && changes.status) await notify('maintenance', 'info', `Maintenance ${row.status.replace('_', ' ')}: ${row.title}`, null, row.device_id);
    }
    res.json(row);
  }));
  r.delete('/:id(\\d+)', requireRole(def.write), wrap(async (req, res) => {
    let rows;
    try { ({ rows } = await query(`delete from ${def.table} where id=$1 returning *`, [req.params.id])); } catch (e) { throw pgError(e); }
    if (!rows[0]) throw new HttpError(404, 'Not found');
    await audit(req, 'delete', name, req.params.id, { deleted: rows[0] });
    res.json({ ok: true });
  }));
  api.use('/' + name.replace('_', '-'), r);
  if (name.includes('_')) api.use('/' + name, r);
}
api.post('/notifications-actions/read-all', requireRole('it_staff'), wrap(async (req, res) => {
  await query('update notifications set is_read=true where is_read=false'); await audit(req, 'update', 'notifications', null, { action: 'mark all read' }); res.json({ ok: true });
}));
api.post('/notifications-actions/delete-read', requireRole('administrator'), wrap(async (req, res) => {
  const { rowCount } = await query('delete from notifications where is_read=true'); await audit(req, 'delete', 'notifications', null, { deleted_read: rowCount }); res.json({ deleted: rowCount });
}));

// ---------- users (administrator+) ----------
const USER_COLS = 'id, username, full_name, email, role, department_id, active, failed_logins, locked_until, last_login, created_at';
const ROLES = ['super_admin', 'administrator', 'it_staff', 'dept_manager', 'user'];
const canManage = (actor, targetRole) => actor.role === 'super_admin' || LEVEL[targetRole] < LEVEL[actor.role];
api.get('/users', requireAdminAccess(), wrap(async (req, res) => {
  const { rows } = await query(`select ${USER_COLS.split(', ').map((c) => 'u.' + c).join(', ')}, d.name as department_name from users u left join departments d on d.id=u.department_id order by u.username`);
  res.json({ rows, total: rows.length });
}));
api.get('/users/lookup', requireRole('it_staff'), wrap(async (req, res) => {
  const { rows } = await query("select id, full_name, role from users where active order by full_name"); res.json({ rows });
}));
api.post('/users', requireAdminAccess(), wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.username || !/^[a-zA-Z0-9._-]{3,40}$/.test(b.username)) throw new HttpError(400, 'Username must be 3-40 letters, digits, . _ -');
  if (!b.full_name) throw new HttpError(400, 'Full name is required');
  if (!b.password || String(b.password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  if (!ROLES.includes(b.role)) throw new HttpError(400, 'Invalid role');
  if (!canManage(req.user, b.role)) throw new HttpError(403, 'You cannot create a user with this role');
  try {
    const { rows } = await query(`insert into users(username, full_name, email, password_hash, role, department_id, active) values ($1,$2,$3,$4,$5,$6,$7) returning ${USER_COLS}`,
      [b.username, b.full_name, b.email || null, await bcrypt.hash(String(b.password), 10), b.role, b.department_id || null, b.active !== false]);
    await audit(req, 'create', 'users', rows[0].id, { username: b.username, role: b.role }); res.status(201).json(rows[0]);
  } catch (e) { throw pgError(e); }
}));
api.put('/users/:id(\\d+)', requireAdminAccess(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10), b = req.body || {};
  const { rows: cur } = await query('select * from users where id=$1', [id]);
  if (!cur[0]) throw new HttpError(404, 'Not found');
  if (!canManage(req.user, cur[0].role) && cur[0].id !== req.user.id) throw new HttpError(403, 'You cannot modify this user');
  const sets = {}, changes = {};
  for (const f of ['full_name', 'email', 'department_id']) if (f in b) sets[f] = b[f] === '' ? null : b[f];
  if ('role' in b) {
    if (!ROLES.includes(b.role)) throw new HttpError(400, 'Invalid role');
    if (!canManage(req.user, b.role)) throw new HttpError(403, 'You cannot assign this role');
    if (id === req.user.id && b.role !== req.user.role) throw new HttpError(400, 'You cannot change your own role');
    sets.role = b.role;
  }
  if ('active' in b) { if (id === req.user.id && !b.active) throw new HttpError(400, 'You cannot deactivate yourself'); sets.active = !!b.active; }
  const keys = Object.keys(sets); if (!keys.length) throw new HttpError(400, 'No data supplied');
  for (const k of keys) if (String(cur[0][k] ?? '') !== String(sets[k] ?? '')) changes[k] = { from: cur[0][k], to: sets[k] };
  try {
    const { rows } = await query(`update users set ${keys.map((k, i) => `${k}=$${i + 1}`).join(',')} where id=$${keys.length + 1} returning ${USER_COLS}`, [...keys.map((k) => sets[k]), id]);
    await audit(req, 'update', 'users', id, { changes }); res.json(rows[0]);
  } catch (e) { throw pgError(e); }
}));
api.post('/users/:id(\\d+)/reset-password', requireAdminAccess(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { rows } = await query('select role from users where id=$1', [id]);
  if (!rows[0]) throw new HttpError(404, 'Not found');
  if (!canManage(req.user, rows[0].role) && id !== req.user.id) throw new HttpError(403, 'You cannot modify this user');
  const pw = req.body?.password;
  if (!pw || String(pw).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  await query('update users set password_hash=$1, failed_logins=0, locked_until=null where id=$2', [await bcrypt.hash(String(pw), 10), id]);
  await audit(req, 'password_reset', 'users', id); res.json({ ok: true });
}));
api.post('/users/:id(\\d+)/unlock', requireAdminAccess(), wrap(async (req, res) => {
  await query('update users set failed_logins=0, locked_until=null where id=$1', [req.params.id]); await audit(req, 'unlock', 'users', req.params.id); res.json({ ok: true });
}));
api.delete('/users/:id(\\d+)', requireAdminAccess(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.user.id) throw new HttpError(400, 'You cannot delete yourself');
  const { rows } = await query('select role, username from users where id=$1', [id]);
  if (!rows[0]) throw new HttpError(404, 'Not found');
  if (!canManage(req.user, rows[0].role)) throw new HttpError(403, 'You cannot delete this user');
  try { await query('delete from users where id=$1', [id]); } catch (e) { throw pgError(e); }
  await audit(req, 'delete', 'users', id, { username: rows[0].username }); res.json({ ok: true });
}));
api.get('/login-control', requireAdminAccess(), wrap(async (req, res) => {
  const [users, events] = await Promise.all([
    query(`select ${USER_COLS} from users order by last_login desc nulls last`),
    query("select * from logs where action in ('login','logout','login_failed','login_blocked','unlock','password_reset','password_change') order by created_at desc limit 200"),
  ]);
  res.json({ users: users.rows, events: events.rows });
}));

// ---------- logs ----------
function logQuery(req) {
  const where = [], params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (req.query.q) add("(username ilike ? or action ilike ? or entity ilike ? or details::text ilike ?)".replace(/\?/g, '$' + (params.length + 1)), '%' + req.query.q + '%');
  if (req.query.action) add('action = ?', req.query.action);
  if (req.query.entity) add('entity = ?', req.query.entity);
  if (req.query.from) add('created_at >= ?', req.query.from);
  if (req.query.to) add("created_at < (?::date + 1)", req.query.to);
  return { where: where.length ? ' where ' + where.join(' and ') : '', params };
}
api.get('/logs', requireRole('it_staff'), wrap(async (req, res) => {
  const { where, params } = logQuery(req);
  const limit = Math.min(parseInt(req.query.limit, 10) || 200, 1000), offset = parseInt(req.query.offset, 10) || 0;
  const [rows, total] = await Promise.all([
    query(`select * from logs${where} order by created_at desc limit ${limit} offset ${offset}`, params),
    query(`select count(*)::int c from logs${where}`, params)]);
  res.json({ rows: rows.rows, total: total.rows[0].c });
}));
api.get('/logs/export.csv', requireRole('it_staff'), wrap(async (req, res) => {
  const { where, params } = logQuery(req);
  const { rows } = await query(`select id, created_at, username, action, entity, entity_id, details, ip from logs${where} order by created_at desc limit 50000`, params);
  await audit(req, 'export', 'logs', null, { rows: rows.length });
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="logs.csv"' }).send('\ufeff' + toCsv(rows));
}));

// ---------- activity / network ----------
api.get('/activity', requireRole('it_staff'), wrap(async (req, res) => {
  const params = [], w = [];
  if (req.query.kind) { params.push(req.query.kind); w.push(`a.kind=$${params.length}`); }
  const { rows } = await query(`select a.*, d.name device_name from activity a left join devices d on d.id=a.device_id ${w.length ? 'where ' + w.join(' and ') : ''} order by a.created_at desc limit 200`, params);
  res.json({ rows });
}));
api.get('/network/overview', requireRole('user'), wrap(async (req, res) => {
  const [devs, rec, act] = await Promise.all([
    query("select id, name, asset_id, category, ip_address, mac_address, status, uplink_id, department_id, last_seen from devices order by category, name"),
    query('select kind, count(*)::int c from network_records group by kind'),
    query("select a.*, d.name device_name from activity a left join devices d on d.id=a.device_id where a.kind='network' order by a.created_at desc limit 30"),
  ]);
  const nodes = devs.rows, links = nodes.filter((d) => d.uplink_id).map((d) => ({ from: d.uplink_id, to: d.id }));
  const subnets = {};
  for (const d of nodes) { if (!d.ip_address) continue; const s = d.ip_address.split('.').slice(0, 3).join('.') + '.0/24'; (subnets[s] ||= { subnet: s, total: 0, online: 0 }).total++; if (d.status === 'online') subnets[s].online++; }
  res.json({ nodes, links, subnets: Object.values(subnets), records: rec.rows, activity: act.rows });
}));

// ---------- files ----------
api.post('/files', wrap(async (req, res) => {
  const { name, mime, data } = req.body || {};
  if (!name || !data) throw new HttpError(400, 'name and data (base64) are required');
  const buf = Buffer.from(String(data), 'base64');
  if (buf.length > 3 * 1024 * 1024) throw new HttpError(413, 'File too large (max 3 MB)');
  const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
  if (!allowed.includes(mime)) throw new HttpError(400, 'Unsupported file type');
  const { rows } = await query('insert into files(name, mime, size, data, uploaded_by) values ($1,$2,$3,$4,$5) returning id, name, mime, size', [String(name).slice(0, 200), mime, buf.length, buf, req.user.id]);
  await audit(req, 'upload', 'files', rows[0].id, { name }); res.status(201).json(rows[0]);
}));
api.get('/files/:id(\\d+)', wrap(async (req, res) => {
  const { rows } = await query('select * from files where id=$1', [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Not found');
  res.set({ 'Content-Type': rows[0].mime || 'application/octet-stream', 'Content-Disposition': `attachment; filename="${encodeURIComponent(rows[0].name)}"` }).send(rows[0].data);
}));

// ---------- settings ----------
api.get('/settings', wrap(async (req, res) => {
  const { rows } = await query('select key, value from settings'); res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}));
api.put('/settings/:key', requireAdminAccess(), wrap(async (req, res) => {
  const key = req.params.key;
  if (!/^[a-z_]{2,40}$/.test(key)) throw new HttpError(400, 'Invalid key');
  if (JSON.stringify(req.body?.value ?? null).length > 600000) throw new HttpError(413, 'Value too large');
  await query('insert into settings(key, value) values ($1,$2) on conflict (key) do update set value=excluded.value', [key, JSON.stringify(req.body?.value ?? null)]);
  await audit(req, 'update', 'settings', key, key === 'system' ? { name: req.body?.value?.name } : { value: req.body?.value }); res.json({ ok: true });
}));

// ---------- operations ----------
api.post('/operations/bulk-status', requireRole('it_staff'), wrap(async (req, res) => {
  const { ids, status } = req.body || {};
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000) throw new HttpError(400, 'ids required');
  if (!['online', 'offline', 'unknown', 'maintenance'].includes(status)) throw new HttpError(400, 'Invalid status');
  const { rowCount } = await query('update devices set status=$1 where id = any($2::int[])', [status, ids.map((i) => parseInt(i, 10))]);
  await audit(req, 'bulk_status', 'devices', null, { ids, status }); res.json({ updated: rowCount });
}));
api.post('/operations/bulk-delete', requireRole('administrator'), wrap(async (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000) throw new HttpError(400, 'ids required');
  const { rowCount } = await query('delete from devices where id = any($1::int[])', [ids.map((i) => parseInt(i, 10))]);
  await audit(req, 'bulk_delete', 'devices', null, { ids }); res.json({ deleted: rowCount });
}));
api.post('/operations/broadcast', requireRole('administrator'), wrap(async (req, res) => {
  const { title, message, severity } = req.body || {};
  if (!title) throw new HttpError(400, 'title required');
  await notify('system', ['info', 'warning', 'critical'].includes(severity) ? severity : 'info', title, message || null);
  await telegram(`IT CONTROL SYSTEM\n${title}\n${message || ''}`);
  await audit(req, 'broadcast', 'notifications', null, { title }); res.json({ ok: true });
}));

// ---------- Admin Dashboard access list (super admin) ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
api.get('/admin/access-emails', requireAdminAccess('super_admin'), wrap(async (req, res) => {
  const { rows } = await query(`select a.id, a.email, a.is_primary, a.created_by, a.created_at, u.username, u.role, u.active
    from admin_emails a left join users u on lower(u.email)=lower(a.email) order by a.is_primary desc, a.created_at`);
  res.json({ rows });
}));
api.post('/admin/access-emails', requireAdminAccess('super_admin'), wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 200) throw new HttpError(400, 'Enter a valid e-mail address');
  try {
    const { rows } = await query('insert into admin_emails(email, created_by) values ($1,$2) returning id, email, is_primary, created_at', [email, req.user.username]);
    await audit(req, 'create', 'admin_emails', rows[0].id, { email }); res.status(201).json(rows[0]);
  } catch (e) { throw pgError(e); }
}));
api.delete('/admin/access-emails/:id(\\d+)', requireAdminAccess('super_admin'), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { rows } = await query('select * from admin_emails where id=$1', [id]);
  if (!rows[0]) throw new HttpError(404, 'Not found');
  if (rows[0].is_primary) throw new HttpError(400, 'The primary admin e-mail cannot be removed');
  if (rows[0].email.toLowerCase() === String(req.user.email || '').toLowerCase()) throw new HttpError(400, 'You cannot remove your own access');
  await query('delete from admin_emails where id=$1', [id]);
  await audit(req, 'delete', 'admin_emails', id, { email: rows[0].email }); res.json({ ok: true });
}));

// ---------- backup / restore (super admin) ----------
const BACKUP_TABLES = ['buildings', 'users', 'departments', 'employees', 'devices', 'maintenance', 'notifications', 'network_records', 'services', 'settings'];
api.get('/admin/backup', requireAdminAccess('super_admin'), wrap(async (req, res) => {
  const out = { version: 1, created_at: new Date().toISOString(), tables: {} };
  for (const t of BACKUP_TABLES) out.tables[t] = (await query(`select * from ${t}`)).rows;
  await audit(req, 'backup', 'system', null, { counts: Object.fromEntries(BACKUP_TABLES.map((t) => [t, out.tables[t].length])) });
  res.set({ 'Content-Disposition': `attachment; filename="itcs-backup-${new Date().toISOString().slice(0, 10)}.json"` }).json(out);
}));
api.post('/admin/restore', requireAdminAccess('super_admin'), wrap(async (req, res) => {
  const b = req.body;
  if (!b?.tables || b.version !== 1) throw new HttpError(400, 'Invalid backup file');
  if (!(b.tables.users || []).some((u) => u.role === 'super_admin' && u.active)) throw new HttpError(400, 'Backup must contain an active super admin');
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await client.query('update maintenance set document_id=null');
    for (const t of [...BACKUP_TABLES].reverse()) await client.query(`delete from ${t}`);
    for (const t of BACKUP_TABLES) {
      let rows = b.tables[t] || [];
      if (t === 'users' || t === 'departments' || t === 'devices') rows = rows.map((r) => ({ ...r })); // FK cycles handled by deferring cyclic columns
      const cyc = { users: ['department_id'], departments: [], devices: ['uplink_id'] }[t] || [];
      const later = [];
      for (const r of rows) {
        const rec = { ...r }; const defer = {};
        if (t === 'maintenance' && rec.document_id != null && !(await client.query('select 1 from files where id=$1', [rec.document_id])).rows.length) rec.document_id = null;
        for (const c of cyc) { if (rec[c] != null) defer[c] = rec[c]; rec[c] = null; }
        const keys = Object.keys(rec).filter((k) => /^[a-z_]+$/.test(k));
        await client.query(`insert into ${t} (${keys.join(',')}) values (${keys.map((_, i) => '$' + (i + 1)).join(',')})`, keys.map((k) => (rec[k] && typeof rec[k] === 'object' && !(rec[k] instanceof Date) ? JSON.stringify(rec[k]) : rec[k])));
        if (Object.keys(defer).length) later.push([rec.id ?? r.id, defer]);
      }
      b.__later = b.__later || {}; b.__later[t] = later;
    }
    for (const [t, later] of Object.entries(b.__later)) for (const [id, defer] of later)
      for (const [c, v] of Object.entries(defer)) await client.query(`update ${t} set ${c}=$1 where id=$2`, [v, id]);
    for (const t of BACKUP_TABLES.filter((x) => x !== 'settings')) await client.query(`select setval(pg_get_serial_sequence('${t}','id'), greatest(coalesce((select max(id) from ${t}),0),1))`);
    await client.query('commit');
  } catch (e) { await client.query('rollback'); throw new HttpError(400, 'Restore failed: ' + e.message); } finally { client.release(); }
  await audit(req, 'restore', 'system', null, null); res.json({ ok: true });
}));

api.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use('/api', api);
app.use((err, req, res, next) => { // eslint-disable-line
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
});
module.exports = app;
