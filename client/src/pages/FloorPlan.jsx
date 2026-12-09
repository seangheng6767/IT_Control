import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html } from '@react-three/drei';
import { Plus, Pencil, Trash2, Move, ArrowLeft, RotateCw, RotateCcw, Save } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorBox, FormModal, Spinner, useLoad, useUI } from '../components/ui';
import { Ground, Label, StatusDot, ViewCanvas, ViewControls, Legend, snap, useDrag } from '../components/three';
import { can, STATUS_COLOR } from '../lib';

const BFIELDS = [{ key: 'name', label: 'Building name', required: true }, { key: 'code', label: 'Code' }, { key: 'floors', label: 'Floors', type: 'number' }, { key: 'width', label: 'Width', type: 'number' }, { key: 'depth', label: 'Depth', type: 'number' }, { key: 'color', label: 'Color', type: 'color' }, { key: 'notes', label: 'Notes', type: 'textarea', wide: true }];
const FLOOR_H = 1.1;

function Building({ b, selected, onSelect, edit, onDragStart, pos, dimmed }) {
  const [hover, setHover] = useState(false); const floors = Math.max(1, b.floors || 1); const color = b.color || '#3b82f6';
  return (
    <group position={[pos.x, 0, pos.z]} rotation-y={(b.rotation || 0) * Math.PI / 180} onClick={(e) => { e.stopPropagation(); onSelect(b.id); }}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = edit ? 'move' : 'pointer'; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      onPointerDown={(e) => { if (edit) { e.stopPropagation(); onDragStart(b.id); } }}>
      {Array.from({ length: floors }).map((_, i) => (
        <group key={i}><mesh position={[0, FLOOR_H * i + FLOOR_H / 2, 0]}><boxGeometry args={[b.width, FLOOR_H - 0.06, b.depth]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? 0.45 : hover ? 0.3 : 0.08} transparent opacity={dimmed ? 0.3 : 0.92} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[0, FLOOR_H * i + FLOOR_H / 2, s * (b.depth / 2 + 0.01)]}><planeGeometry args={[b.width * 0.85, 0.35]} /><meshBasicMaterial color="#bfe3ff" transparent opacity={0.55} side={2} /></mesh>)}</group>))}
      <mesh position={[0, FLOOR_H * floors + 0.05, 0]}><boxGeometry args={[b.width + 0.2, 0.1, b.depth + 0.2]} /><meshStandardMaterial color="#cbd5e1" /></mesh>
      <Label position={[0, FLOOR_H * floors + 0.7, 0]} color={selected ? '#22d3ee' : '#e2e8f0'}>{b.name}{b.code ? ` (${b.code})` : ''}</Label>
    </group>);
}
function DeptPad({ d, devices, selected, onSelect, edit, onDragStart, pos, pulse }) {
  const dots = devices.slice(0, 48); const cols = Math.max(1, Math.floor(d.width / 0.9));
  return (
    <group position={[pos.x, 0, pos.z]} rotation-y={(d.rotation || 0) * Math.PI / 180} onClick={(e) => { e.stopPropagation(); onSelect(d.id); }}
      onPointerDown={(e) => { if (edit) { e.stopPropagation(); onDragStart(d.id); } }} onPointerOver={() => (document.body.style.cursor = edit ? 'move' : 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
      <mesh position-y={0.1}><boxGeometry args={[d.width, 0.2, d.depth]} /><meshStandardMaterial color={selected ? '#1d4ed8' : '#1e3a8a'} emissive="#3b82f6" emissiveIntensity={selected ? 0.5 : 0.15} /></mesh>
      <mesh position-y={0.22}><boxGeometry args={[d.width - 0.1, 0.02, d.depth - 0.1]} /><meshStandardMaterial color="#0f2a5c" /></mesh>
      {dots.map((v, i) => <StatusDot key={v.id} status={v.status} pulse={pulse} r={0.16} position={[-d.width / 2 + 0.7 + (i % cols) * 0.9, 0.45, -d.depth / 2 + 1.2 + Math.floor(i / cols) * 0.9]} />)}
      <Label position={[0, 1.2, -d.depth / 2 + 0.3]} color={selected ? '#22d3ee' : '#e2e8f0'}>{d.name} · {devices.length} dev{devices.some((x) => x.status === 'offline') ? ` · ${devices.filter((x) => x.status === 'offline').length} off` : ''}</Label>
    </group>);
}

export default function FloorPlan() {
  const { user } = useAuth(); const { toast, confirm } = useUI(); const canEdit = can(user, 'administrator');
  const { loading, data, error, reload } = useLoad(async () => { const [b, d, v] = await Promise.all([api.get('/buildings', { limit: 500 }), api.get('/departments', { limit: 1000 }), api.get('/devices', { limit: 2000 })]); return { b: b.rows, d: d.rows, v: v.rows }; }, []);
  const [selB, setSelB] = useState(null); const [floor, setFloor] = useState(null); const [selD, setSelD] = useState(null); const [edit, setEdit] = useState(false); const [pulse, setPulse] = useState(true); const [az, setAz] = useState(45);
  const [modal, setModal] = useState(null); const ctl = useRef(); const dr = useDrag(); const [live, setLive] = useState({});
  const B = data?.b || [], D = data?.d || [], V = data?.v || [];
  const b = B.find((x) => x.id === selB); const dept = D.find((x) => x.id === selD);
  const floorDepts = useMemo(() => (b && floor ? D.filter((d) => d.building_id === b.id && (d.floor || 1) === floor) : []), [D, b, floor]);
  const posOf = (kind, o) => live[kind + o.id] || { x: o.pos_x || 0, z: o.pos_z || 0 };
  const onMove = (e) => { if (!dr.drag) return; e.stopPropagation(); const p = { x: snap(e.point.x), z: snap(e.point.z) }; dr.live.current = { ...dr.drag, ...p }; setLive((l) => ({ ...l, [dr.drag.kind + dr.drag.id]: p })); };
  const finish = async () => { const r = dr.stop(); if (!r) return; try { await api.put(`/${r.kind === 'b' ? 'buildings' : 'departments'}/${r.id}`, { pos_x: r.x, pos_z: r.z }); await reload(); } catch (e) { toast(e.message, 'error'); } setLive({}); };
  useEffect(() => { window.addEventListener('pointerup', finish); return () => window.removeEventListener('pointerup', finish); }); // eslint-disable-line
  if (loading && !data) return <Spinner />; if (error) return <ErrorBox error={error} retry={reload} />;
  const rotate = async (kind, o, delta) => { try { await api.put(`/${kind}/${o.id}`, { rotation: ((o.rotation || 0) + delta + 360) % 360 }); reload(); } catch (e) { toast(e.message, 'error'); } };
  const delBuilding = async () => { if (!(await confirm(`Delete building "${b.name}"? Departments and devices will be unlinked from it.`))) return; try { await api.del('/buildings/' + b.id); toast('Building deleted'); setSelB(null); setFloor(null); reload(); } catch (e) { toast(e.message, 'error'); } };
  const unassigned = D.filter((d) => !(b && d.building_id === b.id && (d.floor || 1) === floor));
  const slab = (() => { if (!floorDepts.length) return { w: 24, d: 16, cx: 0, cz: 0 }; const xs = floorDepts.flatMap((d) => [d.pos_x - d.width / 2, d.pos_x + d.width / 2]), zs = floorDepts.flatMap((d) => [d.pos_z - d.depth / 2, d.pos_z + d.depth / 2]); const x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, z0 = Math.min(...zs) - 3, z1 = Math.max(...zs) + 3; return { w: Math.max(24, x1 - x0), d: Math.max(16, z1 - z0), cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }; })();
  return (
    <div className="h-full flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-xl font-semibold text-white">Floor Plan</h1><p className="text-sm text-slate-400">{b ? `${b.name}${floor ? ` — floor ${floor}` : ''}` : 'Campus map — click a building'}</p></div>
        <div className="flex flex-wrap gap-2">
          {canEdit && <button className="btn btn-primary" onClick={() => setModal({ kind: 'newB', v: { name: '', floors: 2, width: 6, depth: 5, color: '#3b82f6', pos_x: 0, pos_z: 0 } })}><Plus size={15} />Add building</button>}
          {b && <button className="btn" onClick={() => { setSelB(null); setFloor(null); setSelD(null); }}><ArrowLeft size={15} />Campus map</button>}
          {canEdit && <button className={`btn ${edit ? 'btn-primary' : ''}`} onClick={() => setEdit(!edit)}><Move size={15} />{edit ? 'Editing: drag items' : 'Edit floor plan'}</button>}</div></div>
      <div className="card p-2 flex flex-wrap items-center justify-between gap-2"><ViewControls ctlRef={ctl} azimuth={az} setAzimuth={setAz}><label className="flex items-center gap-1 text-slate-400"><input type="checkbox" className="accent-cyan-400" checked={pulse} onChange={(e) => setPulse(e.target.checked)} />Pulse online devices</label></ViewControls><Legend /></div>
      <div className="relative card overflow-hidden" style={{ height: 'calc(100vh - 270px)', minHeight: 420 }}>
        <ViewCanvas ctlRef={ctl} dragging={!!dr.drag} onMiss={() => { if (!dr.drag) setSelD(null); }}>
          <Ground onMove={onMove} onUp={finish} />
          {!floor && B.map((x) => <Building key={x.id} b={x} selected={x.id === selB} edit={edit} dimmed={false} pos={posOf('b', x)} onSelect={(id) => { setSelB(id); setSelD(null); }} onDragStart={(id) => dr.start({ kind: 'b', id })} />)}
          {floor && b && <group position={[slab.cx, 0, slab.cz]}><mesh position-y={-0.05}><boxGeometry args={[slab.w, 0.1, slab.d]} /><meshStandardMaterial color="#0c2347" /></mesh></group>}
          {floor && floorDepts.map((d) => <DeptPad key={d.id} d={d} pulse={pulse} devices={V.filter((v) => v.department_id === d.id)} selected={d.id === selD} edit={edit} pos={posOf('d', d)} onSelect={setSelD} onDragStart={(id) => dr.start({ kind: 'd', id })} />)}
        </ViewCanvas>
        {!B.length && <div className="absolute inset-0 grid place-items-center pointer-events-none text-slate-400 text-sm">No buildings yet. {canEdit ? 'Use “Add building”.' : ''}</div>}
        <div className="absolute top-3 right-3 w-64 space-y-2">
          {b && <div className="card p-3 text-sm bg-navy-900/90"><div className="flex justify-between items-start"><div><div className="font-semibold text-white">{b.name}</div><div className="text-xs text-slate-400">{b.floors} floor(s) · {D.filter((d) => d.building_id === b.id).length} departments</div></div>
            {canEdit && <div className="flex"><button className="btn btn-ghost !p-1.5" title="Edit building" onClick={() => setModal({ kind: 'editB', v: b })}><Pencil size={14} /></button><button className="btn btn-ghost !p-1.5 text-red-400" title="Delete" onClick={delBuilding}><Trash2 size={14} /></button></div>}</div>
            <div className="flex flex-wrap gap-1 mt-2"><button className={`btn !py-0.5 !px-2 text-xs ${!floor ? 'btn-primary' : ''}`} onClick={() => { setFloor(null); setSelD(null); }}>Exterior</button>{Array.from({ length: b.floors }).map((_, i) => <button key={i} className={`btn !py-0.5 !px-2 text-xs ${floor === i + 1 ? 'btn-primary' : ''}`} onClick={() => { setFloor(i + 1); setSelD(null); }}>Floor {i + 1}</button>)}</div>
            {edit && <div className="flex gap-1 mt-2"><button className="btn !py-0.5 text-xs" onClick={() => rotate('buildings', b, -15)}><RotateCcw size={12} />15°</button><button className="btn !py-0.5 text-xs" onClick={() => rotate('buildings', b, 15)}><RotateCw size={12} />15°</button></div>}
            {edit && floor && <div className="mt-2"><label className="label">Place a department on this floor</label><select className="input" value="" onChange={async (e) => { if (!e.target.value) return; try { await api.put('/departments/' + e.target.value, { building_id: b.id, floor, pos_x: 0, pos_z: 0 }); toast('Department placed'); reload(); } catch (er) { toast(er.message, 'error'); } }}><option value="">Choose…</option>{unassigned.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>}</div>}
          {dept && floor && <div className="card p-3 text-sm bg-navy-900/90"><div className="font-semibold text-white">{dept.name}</div><div className="text-xs text-slate-400">{dept.manager_name ? `Manager: ${dept.manager_name}` : 'No manager'} · {dept.device_count} devices · {dept.offline_count} offline</div>
            <Link to={`/department-floorplan?dept=${dept.id}`} className="btn btn-primary w-full justify-center mt-2">Open 3D office</Link>
            {edit && <div className="flex gap-1 mt-2"><button className="btn !py-0.5 text-xs" onClick={() => rotate('departments', dept, -15)}><RotateCcw size={12} />15°</button><button className="btn !py-0.5 text-xs" onClick={() => rotate('departments', dept, 15)}><RotateCw size={12} />15°</button></div>}</div>}
          {!b && B.length > 0 && <div className="card p-3 text-xs text-slate-400 bg-navy-900/90">Drag to rotate · scroll to zoom · right-drag to pan. {edit ? 'Edit mode: drag buildings to move them.' : ''}</div>}
        </div>
      </div>
      {modal && <FormModal title={modal.kind === 'newB' ? 'Add building' : 'Edit building'} fields={BFIELDS} initial={modal.v} onClose={() => setModal(null)} submitText={modal.kind === 'newB' ? 'Create' : 'Save'}
        onSubmit={async (v) => { const body = Object.fromEntries(BFIELDS.map((f) => [f.key, v[f.key]])); if (modal.kind === 'newB') await api.post('/buildings', { ...body, pos_x: v.pos_x, pos_z: v.pos_z }); else await api.put('/buildings/' + modal.v.id, body); toast('Building saved'); setModal(null); reload(); }} />}
    </div>);
}
