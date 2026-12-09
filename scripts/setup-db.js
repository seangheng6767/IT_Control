// Creates tables, the first Super Admin and (optionally) demo data. Safe to re-run.
require('./load-env');
const fs = require('fs'), path = require('path');
const bcrypt = require('bcryptjs');
const { query, getPool } = require('../api/_lib/db');

async function main() {
  await query(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  console.log('Schema ready.');
  const username = process.env.ADMIN_USERNAME || 'admin', password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8) throw new Error('Set ADMIN_PASSWORD (min 8 chars) in the environment');
  const ex = await query('select id from users where username=$1', [username]);
  if (!ex.rows.length) {
    await query("insert into users(username, full_name, role, password_hash, email) values ($1,'Super Administrator','super_admin',$2,null)", [username, await bcrypt.hash(password, 10)]);
    console.log(`Super Admin created: ${username}`);
  } else console.log('Super Admin already exists - left unchanged.');
  // Admin Dashboard allow-list: the primary e-mail owns the Super Admin account and can add more e-mails in the app.
  const primary = (process.env.ADMIN_EMAIL || 'Seangheng2006@gmail.com').trim();
  await query('insert into admin_emails(email, is_primary) select $1, true where not exists (select 1 from admin_emails where lower(email)=lower($1))', [primary]);
  await query('update users set email=$1 where username=$2 and email is null', [primary, username]);
  console.log(`Admin Dashboard access: ${primary}`);
  await query(`insert into settings(key, value) values
    ('system', $1), ('dashboard', $2), ('preferences', $3), ('categories', $4)
    on conflict (key) do nothing`, [
    JSON.stringify({ name: 'IT Control System', subtitle: 'Workspace', logo: null, timezone: 'Asia/Phnom_Penh', contact: '' }),
    JSON.stringify({ cards: { departments: true, devices: true, online: true, offline: true, network: true, maintenance: true, notifications: true }, sections: { networkActivity: true, deviceActivity: true, departmentStatus: true, charts: true } }),
    JSON.stringify({ pingThreshold: 2, dateFormat: 'DD/MM/YYYY HH:mm' }),
    JSON.stringify(['desktop', 'laptop', 'printer', 'server', 'router', 'switch', 'access_point', 'cctv', 'other'])]);
  if (process.env.SEED_DEMO === 'true') await seed();
  console.log('Done.'); await getPool().end();
}

