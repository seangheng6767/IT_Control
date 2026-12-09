import { Download } from 'lucide-react';
import CrudPage, { DetailGrid } from '../components/CrudPage';
import { Badge } from '../components/ui';
import { api } from '../api';
import { can, fmtDate } from '../lib';

export default function Maintenance() {
  return <CrudPage title="Maintenance" subtitle="Repair requests, technicians and history" resource="maintenance" writeRole="it_staff" createRole="user" refs={['devices', 'departments', 'technicians']} defaults={{ priority: 'medium', status: 'pending' }}
    filters={[{ key: 'status', label: 'Status', options: ['pending', 'in_progress', 'completed', 'cancelled'] }, { key: 'priority', label: 'Priority', options: ['low', 'medium', 'high', 'critical'] }, { key: 'department_id', label: 'Department', ref: 'departments' }]}
    columns={[{ key: 'title', label: 'Request' }, { key: 'device_name', label: 'Device' }, { key: 'department_name', label: 'Department' }, { key: 'priority', label: 'Priority', render: (r) => <Badge value={r.priority} /> }, { key: 'status', label: 'Status', render: (r) => <Badge value={r.status} /> },
      { key: 'technician_name', label: 'Technician' }, { key: 'scheduled_date', label: 'Scheduled', render: (r) => fmtDate(r.scheduled_date) }, { key: 'completed_date', label: 'Completed', render: (r) => fmtDate(r.completed_date) }]}
    fields={(user) => [{ key: 'title', label: 'Title', required: true, wide: true }, { key: 'device_id', label: 'Device', type: 'select', ref: 'devices' }, { key: 'priority', label: 'Priority', type: 'select', options: ['low', 'medium', 'high', 'critical'] },
      ...(can(user, 'it_staff') ? [{ key: 'department_id', label: 'Department', type: 'select', ref: 'departments' }, { key: 'status', label: 'Status', type: 'select', options: ['pending', 'in_progress', 'completed', 'cancelled'] }, { key: 'technician_id', label: 'Technician', type: 'select', ref: 'technicians' },
        { key: 'scheduled_date', label: 'Scheduled date', type: 'date' }, { key: 'completed_date', label: 'Completed date', type: 'date' }] : []),
      { key: 'description', label: 'Problem description', type: 'textarea', wide: true },
      ...(can(user, 'it_staff') ? [{ key: 'repair_notes', label: 'Repair description / notes', type: 'textarea', wide: true }] : []),
      { key: 'document_id', label: 'Document (PDF / image / Office, max 3 MB)', type: 'file', wide: true }]}
    rowActions={(r) => r.document_id && <button className="btn btn-ghost !p-1.5" title={'Download ' + r.document_name} onClick={() => api.download('/files/' + r.document_id, {}, r.document_name || 'document')}><Download size={15} /></button>}
    detail={(r) => <DetailGrid items={[['Title', r.title], ['Device', r.device_name && `${r.device_name} (${r.asset_id})`], ['Department', r.department_name], ['Priority', r.priority], ['Status', r.status], ['Technician', r.technician_name], ['Requested by', r.requester_name], ['Scheduled', fmtDate(r.scheduled_date)], ['Completed', fmtDate(r.completed_date)], ['Description', r.description], ['Repair notes', r.repair_notes], ['Document', r.document_name]]} />} />;
}
