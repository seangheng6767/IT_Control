import { Link } from 'react-router-dom';
import { Layers, Monitor } from 'lucide-react';
import CrudPage, { DetailGrid } from '../components/CrudPage';
import { Badge } from '../components/ui';

export default function Departments() {
  return <CrudPage title="Departments" subtitle="Each department is linked to a building, a floor and its 3D floor plan" resource="departments" writeRole="administrator" refs={['buildings', 'technicians']}
    columns={[{ key: 'name', label: 'Department' }, { key: 'code', label: 'Code' }, { key: 'building_name', label: 'Building' }, { key: 'floor', label: 'Floor' }, { key: 'manager_name', label: 'Manager' },
      { key: 'device_count', label: 'Devices' }, { key: 'offline_count', label: 'Offline', render: (r) => (r.offline_count ? <Badge value="offline" /> : <span className="text-slate-500">0</span>) }]}
    fields={[{ key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Code' }, { key: 'building_id', label: 'Building', type: 'select', ref: 'buildings' }, { key: 'floor', label: 'Floor', type: 'number' },
      { key: 'location', label: 'Location description', wide: true }, { key: 'manager_id', label: 'Manager', type: 'select', ref: 'technicians' }, { key: 'employees', label: 'Employees (names)', type: 'textarea', wide: true },
      { key: 'description', label: 'Description', type: 'textarea', wide: true }]}
    rowActions={(r) => <><Link className="btn btn-ghost !p-1.5" title="Open floor plan" to={`/department-floorplan?dept=${r.id}`}><Layers size={15} /></Link><Link className="btn btn-ghost !p-1.5" title="View devices" to={`/devices?department_id=${r.id}`}><Monitor size={15} /></Link></>}
    detail={(r) => <DetailGrid items={[['Name', r.name], ['Code', r.code], ['Building', r.building_name], ['Floor', r.floor], ['Location', r.location], ['Manager', r.manager_name], ['Devices', r.device_count], ['Offline devices', r.offline_count], ['Employees', r.employees], ['Description', r.description]]} />} />;
}
