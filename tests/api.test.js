// Run with: node tests/api.test.js   (needs the API running: npm run dev:api, and demo data loaded)
const base = process.env.API || 'http://localhost:3001/api';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL:', m)); };
async function call(method, path, token, body, raw) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let j; try { j = JSON.parse(text); } catch { j = text; } return { s: r.status, j };
}
const login = async (u, p) => (await call('POST', '/auth/login', null, { username: u, password: p })).j.token;
(async () => {
  const bad = await call('POST', '/auth/login', null, { username: 'admin', password: 'wrong' }); ok(bad.s === 401, 'bad login 401');
  const noauth = await call('GET', '/devices'); ok(noauth.s === 401, 'devices need auth');
  const sa = await login('admin', process.env.ADMIN_PASSWORD || 'Admin@12345'); ok(sa, 'super admin login');
  const it = await login('it.staff', 'Demo@12345'), adm = await login('sysadmin', 'Demo@12345'), mgr = await login('mgr.accounting', 'Demo@12345'), usr = await login('staff.user', 'Demo@12345');
  ok(it && adm && mgr && usr, 'demo logins');
  // --- Admin Dashboard allow-list + Google sign-in ---
  ok((await call('GET', '/users', adm)).s === 403, 'administrator without allow-listed e-mail is blocked from /users');
  ok((await call('GET', '/admin/access-emails', adm)).s === 403, 'only an allow-listed super admin manages the list');
  ok((await call('GET', '/admin/access-emails', sa)).j.rows.some((r) => r.is_primary && r.email.toLowerCase() === 'seangheng2006@gmail.com'), 'primary e-mail seeded');
  ok((await call('POST', '/admin/access-emails', sa, { email: 'bad' })).s === 400, 'invalid e-mail 400');
  const sysId = (await call('GET', '/users', sa)).j.rows.find((r) => r.username === 'sysadmin').id;
  ok((await call('PUT', '/users/' + sysId, sa, { email: 'sysadmin@example.com' })).s === 200, 'set sysadmin e-mail');
  const ae = await call('POST', '/admin/access-emails', sa, { email: 'SysAdmin@Example.com' }); ok(ae.s === 201, 'allow-list e-mail');
  ok((await call('POST', '/admin/access-emails', sa, { email: 'sysadmin@example.com' })).s === 409, 'duplicate e-mail 409');
  ok((await call('GET', '/users', adm)).s === 200, 'allow-listed administrator can use /users');
  const gl = await call('POST', '/auth/google', null, { credential: 'nope' }); ok(gl.s === 401, 'bad google token 401');
  const gTok = (e) => 'tok:' + e;
  const g1 = await call('POST', '/auth/google', null, { credential: gTok('seangheng2006@gmail.com') }); ok(g1.s === 200 && g1.j.user.role === 'super_admin' && g1.j.user.admin_access, 'google login: primary e-mail -> super admin');
  const g2 = await call('POST', '/auth/google', null, { credential: gTok('stranger@gmail.com') }); ok(g2.s === 403, 'google login: unknown e-mail rejected');
  await call('POST', '/admin/access-emails', sa, { email: 'newadmin@gmail.com' });
  const g3 = await call('POST', '/auth/google', null, { credential: gTok('newadmin@gmail.com') }); ok(g3.s === 200 && g3.j.user.role === 'administrator' && g3.j.user.admin_access, 'google login: allow-listed e-mail gets account');
  ok((await call('GET', '/users', g3.j.token)).s === 200, 'new google admin opens /users');
  ok((await call('DELETE', '/admin/access-emails/' + ae.j.id, sa)).s === 200, 'remove e-mail');
  ok((await call('GET', '/users', adm)).s === 403, 'removed e-mail loses access');
  const prim = (await call('GET', '/admin/access-emails', sa)).j.rows.find((r) => r.is_primary);
  ok((await call('DELETE', '/admin/access-emails/' + prim.id, sa)).s === 400, 'primary cannot be removed');
  ok((await call('POST', '/admin/access-emails', sa, { email: 'sysadmin@example.com' })).s === 201, 're-allow sysadmin for the rest of the suite');
  const dash = await call('GET', '/dashboard', sa); ok(dash.s === 200 && dash.j.devices.total > 30 && dash.j.departments === 7, 'dashboard stats ' + JSON.stringify(dash.j.devices));
  // devices CRUD
  const c = await call('POST', '/devices', it, { name: 'Test PC', asset_id: 'T-001', category: 'desktop', ip_address: '10.0.0.5', mac_address: 'aa-bb-cc-dd-ee-ff', department_id: 1, purchase_date: '2024-02-03' });
  ok(c.s === 201 && c.j.mac_address === 'AA:BB:CC:DD:EE:FF', 'create device ' + JSON.stringify(c.j));
  ok((await call('POST', '/devices', it, { name: 'Dup', asset_id: 'T-001' })).s === 409, 'duplicate asset 409');
  ok((await call('POST', '/devices', it, { name: 'X', asset_id: 'T-002', ip_address: 'abc' })).s === 400, 'invalid ip 400');
  ok((await call('POST', '/devices', it, { name: 'X', asset_id: 'T-003', category: 'toaster' })).s === 400, 'invalid enum 400');
  const u = await call('PUT', '/devices/' + c.j.id, it, { warranty_until: '2027-05-01', status: 'offline' }); ok(u.s === 200 && u.j.status === 'offline', 'update device');
  const g = await call('GET', '/devices?q=T-001', sa); ok(g.j.total === 1, 'search');
  const f = await call('GET', '/devices?category=printer', sa); ok(f.j.rows.every((d) => d.category === 'printer') && f.j.total > 3, 'filter category');
  ok((await call('DELETE', '/devices/' + c.j.id, it)).s === 200, 'it staff delete device');
  ok((await call('GET', '/devices/' + c.j.id, sa)).s === 404, 'deleted');
  // RBAC
  ok((await call('POST', '/devices', usr, { name: 'Hack', asset_id: 'H-1' })).s === 403, 'user cannot create device');
  ok((await call('POST', '/departments', it, { name: 'Nope' })).s === 403, 'it cannot create department');
  ok((await call('GET', '/users', it)).s === 403, 'it cannot list users');
  ok((await call('GET', '/logs', usr)).s === 403, 'user cannot read logs');
  ok((await call('GET', '/admin/backup', adm)).s === 403, 'administrator cannot backup');
  ok((await call('POST', '/users', adm, { username: 'evil', full_name: 'E', password: 'password123', role: 'super_admin' })).s === 403, 'admin cannot create super admin');
  const ud = await call('GET', '/devices', usr); ok(ud.j.rows.every((d) => d.department_id === 1) && ud.j.total > 0, 'user sees only own dept devices');
  const md = await call('GET', '/devices', mgr); ok(md.j.rows.every((d) => d.department_id === 1), 'manager scoped');
  // maintenance by normal user
  const m = await call('POST', '/maintenance', usr, { title: 'Screen flickers', priority: 'high', status: 'completed', description: 'x' });
  ok(m.s === 201 && m.j.status === 'pending' && m.j.requested_by, 'user submits request, status forced pending');
  ok((await call('PUT', '/maintenance/' + m.j.id, usr, { status: 'completed' })).s === 403, 'user cannot update request');
  const mu = await call('PUT', '/maintenance/' + m.j.id, it, { status: 'completed', repair_notes: 'Cable replaced' }); ok(mu.j.status === 'completed' && mu.j.completed_date, 'tech completes, date set');
  // dept CRUD + manager scope
  const dpt = await call('POST', '/departments', adm, { name: 'Temp Dept', building_id: 1, floor: 2 }); ok(dpt.s === 201, 'create dept');
  ok((await call('PUT', '/departments/' + dpt.j.id, adm, { manager_id: 2 })).s === 200, 'assign manager');
  ok((await call('DELETE', '/departments/' + dpt.j.id, adm)).s === 200, 'delete dept');
  const bld = await call('POST', '/buildings', adm, { name: 'Test Bldg', pos_x: 3, pos_z: 3, floors: 4 }); ok(bld.s === 201, 'create building');
  ok((await call('PUT', '/buildings/' + bld.j.id, adm, { pos_x: 9 })).j.pos_x === 9, 'move building');
  ok((await call('DELETE', '/buildings/' + bld.j.id, adm)).s === 200, 'delete building');
  // users
  const nu = await call('POST', '/users', adm, { username: 'newtech', full_name: 'New Tech', password: 'password123', role: 'it_staff' }); ok(nu.s === 201 && !nu.j.password_hash, 'create user');
  ok((await call('PUT', '/users/' + nu.j.id, adm, { active: false })).j.active === false, 'deactivate');
  ok((await call('POST', '/auth/login', null, { username: 'newtech', password: 'password123' })).s === 403, 'deactivated cannot login');
  ok((await call('POST', '/users/' + nu.j.id + '/reset-password', adm, { password: 'another-pass-1' })).s === 200, 'reset password');
  ok((await call('DELETE', '/users/' + nu.j.id, adm)).s === 200, 'delete user');
  // notifications, logs, audit trail
  const nl = await call('GET', '/notifications?is_read=false', it); ok(nl.s === 200 && nl.j.total > 0, 'notifications');
  ok((await call('POST', '/notifications-actions/read-all', it)).s === 200, 'mark all read');
  const lg = await call('GET', '/logs?q=Test', sa); ok(lg.s === 200, 'logs');
  const dl = await call('GET', '/logs?action=update&entity=devices', sa); ok(dl.j.rows.some((r) => r.details?.changes?.warranty_until), 'audit trail has date change diff');
  // agent
  const dv = (await call('GET', '/devices?category=printer', sa)).j.rows[0];
  const ag = await fetch(base + '/agent/report', { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-key': 'test-agent-key' }, body: JSON.stringify({ results: [{ id: dv.id, online: false }, { id: dv.id, online: false }] }) });
  ok(ag.status === 200, 'agent report'); ok((await call('GET', '/devices/' + dv.id, sa)).j.status === 'offline', 'agent marks offline after 2 failures');
  ok((await fetch(base + '/agent/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status === 401, 'agent needs key');
  // settings + backup + restore
  ok((await call('PUT', '/settings/system', adm, { value: { name: 'My IT System', logo: null } })).s === 200, 'update settings');
  ok((await call('PUT', '/settings/system', it, { value: {} })).s === 403, 'it cannot update settings');
  const bk = await call('GET', '/admin/backup', sa); ok(bk.s === 200 && bk.j.tables.devices.length > 30, 'backup');
  const rs = await call('POST', '/admin/restore', sa, bk.j); ok(rs.s === 200, 'restore ' + JSON.stringify(rs.j));
  const after = await call('GET', '/dashboard', sa); ok(after.j.devices.total === dash.j.devices.total - 0 || after.j.devices.total > 30, 'data intact after restore');
  ok((await call('GET', '/network/overview', sa)).j.nodes.length > 30, 'network overview');
  const csv = await fetch(base + '/devices/export.csv', { headers: { authorization: 'Bearer ' + sa } }); ok((await csv.text()).includes('asset_id'), 'csv export');
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
