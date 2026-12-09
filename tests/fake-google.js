// Test helper: stands in for Google's tokeninfo endpoint. Credential "tok:<email>" is accepted.
require('http').createServer((req, res) => {
  const t = new URL(req.url, 'http://x').searchParams.get('id_token') || '';
  if (!t.startsWith('tok:')) { res.writeHead(400); return res.end('{"error":"invalid_token"}'); }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'test-client', email: t.slice(4), email_verified: 'true', name: 'Test User', exp: String(Math.floor(Date.now() / 1000) + 3600) }));
}).listen(3999, () => console.log('fake google on 3999'));