async function seed() {
  if ((await query('select count(*)::int c from departments')).rows[0].c > 0) return console.log('Data already present - demo seed skipped.');
  const b = {};
  const buildings = [['Main Office', 'A', -6, -4, 6, 5, 3, '#2563eb'], ['Academic Block', 'B', 4, -5, 7, 4, 3, '#0891b2'], ['Library', 'C', -5, 5, 5, 5, 2, '#7c3aed'], ['IT Center', 'D', 6, 4, 5, 5, 2, '#059669'], ['Admin Annex', 'E', 0, 0, 3.5, 3.5, 1, '#d97706']];
  for (const [n, c, x, z, w, d, f, col] of buildings) b[c] = (await query('insert into buildings(name, code, pos_x, pos_z, width, depth, floors, color) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id', [n, c, x, z, w, d, f, col])).rows[0].id;
  const pw = await bcrypt.hash('Demo@12345', 10);
  const users = [['it.staff', 'Sok Dara (IT Staff)', 'it_staff'], ['sysadmin', 'Chan Vannak (Administrator)', 'administrator'], ['mgr.accounting', 'Heng Sreyneang (Accounting Manager)', 'dept_manager'], ['staff.user', 'Kim Sophea (User)', 'user']];
  const uid = {};
  for (const [u, n, r] of users) uid[u] = (await query('insert into users(username, full_name, role, password_hash) values ($1,$2,$3,$4) returning id', [u, n, r, pw])).rows[0].id;
  const depts = [['Accounting', 'ACC', 'A', 1, 'mgr.accounting'], ['Registrar', 'REG', 'A', 2, null], ['Human Resources', 'HR', 'A', 3, null], ['IT Department', 'IT', 'D', 1, 'it.staff'], ['Library', 'LIB', 'C', 1, null], ['Computer Lab', 'LAB', 'B', 1, null], ['Marketing', 'MKT', 'E', 1, null]];
  const did = {};
  let i = 0;
  for (const [n, c, bc, fl, m] of depts) {
    did[c] = (await query('insert into departments(name, code, building_id, floor, location, manager_id, pos_x, pos_z, width, depth) values ($1,$2,$3,$4,$5,$6,$7,$8,10,7) returning id',
      [n, c, b[bc], fl, `Building ${bc}, Floor ${fl}`, m ? uid[m] : null, (i % 3) * 12, Math.floor(i / 3) * 9])).rows[0].id; i++;
  }
  await query('update users set department_id=$1 where username=$2', [did.ACC, 'mgr.accounting']);
  await query('update users set department_id=$1 where username=$2', [did.ACC, 'staff.user']);
  await query('update users set department_id=$1 where username in ($2,$3)', [did.IT, 'it.staff', 'sysadmin']);
  const names = ['Sok Dara', 'Chan Vannak', 'Heng Sreyneang', 'Kim Sophea', 'Lim Rithy', 'Pich Sreymom', 'Chea Bunthoeun', 'Ouk Chantha', 'Ros Vanna', 'Mao Sokha', 'Tep Nary', 'Sam Vichet'];
  let ni = 0;
  for (const code of Object.keys(did)) for (let k = 0; k < 3; k++) { const nm = names[ni++ % names.length]; await query('insert into employees(full_name, position, department_id, desk_x, desk_z) values ($1,$2,$3,$4,$5)', [nm, k === 0 ? 'Supervisor' : 'Officer', did[code], -3 + k * 3, -1.5]); }
  const bOf = { ACC: 'A', REG: 'A', HR: 'A', IT: 'D', LIB: 'C', LAB: 'B', MKT: 'E' };
  const dev = [];
  let n = 1;
  const add = (name, cat, code, brand, model, ip, status, emp, uplink) => dev.push({ name, cat, code, brand, model, ip, status, emp, uplink, n: n++ });
  add('Core-Router-01', 'router', 'IT', 'MikroTik', 'CCR2004', '192.168.0.1', 'online'); add('Core-Switch-01', 'switch', 'IT', 'Cisco', 'C9200-24P', '192.168.0.2', 'online', null, 1);
  add('Server-DB-01', 'server', 'IT', 'Dell', 'PowerEdge R450', '192.168.0.10', 'online', null, 2); add('Server-App-01', 'server', 'IT', 'HP', 'ProLiant DL360', '192.168.0.11', 'online', null, 2);
  add('AP-Main-F1', 'access_point', 'ACC', 'Ubiquiti', 'U6-Pro', '192.168.1.5', 'online', null, 2); add('AP-Library', 'access_point', 'LIB', 'Ubiquiti', 'U6-Lite', '192.168.5.5', 'offline', null, 2);
  add('Switch-Accounting', 'switch', 'ACC', 'TP-Link', 'TL-SG1024', '192.168.1.2', 'online', null, 2); add('CCTV-Entrance', 'cctv', 'IT', 'Hikvision', 'DS-2CD2143', '192.168.0.60', 'online', null, 2);
  for (const [code, count] of [['ACC', 4], ['REG', 3], ['HR', 3], ['IT', 3], ['LIB', 3], ['LAB', 5], ['MKT', 2]]) {
    for (let k = 1; k <= count; k++) add(`PC-${code}-${String(k).padStart(2, '0')}`, k % 4 === 0 ? 'laptop' : 'desktop', code, k % 2 ? 'Dell' : 'HP', k % 2 ? 'OptiPlex 7090' : 'ProDesk 400', `192.168.${10 + Object.keys(did).indexOf(code)}.${20 + k}`, (k + code.length) % 7 === 0 ? 'offline' : 'online', names[(k + code.length) % names.length]);
    add(`Printer-${code}`, 'printer', code, 'Fuji Xerox', 'C5235', `192.168.${10 + Object.keys(did).indexOf(code)}.200`, code === 'REG' ? 'offline' : 'online');
  }
  const idByN = {};
  for (const d of dev) {
    const asset = `KH-${d.cat.slice(0, 2).toUpperCase()}-${String(d.n).padStart(3, '0')}`;
    const r = await query(`insert into devices(name, asset_id, category, brand, model, serial_number, ip_address, mac_address, department_id, building_id, floor, assigned_employee, purchase_date, warranty_until, condition, status, last_seen, uplink_id)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1,$11,$12,$13,'good',$14,now(),$15) returning id`,
      [d.name, asset, d.cat, d.brand, d.model, 'SN' + (100000 + d.n * 37), ['02', '1A', '3C', '4D', '5E', String(10 + d.n).padStart(2, '0')].join(':').toUpperCase(), d.ip, did[d.code], b[bOf[d.code]], d.emp || null,
        `202${d.n % 4}-0${1 + (d.n % 9)}-1${d.n % 9}`, `202${5 + (d.n % 3)}-0${1 + (d.n % 9)}-2${d.n % 8}`, d.status, d.uplink ? idByN[d.uplink] : null]);
    idByN[d.n] = r.rows[0].id;
  }
  const first = idByN[9];
  await query("insert into maintenance(title, device_id, department_id, priority, status, technician_id, requested_by, description, scheduled_date) values ('Replace faulty power supply', $1, $2, 'high', 'in_progress', $3, $4, 'Computer shuts down randomly', current_date),('Printer jam / roller replacement', $5, $6, 'medium', 'pending', null, $4, 'Paper jams on tray 2', current_date + 3)", [first, did.ACC, uid['it.staff'], uid['staff.user'], idByN[dev.find((x) => x.name === 'Printer-REG').n], did.REG]);
  await query("insert into notifications(type, severity, title, message) values ('system','info','Welcome','Demo data loaded. Real device status arrives when the monitoring agent reports.'),('device','warning','Printer-REG is offline','Seeded demo alert')");
  await query("insert into network_records(kind, name, address, value, status) values ('dhcp','Main LAN scope','192.168.1.0/24','Range .100-.250, gateway 192.168.1.1','active'),('dns','Primary DNS','192.168.0.10','A records: intranet, files','active'),('dns','Secondary DNS','8.8.8.8','Forwarder','active'),('vlan','VLAN 10 Office','VLAN10','192.168.10.0/24','active')");
  await query("insert into services(device_id, name, port, url, status, notes) values ($1,'PostgreSQL',5432,null,'running','Primary database'),($2,'Intranet Web',443,'https://intranet.local','running','Internal portal')", [idByN[3], idByN[4]]);
  console.log('Demo data loaded. Demo users (password Demo@12345): it.staff, sysadmin, mgr.accounting, staff.user');
}
main().catch((e) => { console.error(e); process.exit(1); });
