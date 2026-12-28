const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = process.env.SITE, LIVE = process.env.LIVE === 'live';
const BASE = LIVE ? 'https://livecard.in' : 'http://127.0.0.1:8080';
fs.mkdirSync('out', { recursive: true });
const MOCK = [{ id: 1, slug: 'lc9999999', status: 'published', content_json: { fields: { name: 'राजेश शर्मा', business: 'शर्मा इलेक्ट्रॉनिक्स', designation: 'प्रोपराइटर', mobile: '9876543210', whatsapp: '9876543210', email: 'rajesh@example.com', website: 'example.com', city: 'सहारनपुर' }, images: { photo: { url: 'https://img.test/p.png' }, logo: { url: 'https://img.test/l.png' } } } },
  { id: 2, slug: '', status: 'draft', content_json: { fields: { name: 'Rajesh Sharma Very Long Name For Testing Fit', business: 'Sharma Electronics and Home Appliances Pvt Ltd', mobile: '9876543210' }, images: {} } }];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const errs = [];
  async function page(mock) {
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('pageerror ' + e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
    await p.route('https://img.test/**', r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'image/png' }, body: fs.readFileSync(path.join(SITE, r.request().url().endsWith('l.png') ? 'studio/livecard-logo.png' : 'studio/vicard-icon.png')) }));
    if (mock) await p.addInitScript(m => { window.__PT_MOCK = m; }, MOCK);
    return p;
  }
  // 1) logged-out view (real supabase-js from CDN, no session)
  let p = await page(false);
  await p.goto(BASE + '/studio/protools/', { waitUntil: 'networkidle' }).catch(e => errs.push('goto ' + e.message));
  await p.waitForTimeout(2500);
  console.log('logged out: login card visible =', await p.isVisible('#login'));
  await p.screenshot({ path: 'out/1-loggedout.png' });
  await p.close();
  if (LIVE) {
    p = await page(true);
    await p.goto(BASE + '/studio/protools/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__ptReady, null, { timeout: 20000 }).catch(e => errs.push('ready ' + e.message));
    console.log('LIVE mock app visible', await p.isVisible('#app'));
    await p.click('.tab[data-t="wp"]'); await p.waitForTimeout(800); await p.screenshot({ path: 'out/L-wp.png', fullPage: true });
    await p.click('.tab[data-t="bg"]'); await p.waitForTimeout(800); await p.screenshot({ path: 'out/L-bg.png' });
    const hp = await (await p.request.get(BASE + '/studio/')).text();
    console.log('LIVE home row', hp.includes('id="c-pt"'), 'route', hp.includes("gq==='protools'"), 'render v', /render\.js\?v=20261228pt/.test(hp) || 'n/a');
    const r = await p.evaluate(async () => { await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/studio/render.js?v=20261228pt'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); const d = document.createElement('div'); document.body.prepend(d); StudioRender.render(d, 'visiting', { layout: 'band', palette: { ac: '#8b1a2b', bg: '#fdf6e8', fg: '#2b1a14' } }, { fields: { name: 'Test', mobile: '9876543210', telegram: '@abc_shop', xhandle: 'abc', booking: 'calendly.com/abc' } }, { demo: true }); return [...d.querySelectorAll('a')].map(a => a.href).filter(h => /t\.me|x\.com|calendly/.test(h)); });
    console.log('LIVE render links', JSON.stringify(r));
    const vj = await (await p.request.get(BASE + '/app/v.json?t=' + Date.now())).text(); console.log('LIVE app v.json', vj);
    const ph = await (await p.request.get(BASE + '/studio/protools/')).text(); console.log('LIVE protools has wallet+widget boxes', ph.includes('id="gw"'), ph.includes('id="wd"'), ph.includes('pt.js?v=3'));
    const sh = await (await p.request.get(BASE + '/studio/setup/')).text(); console.log('LIVE setup has #gw', sh.includes("id:'gw'"));
    console.log('LIVE gw visible for logged-out mock (should be false)', await p.isVisible('#gw'), 'widget (browser, should be false)', await p.isVisible('#wd'));
    const v = await p.request.get(BASE + '/v/LC9999999'); console.log('LIVE card page status', v.status());
    console.log('ERRORS', JSON.stringify(errs, null, 1)); await b.close(); return;
  }
  // 2) mocked card
  p = await page(true);
  await p.goto(BASE + '/studio/protools/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.__ptReady, null, { timeout: 15000 }).catch(e => errs.push('ready ' + e.message));
  console.log('app visible', await p.isVisible('#app'), 'picker visible', await p.isVisible('#pick'), 'warn', await p.isVisible('#warn'));
  await p.screenshot({ path: 'out/2-sig.png', fullPage: true });
  await p.click('#sig-copy'); await p.waitForTimeout(500);
  console.log('sig msg:', await p.textContent('#sig-m'));
  const clipHtml = await p.evaluate(async () => { try { const it = await navigator.clipboard.read(); for (const i of it) { if (i.types.includes('text/html')) return (await (await i.getType('text/html')).text()).slice(0, 200); } return 'no html'; } catch (e) { return 'err ' + e.message; } });
  console.log('clipboard html:', clipHtml);
  await p.click('#sig-txt'); await p.waitForTimeout(300);
  console.log('plain:', JSON.stringify(await p.evaluate(() => navigator.clipboard.readText())));
  for (const s of [1, 2]) { await p.click('#sig-st [data-s="' + s + '"]'); await p.waitForTimeout(200); await p.locator('#t-sig').screenshot({ path: 'out/2-sig-style' + s + '.png' }); }
  await p.click('.tab[data-t="bg"]'); await p.waitForTimeout(500);
  await p.screenshot({ path: 'out/3-bg.png', fullPage: true });
  for (const s of [0, 1, 2, 3]) { await p.click('#bg-st [data-s="' + s + '"]'); await p.waitForTimeout(200); const d = await p.evaluate(() => document.getElementById('bg-cv').toDataURL('image/png')); fs.writeFileSync('out/3-bg-full' + s + '.png', Buffer.from(d.split(',')[1], 'base64')); }
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(e => null), p.click('#bg-save')]);
  console.log('bg download:', dl ? dl.suggestedFilename() : 'NONE', await p.textContent('#bg-m'));
  await p.click('.tab[data-t="wp"]'); await p.waitForTimeout(500);
  await p.screenshot({ path: 'out/4-wp.png', fullPage: true });
  for (const s of [0, 1, 2, 3]) { await p.click('#wp-st [data-s="' + s + '"]'); await p.waitForTimeout(200); const d = await p.evaluate(() => document.getElementById('wp-cv').toDataURL('image/png')); fs.writeFileSync('out/4-wp-full' + s + '.png', Buffer.from(d.split(',')[1], 'base64')); }
  const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(e => null), p.click('#wp-save')]);
  console.log('wp download:', dl2 ? dl2.suggestedFilename() : 'NONE');
  // second card (draft, long name, no photo)
  await p.selectOption('#pick', '1'); await p.waitForTimeout(800);
  console.log('warn on draft', await p.isVisible('#warn'));
  let d = await p.evaluate(() => document.getElementById('wp-cv').toDataURL('image/png')); fs.writeFileSync('out/5-wp-draft.png', Buffer.from(d.split(',')[1], 'base64'));
  await p.click('.tab[data-t="bg"]'); await p.waitForTimeout(400);
  d = await p.evaluate(() => document.getElementById('bg-cv').toDataURL('image/png')); fs.writeFileSync('out/5-bg-draft.png', Buffer.from(d.split(',')[1], 'base64'));
  await p.click('.tab[data-t="sig"]'); await p.waitForTimeout(300); await p.locator('#t-sig').screenshot({ path: 'out/5-sig-draft.png' });
  // ?t=wp deep link
  const p2 = await page(true); await p2.goto(BASE + '/studio/protools/?t=wp', { waitUntil: 'networkidle' }); await p2.waitForTimeout(1500);
  console.log('deep link wp visible', await p2.isVisible('#t-wp'));
  // apphome tile
  const p3 = await page(false); await p3.goto(BASE + '/studio/apphome/', { waitUntil: 'networkidle' }).catch(() => { }); await p3.waitForTimeout(1500);
  console.log('apphome tile', await p3.locator('a[href="/studio/protools/"]').count());
  await p3.screenshot({ path: 'out/6-apphome.png', fullPage: true });
  const html = fs.readFileSync(path.join(SITE, 'studio/index.html'), 'utf8');
  console.log('home row', html.includes('id="c-pt"'), 'go route', html.includes("gq==='protools'"));
  console.log('ERRORS', JSON.stringify(errs, null, 1));
  await b.close();
})();
