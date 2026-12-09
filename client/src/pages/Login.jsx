import { useEffect, useRef, useState } from 'react';
import { Cpu, Loader2 } from 'lucide-react';
import { useAuth } from '../auth';
export default function Login() {
  const { login, loginGoogle, googleClientId, sys } = useAuth(); const gbtn = useRef(null); const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!googleClientId || !gbtn.current) return;
    const init = () => {
      window.google.accounts.id.initialize({ client_id: googleClientId, callback: async (r) => { setBusy(true); setErr(''); try { await loginGoogle(r.credential); } catch (er) { setErr(er.message); } finally { setBusy(false); } } });
      window.google.accounts.id.renderButton(gbtn.current, { theme: 'filled_black', size: 'large', width: 300, text: 'signin_with' });
    };
    if (window.google?.accounts?.id) return init();
    const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = init; sc.onerror = () => setErr('Could not load Google sign-in'); document.head.appendChild(sc);
  }, [googleClientId]); // eslint-disable-line
  return (
    <div className="h-full grid place-items-center p-4">
      <form className="card w-full max-w-sm p-7" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { await login(u, p); } catch (er) { setErr(er.message); } finally { setBusy(false); } }}>
        <div className="flex flex-col items-center mb-6">{sys.logo ? <img src={sys.logo} alt="" className="w-14 h-14 object-contain mb-3" /> : <div className="w-14 h-14 rounded-2xl bg-accent-blue/25 border border-accent-blue/50 grid place-items-center text-accent mb-3"><Cpu size={28} /></div>}
          <h1 className="text-lg font-semibold text-white">{sys.name || 'IT Control System'}</h1><p className="text-xs text-slate-400">Sign in to continue</p></div>
        <label className="label" htmlFor="u">Username</label><input id="u" className="input mb-3" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} required autoFocus />
        <label className="label" htmlFor="p">Password</label><input id="p" type="password" className="input mb-4" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} required />
        {err && <p className="text-sm text-red-400 mb-3">{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" />}Sign in</button>
        {googleClientId && <><div className="flex items-center gap-3 my-4 text-xs text-slate-500"><span className="flex-1 h-px bg-navy-500/50" />or<span className="flex-1 h-px bg-navy-500/50" /></div><div ref={gbtn} className="flex justify-center min-h-[44px]" /></>}
      </form>
    </div>);
}
