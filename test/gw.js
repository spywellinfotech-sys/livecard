const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = process.env.SITE; const BASE = 'http://127.0.0.1:8080';
fs.mkdirSync('out', { recursive: true });
const MOCK = [{ id: '11111111-1111-1111-1111-111111111111', slug: 'lc9999999', status: 'published', content_json: { fields: { name: 'राजेश शर्मा', business: 'शर्मा इलेक्ट्रॉनिक्स', mobile: '9876543210' }, images: {} } },
  { id: '22222222-2222-2222-2222-222222222222', slug: '', status: 'draft', content_json: { fields: { name: 'ड्राफ़्ट कार्ड', mobile: '9876543210' }, images: {} } }];
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  async function pg(init, arg) { const p = await ctx.newPage(); p.on('pageerror', e => errs.push('pageerror ' + e.message)); if (init) await p.addInitScript(init, arg); return p; }
  // 1) protools, real lc_gw_pub (off) -> no wallet box
  let p = await pg(m => { window.__PT_MOCK = m; }, MOCK);
  await p.goto(BASE + '/studio/protools/', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__ptReady, null, { timeout: 15000 }).catch(e => errs.push('ready1')); await p.waitForTimeout(2500);
  console.log('real pub: wallet box visible =', await p.isVisible('#gw'));
  await p.close();
  // 2) protools with wallet on (mock)
  p = await pg(m => { window.__PT_MOCK = m; window.__PT_MOCK_GW = 'all'; }, MOCK);
  await p.goto(BASE + '/studio/protools/', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__ptReady, null, { timeout: 15000 }).catch(e => errs.push('ready2')); await p.waitForTimeout(800);
  console.log('mock on: wallet box visible =', await p.isVisible('#gw'));
  await p.screenshot({ path: 'out/gw-protools.png' });
  await p.click('#gw-b'); await p.waitForTimeout(500);
  console.log('click msg:', await p.textContent('#gw-m'), 'url:', await p.evaluate(() => window.__gwLast));
  await p.selectOption('#pick', '1'); await p.waitForTimeout(600); await p.click('#gw-b'); await p.waitForTimeout(300);
  console.log('draft msg:', await p.textContent('#gw-m'));
  await p.close();
  // 2b) widget in the app (mocked ViNative)
  p = await pg(m => { window.__PT_MOCK = m; window.__WD = []; window.ViNative = { isPlay: () => false, versionCode: () => 99999, isAdminApp: () => false, setWidget: (b, n, u) => { window.__WD.push([b.length, n, u]); return true; }, pinWidget: () => true, widgetCount: () => 1 }; }, MOCK);
  await p.goto(BASE + '/studio/protools/', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__ptReady, null, { timeout: 15000 }).catch(e => errs.push('ready3')); await p.waitForTimeout(800);
  console.log('widget box visible', await p.isVisible('#wd'), 'auto refresh calls', JSON.stringify(await p.evaluate(() => window.__WD.map(x => [x[0] > 5000, x[1], x[2]]))));
  await p.click('#wd-b'); await p.waitForTimeout(300);
  console.log('widget msg', await p.textContent('#wd-m'));
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); return null; });
  await p.screenshot({ path: 'out/wd-protools.png' });
  await p.close();
  p = await pg(m => { window.__PT_MOCK = m; }, MOCK);
  await p.goto(BASE + '/studio/protools/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
  console.log('browser: widget box visible', await p.isVisible('#wd'));
  await p.close();
  // 3) setup page with a mocked admin session and mocked database
  const SET = [];
  p = await pg(() => { localStorage.setItem('spywell-studio-auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: 'u1', email: 'a@b.c', aud: 'authenticated', role: 'authenticated' } })); });
  await p.route('https://rxhanrtoaplwphmwpgqg.supabase.co/**', async r => {
    const u = r.request().url();
    const send = o => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    if (/rpc\/studio_is_admin/.test(u)) return send(true);
    if (/rpc\/lc_gw_admin_info/.test(u)) return send({ issuer: '3388000000022222222', email: 'lc@p.iam.gserviceaccount.com', key_set: true, mode: 'test', ready: true, adds: 3, adds_7d: 2, cards: 2 });
    if (/rpc\/lc_gw_admin_set/.test(u)) { SET.push(r.request().postData()); return send({ ok: true }); }
    if (/functions\/v1\/lc-gwallet/.test(u)) return send({ ok: true, pass: { cardTitle: { defaultValue: { value: 'शर्मा इलेक्ट्रॉनिक्स' } }, header: { defaultValue: { value: 'राजेश शर्मा' } }, subheader: { defaultValue: { value: 'प्रोपराइटर' } }, textModulesData: [{ header: 'मोबाइल', body: '+91 98765 43210' }], barcode: { value: 'https://livecard.in/v/LC9999999' } } });
    if (/rpc\//.test(u)) return send({});
    if (/functions\/v1\//.test(u)) return send({});
    if (/auth\/v1\//.test(u)) return send({ id: 'u1', email: 'a@b.c', aud: 'authenticated' });
    return send([]);
  });
  await p.route('https://dns.google/**', r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{}' }));
  await p.goto(BASE + '/studio/setup/#gw', { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
  console.log('setup gw section', await p.locator('#gw').count());
  if (await p.locator('#gw').count()) {
    await p.locator('#gw').scrollIntoViewIfNeeded();
    await p.locator('#gw').screenshot({ path: 'out/gw-setup.png' });
    await p.locator('#gw button', { hasText: 'पास कैसा दिखेगा' }).click(); await p.waitForTimeout(800);
    await p.locator('#gw').screenshot({ path: 'out/gw-setup-preview.png' });
    await p.locator('#gw input[type=file]').setInputFiles({ name: 'sa.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ type: 'service_account', client_email: 'lc@p.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----\n' })) });
    await p.waitForTimeout(500);
    await p.locator('#gw button', { hasText: 'सेव' }).first().click(); await p.waitForTimeout(800);
    await p.locator('#gw button', { hasText: 'सबके लिए' }).click(); await p.waitForTimeout(800);
    console.log('set calls', JSON.stringify(SET.map(x => { try { const j = JSON.parse(x).p; return Object.keys(j).join('+') + (j.mode ? '=' + j.mode : ''); } catch (e) { return x; } })));
  }
  await p.screenshot({ path: 'out/gw-setup-full.png', fullPage: true });
  console.log('ERRORS', JSON.stringify(errs, null, 1)); await b.close();
})();
