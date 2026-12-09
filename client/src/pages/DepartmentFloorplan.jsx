import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Move, RotateCw, Trash2, Pencil, ArrowLeft } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, Empty, ErrorBox, FormModal, Spinner, useLoad, useUI } from '../components/ui';
import { Ground, Label, StatusDot, ViewCanvas, ViewControls, Legend, snap, useDrag } from '../components/three';
import { can, catLabel, fmtDate, fmtDateTime } from '../lib';
import { DEVICE_FIELDS } from './Devices';

const hashColor = (s) => ['#f59e0b', '#ec4899', '#22d3ee', '#a3e635', '#c084fc', '#fb7185', '#38bdf8'][[...String(s || 'x')].reduce((a, c) => a + c.charCodeAt(0), 0) % 7];
function Person({ name, position, rot = 0 }) {
  const c = hashColor(name);
  return <group position={position} rotation-y={rot}><mesh position-y={0.55}><capsuleGeometry args={[0.17, 0.4, 4, 10]} /><meshStandardMaterial color={c} /></mesh><mesh position-y={1.05}><sphereGeometry args={[0.15, 14, 14]} /><meshStandardMaterial color="#fcd5b0" /></mesh><Label position={[0, 1.4, 0]} small color="#cbd5e1">{name}</Label></group>;
}
function Desk({ v }) {
  return (<group>
    <mesh position-y={0.42}><boxGeometry args={[1.3, 0.06, 0.7]} /><meshStandardMaterial color="#c9a37a" /></mesh>
    {[[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]].map(([x, z], i) => <mesh key={i} position={[x, 0.2, z]}><boxGeometry args={[0.06, 0.4, 0.06]} /><meshStandardMaterial color="#8b6b4a" /></mesh>)}
    <mesh position={[0, 0.72, -0.15]}><boxGeometry args={[v.category === 'laptop' ? 0.5 : 0.62, 0.38, 0.04]} /><meshStandardMaterial color="#0b1220" emissive={v.status === 'online' ? '#3b82f6' : '#111827'} emissiveIntensity={0.6} /></mesh>
    <mesh position={[0, 0.5, -0.15]}><boxGeometry args={[0.1, 0.1, 0.08]} /><meshStandardMaterial color="#334155" /></mesh>
    <mesh position={[0, 0.46, 0.15]}><boxGeometry args={[0.45, 0.02, 0.15]} /><meshStandardMaterial color="#1f2937" /></mesh>
    <mesh position={[0, 0.3, 0.75]}><cylinderGeometry args={[0.22, 0.22, 0.08, 14]} /><meshStandardMaterial color="#1e293b" /></mesh>
    <mesh position={[0, 0.58, 0.95]}><boxGeometry args={[0.4, 0.5, 0.06]} /><meshStandardMaterial color="#1e293b" /></mesh>
  </group>);
}
function Equipment({ v }) {
  const c = v.category;
  if (c === 'desktop' || c === 'laptop') return <Desk v={v} />;
  if (c === 'server') return <group><mesh position-y={0.9}><boxGeometry args={[0.7, 1.8, 0.9]} /><meshStandardMaterial color="#1f2937" /></mesh>{[0.4, 0.8, 1.2, 1.6].map((y) => <mesh key={y} position={[0, y, 0.46]}><boxGeometry args={[0.6, 0.12, 0.02]} /><meshStandardMaterial color="#334155" emissive="#22d3ee" emissiveIntensity={v.status === 'online' ? 0.5 : 0} /></mesh>)}</group>;
  if (c === 'printer') return <group><mesh position-y={0.25}><boxGeometry args={[0.8, 0.5, 0.6]} /><meshStandardMaterial color="#e2e8f0" /></mesh><mesh position-y={0.55}><boxGeometry args={[0.8, 0.1, 0.5]} /><meshStandardMaterial color="#94a3b8" /></mesh></group>;
  if (c === 'router' || c === 'switch') return <group><mesh position-y={0.2}><boxGeometry args={[0.8, 0.18, 0.4]} /><meshStandardMaterial color={c === 'router' ? '#1d4ed8' : '#0e7490'} /></mesh></group>;
  if (c === 'access_point') return <mesh position-y={2.3}><cylinderGeometry args={[0.28, 0.28, 0.08, 20]} /><meshStandardMaterial color="#f8fafc" /></mesh>;
  if (c === 'cctv') return <group position-y={2.1}><mesh><boxGeometry args={[0.15, 0.15, 0.4]} /><meshStandardMaterial color="#e5e7eb" /></mesh></group>;
  return <mesh position-y={0.25}><boxGeometry args={[0.5, 0.5, 0.5]} /><meshStandardMaterial color="#64748b" /></mesh>;
}
const TALL = { access_point: 2.5, cctv: 2.3, server: 2.1 };
function autoLayout(devices, W, D) {
  const out = {}; const groups = { desk: [], rack: [], other: [] };
  devices.forEach((v) => { if (['desktop', 'laptop'].includes(v.category)) groups.desk.push(v); else if (['server', 'router', 'switch'].includes(v.category)) groups.rack.push(v); else groups.other.push(v); });
  const cols = Math.max(1, Math.floor((W - 2) / 2.4));
  groups.desk.forEach((v, i) => { out[v.id] = { x: -W / 2 + 1.8 + (i % cols) * 2.4, z: -D / 2 + 2.5 + Math.floor(i / cols) * 2.6 }; });
  groups.rack.forEach((v, i) => { out[v.id] = { x: -W / 2 + 1 + i * 1.2, z: -D / 2 + 0.8 }; });
  groups.other.forEach((v, i) => { out[v.id] = { x: W / 2 - 1.2 - (i % 4) * 1.4, z: D / 2 - 1 - Math.floor(i / 4) * 1.2 }; });
  return out;
}
export default function DepartmentFloorplan() {
  const [sp, setSp] = useSearchParams(); const { user } = useAuth(); const { toast, confirm } = useUI(); const canEdit = can(user, 'it_staff');
  const { loading, data, error, reload } = useLoad(async () => { const [d, b] = await Promise.all([api.get('/departments', { limit: 1000 }), api.get('/buildings', { limit: 500 })]); return { d: d.rows, b: b.rows }; }, []);
  const deptId = parseInt(sp.get('dept'), 10) || data?.d?.[0]?.id; const dept = data?.d.find((x) => x.id === deptId);
  const { data: dev, reload: reloadDev } = useLoad(() => (deptId ? Promise.all([api.get('/devices', { department_id: deptId, limit: 500 }), api.get('/employees', { department_id: deptId, limit: 200 })]) : Promise.resolve(null)), [deptId]);
  const [selV, setSelV] = useState(null); const [edit, setEdit] = useState(false); const [az, setAz] = useState(45); const [pulse, setPulse] = useState(true); const [modal, setModal] = useState(null); const ctl = useRef(); const dr = useDrag(); const [live, setLive] = useState({});
  const devices = dev?.[0].rows || [], employees = dev?.[1].rows || [];
  const W = Math.max(8, dept?.width || 10), Dp = Math.max(6, dept?.depth || 7);
  const auto = useMemo(() => autoLayout(devices, W, Dp), [dev, W, Dp]); // eslint-disable-line
  const posOf = (v) => live[v.id] || (v.pos_x != null && v.pos_z != null ? { x: v.pos_x, z: v.pos_z } : auto[v.id] || { x: 0, z: 0 });
  const half = (n, m) => Math.max(-m / 2 + 0.4, Math.min(m / 2 - 0.4, n));
  const onMove = (e) => { if (!dr.drag) return; e.stopPropagation(); const p = { x: half(snap(e.point.x), W), z: half(snap(e.point.z), Dp) }; dr.live.current = { id: dr.drag, ...p }; setLive({ [dr.drag]: p }); };
  const finish = async () => { const r = dr.stop(); if (!r) return; try { await api.put('/devices/' + r.id, { pos_x: r.x, pos_z: r.z }); await reloadDev(); } catch (e) { toast(e.message, 'error'); } setLive({}); };
  useEffect(() => { window.addEventListener('pointerup', finish); return () => window.removeEventListener('pointerup', finish); }); // eslint-disable-line
  const sel = devices.find((v) => v.id === selV);
  const refs = { departments: data?.d || [], buildings: data?.b || [], devices };
  if (loading && !data) return <Spinner />; if (error) return <ErrorBox error={error} retry={reload} />;
  if (!data.d.length) return <Empty text="No departments yet. Create one in Departments." />;
  const rotateDev = async () => { try { await api.put('/devices/' + sel.id, { rotation: ((sel.rotation || 0) + 90) % 360, pos_x: posOf(sel).x, pos_z: posOf(sel).z }); reloadDev(); } catch (e) { toast(e.message, 'error'); } };
  const removeDev = async () => { if (!(await confirm(`Remove "${sel.name}" from the system?`))) return; try { await api.del('/devices/' + sel.id); toast('Equipment removed'); setSelV(null); reloadDev(); } catch (e) { toast(e.message, 'error'); } };
  const people = employees.filter((e) => e.full_name);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-xl font-semibold text-white">Department Floorplan</h1><p className="text-sm text-slate-400">{dept ? `${dept.name} — ${dept.building_name || 'no building'}, floor ${dept.floor}` : ''}</p></div>
        <div className="flex flex-wrap gap-2"><select className="input !w-56" value={deptId || ''} onChange={(e) => { setSp({ dept: e.target.value }); setSelV(null); }}>{data.d.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <Link className="btn" to="/floor-plan"><ArrowLeft size={15} />Back to buildings</Link>
          {canEdit && <><button className={`btn ${edit ? 'btn-primary' : ''}`} onClick={() => setEdit(!edit)}><Move size={15} />{edit ? 'Editing: drag equipment' : 'Edit floorplan'}</button><button className="btn btn-primary" onClick={() => setModal({ kind: 'new', v: { department_id: deptId, building_id: dept?.building_id, floor: dept?.floor, category: 'desktop', status: 'unknown', condition: 'good' } })}><Plus size={15} />Add equipment</button></>}</div></div>
      <div className="card p-2 flex flex-wrap items-center justify-between gap-2"><ViewControls ctlRef={ctl} azimuth={az} setAzimuth={setAz}><label className="flex items-center gap-1 text-slate-400"><input type="checkbox" className="accent-cyan-400" checked={pulse} onChange={(e) => setPulse(e.target.checked)} />Pulse online devices</label></ViewControls><Legend /></div>
      <div className="relative card overflow-hidden" style={{ height: 'calc(100vh - 270px)', minHeight: 420 }}>
        <ViewCanvas ctlRef={ctl} dragging={!!dr.drag} camera={[0.01 + W * 0.8, W * 0.7, Dp * 1.4]} onMiss={() => { if (!dr.drag) setSelV(null); }}>
          <Ground size={60} onMove={onMove} onUp={finish} />
          <mesh position-y={0.01}><boxGeometry args={[W, 0.1, Dp]} /><meshStandardMaterial color="#1d3f7a" /></mesh>
          <mesh position={[0, 1.25, -Dp / 2]}><boxGeometry args={[W, 2.5, 0.12]} /><meshStandardMaterial color="#2a4a85" transparent opacity={0.65} /></mesh>
          <mesh position={[-W / 2, 1.25, 0]}><boxGeometry args={[0.12, 2.5, Dp]} /><meshStandardMaterial color="#2a4a85" transparent opacity={0.65} /></mesh>
          <mesh position={[0, 0.1, -Dp / 2 + 0.07]}><boxGeometry args={[W, 0.05, 0.05]} /><meshBasicMaterial color="#22d3ee" /></mesh>
          <Label position={[0, 2.9, -Dp / 2]} color="#22d3ee">{dept?.name}</Label>
          {devices.map((v) => { const p = posOf(v); return (
            <group key={v.id} position={[p.x, 0.06, p.z]} rotation-y={(v.rotation || 0) * Math.PI / 180}
              onClick={(e) => { e.stopPropagation(); setSelV(v.id); }} onPointerDown={(e) => { if (edit && canEdit) { e.stopPropagation(); dr.start(v.id); } }}
              onPointerOver={() => (document.body.style.cursor = edit ? 'move' : 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
              <Equipment v={v} />
              {selV === v.id && <mesh position-y={0.02} rotation-x={-Math.PI / 2}><ringGeometry args={[0.9, 1, 32]} /><meshBasicMaterial color="#22d3ee" /></mesh>}
              <StatusDot status={v.status} pulse={pulse} position={[0, (TALL[v.category] || 1.15) + 0.3, 0]} />
              <Label position={[0, (TALL[v.category] || 1.15) + 0.65, 0]} small color={selV === v.id ? '#22d3ee' : '#cbd5e1'}>{v.name}</Label>
              {['desktop', 'laptop'].includes(v.category) && v.assigned_employee && <Person name={v.assigned_employee} position={[0, 0, 0.95]} rot={Math.PI} />}
            </group>); })}
        </ViewCanvas>
        {!devices.length && <div className="absolute inset-0 grid place-items-center pointer-events-none text-slate-400 text-sm">No equipment in this department yet.</div>}
        <div className="absolute top-3 right-3 w-64">
          {sel ? <div className="card p-3 text-sm bg-navy-900/90 space-y-1"><div className="flex justify-between"><b className="text-white">{sel.name}</b><Badge value={sel.status} /></div>
            <div className="text-xs text-slate-400">{catLabel(sel.category)} · {sel.asset_id}</div>
            {[['IP', sel.ip_address], ['MAC', sel.mac_address], ['Model', [sel.brand, sel.model].filter(Boolean).join(' ')], ['Employee', sel.assigned_employee], ['Warranty', fmtDate(sel.warranty_until)], ['Last seen', fmtDateTime(sel.last_seen)]].map(([k, v]) => <div key={k} className="flex justify-between text-xs"><span className="text-slate-500">{k}</span><span>{v || '—'}</span></div>)}
            {canEdit && <div className="flex gap-1 pt-2"><button className="btn !py-1 text-xs" onClick={() => setModal({ kind: 'edit', v: sel })}><Pencil size={12} />Edit</button>{edit && <button className="btn !py-1 text-xs" onClick={rotateDev}><RotateCw size={12} />Rotate</button>}<button className="btn !py-1 text-xs text-red-400" onClick={removeDev}><Trash2 size={12} />Remove</button></div>}</div>
            : <div className="card p-3 text-xs text-slate-400 bg-navy-900/90">{devices.length} devices · {devices.filter((d) => d.status === 'online').length} online · {devices.filter((d) => d.status === 'offline').length} offline.<br />Click equipment for details. {people.length ? `Staff: ${people.map((p) => p.full_name).join(', ')}.` : ''}</div>}
        </div>
      </div>
      {modal && <FormModal title={modal.kind === 'new' ? 'Add equipment' : 'Edit equipment'} fields={DEVICE_FIELDS} initial={modal.v} refs={refs} onClose={() => setModal(null)}
        onSubmit={async (v) => { const body = Object.fromEntries(DEVICE_FIELDS.map((f) => [f.key, v[f.key]])); if (modal.kind === 'new') await api.post('/devices', body); else await api.put('/devices/' + modal.v.id, body); toast('Saved'); setModal(null); reloadDev(); }} />}
    </div>);
}
