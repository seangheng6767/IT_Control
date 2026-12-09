import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { STATUS_COLOR } from '../lib';

export function ViewCanvas({ children, ctlRef, dragging, camera = [16, 14, 16], onMiss }) {
  return (
    <Canvas camera={{ position: camera, fov: 42 }} dpr={[1, 2]} onPointerMissed={onMiss} gl={{ antialias: true }}>
      <color attach="background" args={['#06101f']} />
      <fog attach="fog" args={['#06101f', 40, 90]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[10, 18, 8]} intensity={1.1} />
      <directionalLight position={[-10, 8, -6]} intensity={0.35} color="#60a5fa" />
      {children}
      <OrbitControls ref={ctlRef} enabled={!dragging} makeDefault enableDamping maxPolarAngle={Math.PI / 2.05} minDistance={4} maxDistance={70} />
    </Canvas>);
}
export const setAzimuth = (ctlRef, deg) => { const c = ctlRef.current; if (!c) return; c.setAzimuthalAngle(THREE.MathUtils.degToRad(deg)); c.update(); };
export const zoomBy = (ctlRef, f) => { const c = ctlRef.current; if (!c) return; const v = c.object.position.clone().sub(c.target).multiplyScalar(f); c.object.position.copy(c.target.clone().add(v)); c.update(); };

export function Ground({ size = 80, onMove, onUp }) {
  return (<group>
    <mesh rotation-x={-Math.PI / 2} position-y={-0.02} onPointerMove={onMove} onPointerUp={onUp}><planeGeometry args={[size, size]} /><meshStandardMaterial color="#0a1d3a" /></mesh>
    <gridHelper args={[size, size, '#1e4a8a', '#12305a']} position-y={0} />
  </group>);
}
export const Label = ({ children, position = [0, 0, 0], color = '#e2e8f0', small, y }) => (
  <Html position={position} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
    <div style={{ background: 'rgba(7,18,38,.88)', border: `1px solid ${color}55`, color, fontSize: small ? 9 : 11, padding: small ? '0 4px' : '1px 6px', borderRadius: 5, whiteSpace: 'nowrap', transform: y ? `translateY(${y}px)` : undefined }}>{children}</div>
  </Html>);
export function StatusDot({ status, position = [0, 0, 0], r = 0.12, pulse = true }) {
  const ref = useRef(); const color = STATUS_COLOR[status] || STATUS_COLOR.unknown;
  useFrame(({ clock }) => { if (ref.current) { const s = pulse && status === 'online' ? 1 + Math.sin(clock.elapsedTime * 3) * 0.28 : 1; ref.current.scale.setScalar(s); } });
  return <mesh ref={ref} position={position}><sphereGeometry args={[r, 16, 16]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={status === 'offline' ? 1.2 : 0.7} /></mesh>;
}
export function useDrag() {
  const [drag, setDrag] = useState(null); const live = useRef(null);
  return { drag, live, start: (d) => { live.current = null; setDrag(d); }, stop: () => { const r = live.current; live.current = null; setDrag(null); return r; } };
}
export const snap = (v) => Math.round(v * 2) / 2;
export function ViewControls({ ctlRef, azimuth, setAzimuth: set, children }) {
  return (<div className="flex flex-wrap items-center gap-2 text-xs">
    <button className="btn !py-1" onClick={() => zoomBy(ctlRef, 0.8)}>Zoom +</button><button className="btn !py-1" onClick={() => zoomBy(ctlRef, 1.25)}>Zoom −</button>
    <label className="flex items-center gap-2 text-slate-400">Rotate<input type="range" min="-180" max="180" value={azimuth} onChange={(e) => { set(+e.target.value); setAzimuth(ctlRef, +e.target.value); }} />{azimuth}°</label>{children}</div>);
}
export const Legend = () => <div className="flex gap-3 text-xs text-slate-400 items-center">{[['online', 'Online'], ['offline', 'Offline'], ['unknown', 'Unknown'], ['maintenance', 'Maintenance']].map(([k, l]) => <span key={k} className="flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: STATUS_COLOR[k] }} />{l}</span>)}</div>;
