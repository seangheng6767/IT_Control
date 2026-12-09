import { useState } from 'react';
import { Cpu, Loader2 } from 'lucide-react';
import { useAuth } from '../auth';
export default function Login() {
  const { login, sys } = useAuth(); const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <div className="h-full grid place-items-center p-4">
      <form className="card w-full max-w-sm p-7" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { await login(u, p); } catch (er) { setErr(er.message); } finally { setBusy(false); } }}>
        <div className="flex flex-col items-center mb-6">{sys.logo ? <img src={sys.logo} alt="" className="w-14 h-14 object-contain mb-3" /> : <div className="w-14 h-14 rounded-2xl bg-accent-blue/25 border border-accent-blue/50 grid place-items-center text-accent mb-3"><Cpu size={28} /></div>}
          <h1 className="text-lg font-semibold text-white">{sys.name || 'IT Control System'}</h1><p className="text-xs text-slate-400">Sign in to continue</p></div>
        <label className="label" htmlFor="u">Username</label><input id="u" className="input mb-3" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} required autoFocus />
        <label className="label" htmlFor="p">Password</label><input id="p" type="password" className="input mb-4" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} required />
        {err && <p className="text-sm text-red-400 mb-3">{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" />}Sign in</button>
      </form>
    </div>);
}
