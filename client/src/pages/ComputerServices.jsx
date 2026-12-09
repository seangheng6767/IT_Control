import CrudPage from '../components/CrudPage';
import { Badge } from '../components/ui';
export default function ComputerServices() {
  return <CrudPage title="Computer Services" subtitle="Services and applications running on servers and computers" resource="services" refs={['devices']}
    filters={[{ key: 'device_id', label: 'Device', ref: 'devices' }, { key: 'status', label: 'Status', options: ['running', 'stopped'] }]}
    columns={[{ key: 'name', label: 'Service' }, { key: 'device_name', label: 'Device' }, { key: 'ip_address', label: 'Host IP' }, { key: 'port', label: 'Port' }, { key: 'url', label: 'URL' }, { key: 'status', label: 'Status', render: (r) => <Badge value={r.status} /> }, { key: 'notes', label: 'Notes' }]}
    fields={[{ key: 'name', label: 'Service name', required: true }, { key: 'device_id', label: 'Device', type: 'select', ref: 'devices' }, { key: 'port', label: 'Port', type: 'number' }, { key: 'url', label: 'URL' }, { key: 'status', label: 'Status', type: 'select', options: ['running', 'stopped'] }, { key: 'notes', label: 'Notes', type: 'textarea', wide: true }]} />;
}
