const jwt = require('jsonwebtoken');
const { query } = require('./db');

const LEVEL = { user: 1, dept_manager: 2, it_staff: 3, administrator: 4, super_admin: 5 };
const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return process.env.JWT_SECRET;
};
const sign = (u) => jwt.sign({ id: u.id, role: u.role }, secret(), { expiresIn: '8h' });

// Always re-load the user from the DB so deactivation / role changes apply immediately.
async function requireAuth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : req.query.token;
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    const payload = jwt.verify(token, secret());
    const { rows } = await query(
      `select id, username, full_name, email, role, department_id, active,
         exists(select 1 from admin_emails a where lower(a.email)=lower(users.email)) as admin_access from users where id=$1`, [payload.id]);
    const u = rows[0];
    if (!u || !u.active) return res.status(401).json({ error: 'Account disabled or not found' });
    req.user = u;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}
const requireRole = (min) => (req, res, next) => {
  if (!req.user || LEVEL[req.user.role] < LEVEL[min]) return res.status(403).json({ error: 'Insufficient permissions' });
  next();
};
// Admin Dashboard area: needs the role AND an e-mail on the allow-list (admin_emails).
const requireAdminAccess = (min = 'administrator') => (req, res, next) => {
  if (!req.user || LEVEL[req.user.role] < LEVEL[min] || !req.user.admin_access)
    return res.status(403).json({ error: 'Admin Dashboard access is limited to approved e-mail addresses' });
  next();
};
const hasAdminAccess = async (email) => !!email && (await query('select 1 from admin_emails where lower(email)=lower($1)', [email])).rows.length > 0;
async function audit(req, action, entity, entityId, details) {
  try {
    await query('insert into logs(user_id, username, action, entity, entity_id, details, ip) values ($1,$2,$3,$4,$5,$6,$7)', [
      req.user?.id || null, req.user?.username || req.body?.username || null, action, entity || null,
      entityId != null ? String(entityId) : null, details ? JSON.stringify(details) : null,
      (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0],
    ]);
  } catch (e) { console.error('audit failed', e.message); }
}
module.exports = { LEVEL, sign, requireAuth, requireRole, requireAdminAccess, hasAdminAccess, audit };
