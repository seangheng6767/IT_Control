// Browser smoke test. Needs: API serving built client on :3001 (SERVE_CLIENT=true), playwright installed.
const { chromium } = require(process.env.PW_PATH || 'playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = []; page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); }); page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  const base = process.env.BASE || 'http://localhost:3001'; let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
  await page.goto(base); await page.fill('#u', 'admin'); await page.fill('#p', 'Admin@12345'); await page.click('button:has-text("Sign in")');
  await page.waitForSelector('text=Dashboard', { timeout: 10000 });
  ok(await page.locator('text=Registered devices').count() > 0, 'dashboard shows stats');
  await page.screenshot({ path: '/tmp/shot-dashboard.png' });
  const routes = ['/departments', '/devices', '/maintenance', '/network', '/operations', '/notifications', '/logs', '/computer-services', '/users', '/login-control', '/admin'];
  for (const r of routes) { await page.click(`nav a[href="${r}"]`); await page.waitForTimeout(700); const t = await page.locator('main').innerText(); ok(t.length > 40 && !/Internal server error|Unexpected/.test(t), 'page ' + r); }
  await page.click('nav a[href="/devices"]'); await page.waitForSelector('table'); await page.fill('input[placeholder^="Search"]', 'Printer-REG'); await page.waitForTimeout(800);
  ok((await page.locator('tbody tr').count()) === 1, 'device search filters to 1 row');
  await page.click('button:has-text("Add")'); await page.fill('#f_name', 'UI Test PC'); await page.fill('#f_asset_id', 'UI-001'); await page.fill('#f_ip_address', '10.1.1.9'); await page.click('button:has-text("Save")'); await page.waitForTimeout(800);
  await page.fill('input[placeholder^="Search"]', 'UI-001'); await page.waitForTimeout(800); ok((await page.locator('tbody tr').count()) === 1, 'device created via UI and persisted');
  await page.reload(); await page.waitForSelector('table'); await page.fill('input[placeholder^="Search"]', 'UI-001'); await page.waitForTimeout(800); ok((await page.locator('tbody tr').count()) === 1, 'persists after refresh');
  page.on('dialog', (d) => d.accept()); await page.click('button[title="Delete"]'); await page.click('button:has-text("Delete"):not([title])'); await page.waitForTimeout(800);
  ok((await page.locator('tbody tr').count()) === 0, 'device deleted with confirmation');
  await page.click('nav a[href="/floor-plan"]'); await page.waitForSelector('canvas', { timeout: 15000 }); await page.waitForTimeout(2500); await page.screenshot({ path: '/tmp/shot-campus.png' });
  ok(await page.locator('canvas').count() === 1, '3D campus canvas rendered');
  // click on a building near center region via label text
  await page.locator('text=Main Office').first().click({ force: true }).catch(() => {}); await page.waitForTimeout(500);
  ok(await page.locator('text=Floor 1').count() > 0, 'building selection opens floor selector');
  await page.click('button:has-text("Floor 1")'); await page.waitForTimeout(1500); await page.screenshot({ path: '/tmp/shot-floor.png' });
  await page.click('nav a[href="/department-floorplan"]'); await page.waitForSelector('canvas', { timeout: 15000 }); await page.waitForTimeout(2500); await page.screenshot({ path: '/tmp/shot-office.png' });
  ok(await page.locator('text=Back to buildings').count() > 0, 'department floorplan page');
  await page.locator('button:has-text("Sign out"), button[title="Sign out"]').first().click(); await page.waitForSelector('#u');
  ok(true, 'logout');
  await page.fill('#u', 'staff.user'); await page.fill('#p', 'Demo@12345'); await page.click('button:has-text("Sign in")'); await page.waitForSelector('text=Dashboard');
  ok((await page.locator('nav a[href="/users"]').count()) === 0 && (await page.locator('nav a[href="/logs"]').count()) === 0, 'normal user does not see admin menu items');
  await page.goto(base + '/users'); await page.waitForTimeout(800); ok(await page.locator('text=do not have permission').count() > 0, 'normal user blocked from /users route');
  console.log('console errors:', errors.slice(0, 8)); await browser.close(); process.exit(fails ? 1 : 0);
})();
