#!/usr/bin/env node
// On-site monitoring agent. Run on any always-on computer INSIDE your network (a PC, Raspberry Pi, server).
// It pings every device IP registered in the system and reports real results to the API.
//   SERVER_URL=https://your-app.vercel.app AGENT_KEY=<same as server> node agent/monitor.js
// Optional: INTERVAL=60 (seconds), CONCURRENCY=20
const { execFile } = require('child_process');
const SERVER = (process.env.SERVER_URL || 'http://localhost:3001').replace(/\/$/, '');
const KEY = process.env.AGENT_KEY, INTERVAL = (+process.env.INTERVAL || 60) * 1000, CONC = +process.env.CONCURRENCY || 20;
if (!KEY) { console.error('AGENT_KEY is required'); process.exit(1); }
const win = process.platform === 'win32';
const ping = (ip) => new Promise((resolve) => {
  if (!/^[0-9a-fA-F:.]+$/.test(ip)) return resolve({ online: false });
  const t0 = Date.now();
  execFile('ping', win ? ['-n', '1', '-w', '1500', ip] : ['-c', '1', '-W', '2', ip], { timeout: 5000 }, (err, out) => {
    const m = /time[=<]([\d.]+)\s*ms/i.exec(out || ''); resolve({ online: !err && !/unreachable|timed out/i.test(out || ''), latency_ms: m ? +m[1] : Date.now() - t0 });
  });
});
async function cycle() {
  const h = { 'x-agent-key': KEY, 'content-type': 'application/json' };
  const { targets } = await (await fetch(SERVER + '/api/agent/targets', { headers: h })).json();
  const results = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(CONC, targets.length) }, async () => { while (i < targets.length) { const t = targets[i++]; results.push({ id: t.id, ...(await ping(t.ip_address)) }); } }));
  for (let k = 0; k < results.length; k += 200) await fetch(SERVER + '/api/agent/report', { method: 'POST', headers: h, body: JSON.stringify({ results: results.slice(k, k + 200) }) });
  console.log(new Date().toISOString(), `checked ${results.length} devices, ${results.filter((r) => r.online).length} online`);
}
(async function loop() { try { await cycle(); } catch (e) { console.error('cycle failed:', e.message); } setTimeout(loop, INTERVAL); })();
