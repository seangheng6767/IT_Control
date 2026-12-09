import CrudPage, { DetailGrid } from '../components/CrudPage';
import { Badge } from '../components/ui';
import { CATS, catLabel, fmtDate, fmtDateTime } from '../lib';

export const DEVICE_FIELDS = [
  { key: 'name', label: 'Device name', required: true }, { key: 'asset_id', label: 'Asset ID', required: true },
  { key: 'category', label: 'Device type', type: 'select', options: CATS.map((c) => ({ value: c, label: catLabel(c) })), required: true },
  { key: 'brand', label: 'Brand' }, { key: 'model', label: 'Model' }, { key: 'serial_number', label: 'Serial number' },
  { key: 'ip_address', label: 'IP address', placeholder: '192.168.1.10' }, { key: 'mac_address', label: 'MAC address', placeholder: 'AA:BB:CC:DD:EE:FF' },
  { key: 'department_id', label: 'Department', type: 'select', ref: 'departments' }, { key: 'building_id', label: 'Building', type: 'select', ref: 'buildings' },
  { key: 'floor', label: 'Floor', type: 'number' }, { key: 'assigned_employee', label: 'Assigned employee' },
  { key: 'purchase_date', label: 'Purchase date', type: 'date' }, { key: 'warranty_until', label: 'Warranty expiration', type: 'date' },
  { key: 'condition', label: 'Condition', type: 'select', options: ['new', 'good', 'fair', 'poor', 'broken'] },
  { key: 'status', label: 'Status', type: 'select', options: ['online', 'offline', 'unknown', 'maintenance'] },
  { key: 'uplink_id', label: 'Connected to (uplink device)', type: 'select', ref: 'devices', hint: 'Used to draw the network topology' },
  { key: 'notes', label: 'Notes', type: 'textarea', wide: true },
];
export default function Devices() {
  return <CrudPage title="Devices" subtitle="IT asset inventory" resource="devices" writeRole="it_staff" refs={['departments', 'buildings', 'devices']} defaults={{ category: 'desktop', status: 'unknown', condition: 'good', floor: 1 }}
    filters={[{ key: 'category', label: 'Type', options: CATS.map((c) => ({ value: c, label: catLabel(c) })) }, { key: 'department_id', label: 'Department', ref: 'departments' }, { key: 'status', label: 'Status', options: ['online', 'offline', 'unknown', 'maintenance'] }]}
    searchPlaceholder="Search name, asset ID, IP, MAC, serial, employee…"
    columns={[{ key: 'name', label: 'Name' }, { key: 'asset_id', label: 'Asset ID' }, { key: 'category', label: 'Type', render: (r) => catLabel(r.category) }, { key: 'model', label: 'Brand / Model', render: (r) => [r.brand, r.model].filter(Boolean).join(' ') || '—' },
      { key: 'ip_address', label: 'IP' }, { key: 'department_name', label: 'Department' }, { key: 'assigned_employee', label: 'Employee' }, { key: 'status', label: 'Status', render: (r) => <Badge value={r.status} /> }]}
    fields={DEVICE_FIELDS}
    detail={(r) => <DetailGrid items={[['Device name', r.name], ['Asset ID', r.asset_id], ['Type', catLabel(r.category)], ['Brand', r.brand], ['Model', r.model], ['Serial number', r.serial_number], ['IP address', r.ip_address], ['MAC address', r.mac_address],
      ['Department', r.department_name], ['Building', r.building_name], ['Floor', r.floor], ['Assigned employee', r.assigned_employee], ['Purchase date', fmtDate(r.purchase_date)], ['Warranty until', fmtDate(r.warranty_until)],
      ['Condition', r.condition], ['Status', <Badge key="s" value={r.status} />], ['Last seen', fmtDateTime(r.last_seen)], ['Notes', r.notes]]} />} />;
}
