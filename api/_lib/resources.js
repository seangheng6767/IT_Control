// Declarative definition of every CRUD resource. Only whitelisted columns can be written.
// types: s=string, i=int, n=number, b=bool, d=date(YYYY-MM-DD), t=timestamptz, j=json
const DEVICE_CATS = ['desktop','laptop','printer','server','router','switch','access_point','cctv','other'];
const R = {
  buildings: {
    table: 'buildings', read: 'user', write: 'administrator', search: ['name', 'code'],
    cols: { name: 's!', code: 's', pos_x: 'n', pos_z: 'n', rotation: 'n', width: 'n', depth: 'n', floors: 'i', color: 's', notes: 's' },
    order: 'id',
  },
  departments: {
    table: 'departments', read: 'user', write: 'administrator', search: ['name', 'code', 'location'],
    cols: { name: 's!', code: 's', building_id: 'i', floor: 'i', location: 's', manager_id: 'i', employees: 's', description: 's',
      pos_x: 'n', pos_z: 'n', rotation: 'n', width: 'n', depth: 'n', logo: 's' },
    select: `select d.*, b.name as building_name, u.full_name as manager_name,
      (select count(*) from devices x where x.department_id=d.id)::int as device_count,
      (select count(*) from devices x where x.department_id=d.id and x.status='offline')::int as offline_count
      from departments d left join buildings b on b.id=d.building_id left join users u on u.id=d.manager_id`,
    alias: 'd', filters: ['building_id'], order: 'd.name',
  },
  employees: {
    table: 'employees', read: 'user', write: 'administrator', search: ['full_name', 'position', 'email'],
    cols: { full_name: 's!', position: 's', department_id: 'i', email: 's', phone: 's', desk_x: 'n', desk_z: 'n' },
    filters: ['department_id'], order: 'full_name',
  },
  devices: {
    table: 'devices', read: 'user', write: 'it_staff', scopeDept: true,
    search: ['name', 'asset_id', 'ip_address', 'mac_address', 'serial_number', 'assigned_employee', 'brand', 'model'],
    cols: { name: 's!', asset_id: 's!', category: 's', brand: 's', model: 's', serial_number: 's', ip_address: 's', mac_address: 's',
      department_id: 'i', building_id: 'i', floor: 'i', assigned_employee: 's', purchase_date: 'd', warranty_until: 'd',
      condition: 's', status: 's', notes: 's', uplink_id: 'i', pos_x: 'n', pos_z: 'n', rotation: 'n' },
    enums: { category: DEVICE_CATS, status: ['online', 'offline', 'unknown', 'maintenance'], condition: ['new', 'good', 'fair', 'poor', 'broken'] },
    select: `select v.*, d.name as department_name, b.name as building_name
      from devices v left join departments d on d.id=v.department_id left join buildings b on b.id=v.building_id`,
    alias: 'v', filters: ['category', 'department_id', 'status', 'building_id'], order: 'v.name',
  },
  maintenance: {
    table: 'maintenance', read: 'user', write: 'it_staff', createRole: 'user', scopeDept: true, ownCreate: true,
    search: ['title', 'description'],
    cols: { title: 's!', device_id: 'i', department_id: 'i', priority: 's', status: 's', technician_id: 'i', description: 's',
      repair_notes: 's', scheduled_date: 'd', completed_date: 'd', document_id: 'i' },
    enums: { priority: ['low', 'medium', 'high', 'critical'], status: ['pending', 'in_progress', 'completed', 'cancelled'] },
    select: `select m.*, v.name as device_name, v.asset_id, d.name as department_name, t.full_name as technician_name, r.full_name as requester_name, f.name as document_name
      from maintenance m left join devices v on v.id=m.device_id left join departments d on d.id=m.department_id
      left join users t on t.id=m.technician_id left join users r on r.id=m.requested_by left join files f on f.id=m.document_id`,
    alias: 'm', filters: ['status', 'priority', 'department_id', 'technician_id'], order: 'm.created_at desc',
  },
  notifications: {
    table: 'notifications', read: 'it_staff', write: 'it_staff', search: ['title', 'message'],
    cols: { type: 's', severity: 's', title: 's!', message: 's', device_id: 'i', is_read: 'b', created_at: 't' },
    enums: { type: ['network', 'device', 'maintenance', 'login', 'system', 'department'], severity: ['info', 'warning', 'critical'] },
    filters: ['type', 'severity', 'is_read'], order: 'created_at desc',
  },
  network_records: {
    table: 'network_records', read: 'it_staff', write: 'it_staff', search: ['name', 'address', 'value', 'mac_address'],
    cols: { kind: 's!', name: 's!', address: 's', value: 's', mac_address: 's', device_id: 'i', status: 's', notes: 's' },
    enums: { kind: ['ip', 'mac', 'dhcp', 'dns', 'vlan'] }, filters: ['kind', 'status'], order: 'kind, name',
  },
  services: {
    table: 'services', read: 'it_staff', write: 'it_staff', search: ['name', 'url', 'notes'],
    cols: { device_id: 'i', name: 's!', port: 'i', url: 's', status: 's', notes: 's' },
    select: `select s.*, v.name as device_name, v.ip_address from services s left join devices v on v.id=s.device_id`,
    alias: 's', filters: ['device_id', 'status'], order: 's.name',
  },
};
module.exports = { R, DEVICE_CATS };
