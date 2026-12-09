import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from './api';
const A = createContext(null);
export const useAuth = () => useContext(A);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); const [loading, setLoading] = useState(!!getToken()); const [settings, setSettings] = useState({}); const [pub, setPub] = useState({});
  const logout = useCallback(async (call = true) => { if (call && getToken()) { try { await api.post('/auth/logout'); } catch { /* ignore */ } } setToken(null); setUser(null); }, []);
  const refreshSettings = useCallback(async () => { try { setSettings(await api.get('/settings')); } catch { /* ignore */ } }, []);
  useEffect(() => { setUnauthorizedHandler(() => logout(false)); }, [logout]);
  useEffect(() => { api.get('/public-settings').then(setPub).catch(() => {}); }, []);
  useEffect(() => { if (!getToken()) return; api.get('/auth/me').then((d) => { setUser(d.user); return refreshSettings(); }).catch(() => setToken(null)).finally(() => setLoading(false)); }, [refreshSettings]);
  const login = async (username, password) => { const d = await api.post('/auth/login', { username, password }); setToken(d.token); setUser(d.user); await refreshSettings(); };
  const loginGoogle = async (credential) => { const d = await api.post('/auth/google', { credential }); setToken(d.token); setUser(d.user); await refreshSettings(); };
  const sys = (user ? settings.system : pub.system) || {};
  return <A.Provider value={{ user, loading, login, loginGoogle, googleClientId: pub.googleClientId, logout, settings, refreshSettings, sys }}>{children}</A.Provider>;
}
