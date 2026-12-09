let onUnauthorized = () => {};
export const setUnauthorizedHandler = (f) => { onUnauthorized = f; };
export const getToken = () => sessionStorage.getItem('itcs_token');
export const setToken = (t) => (t ? sessionStorage.setItem('itcs_token', t) : sessionStorage.removeItem('itcs_token'));
async function req(method, path, body) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: 'Bearer ' + getToken() } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await r.text(); let data; try { data = text ? JSON.parse(text) : {}; } catch { data = { error: 'Unexpected server response' }; }
  if (!r.ok) { if (r.status === 401 && getToken()) onUnauthorized(); const e = new Error(data.error || `Request failed (${r.status})`); e.status = r.status; throw e; }
  return data;
}
const qs = (p) => { const u = new URLSearchParams(); Object.entries(p || {}).forEach(([k, v]) => v !== '' && v != null && u.set(k, v)); const s = u.toString(); return s ? '?' + s : ''; };
export const api = {
  get: (path, params) => req('GET', path + qs(params)), post: (p, b) => req('POST', p, b ?? {}), put: (p, b) => req('PUT', p, b), del: (p) => req('DELETE', p),
  async download(path, params, filename) {
    const r = await fetch('/api' + path + qs(params), { headers: { Authorization: 'Bearer ' + getToken() } });
    if (!r.ok) throw new Error('Download failed');
    const blob = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  upload: (file) => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => req('POST', '/files', { name: file.name, mime: file.type, data: String(fr.result).split(',')[1] }).then(resolve, reject);
    fr.onerror = () => reject(new Error('Could not read file')); fr.readAsDataURL(file);
  }),
};
