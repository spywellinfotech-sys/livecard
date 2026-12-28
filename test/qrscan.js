// LiveCard original QR code test (28 Dec 2026). Local mode: serves the website branch; LIVE=live: checks livecard.in.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = process.env.SITE, LIVE = process.env.LIVE === 'live';
const BASE = LIVE ? 'https://livecard.in' : 'http://127.0.0.1:8080';
const GOOD = process.env.GOOD || 'k28850b90', BAD = 'k28850b91', SLUG = 'livecard', LC = 'LC9999999-2';
fs.mkdirSync('out', { recursive: true });
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function page(vid, extra) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('pageerror ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|favicon/.test(m.text())) errs.push('console ' + m.text()); });
    await p.addInitScript(v => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch (e) { } if (v) try { localStorage.setItem('sv_vid', v); localStorage.removeItem('lc_geo'); } catch (e) { }
      window.__origSeen = 0; new MutationObserver(() => { if (document.getElementById('lc-orig')) window.__origSeen = 1; }).observe(document, { childList: true, subtree: true }); }, vid);
    await p.route('https://get.geojs.io/**', r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ city: 'QRTestCity', region: 'QRTestRegion', country: 'India' }) }));
    const rpcs = [];
    p.on('request', q => { if (/\/rest\/v1\/rpc\/lc_qr_scan/.test(q.url())) rpcs.push(q.postData()); });
    p.rpcs = rpcs;
    if (extra) await extra(p);
    return p;
  }
  async function viewTest(name, url, vid) {
    const p = await page(vid);
    await p.goto(url, { waitUntil: 'domcontentloaded' }).catch(e => errs.push('goto ' + e.message));
    await p.waitForTimeout(9000);
    const u = p.url();
    log(name, '| final url:', u, '| code in url:', /[?&]o=/.test(u), '| Original mark:', await p.evaluate(() => window.__origSeen), '| scan rpc sent:', p.rpcs.length, p.rpcs[0] || '');
    await p.screenshot({ path: 'out/' + name + '.png' });
    await p.context().close();
  }
  const VIEW = LIVE ? BASE + '/v/' + LC : BASE + '/studio/view/?t=v&s=' + SLUG;
  await viewTest('1-good-code', VIEW + (LIVE ? '?' : '&') + 'o=' + GOOD, 'qrtestvis1');
  await viewTest('2-wrong-code', VIEW + (LIVE ? '?' : '&') + 'o=' + BAD, 'qrtestvis2');
  await viewTest('3-no-code', VIEW, 'qrtestvis3');
  // kit / NFC links must stay as before (not activated kit -> activation page)
  for (const k of [['4-kit-nfc', LIVE ? BASE + '/n/4nwmwfp5cfp6tt' : BASE + '/studio/nfc/r/?t=4nwmwfp5cfp6tt'], ['5-kit-lck', LIVE ? BASE + '/lckh4e6aha8' : BASE + '/studio/nfc/r/?t=lckh4e6aha8&q=1'], ['5b-kit-printed-QR', BASE + (LIVE ? '/LCKH4E6AHA8' : '/studio/nfc/r/?t=lckh4e6aha8&q=1')], ['5c-kit-nfc-write-link', BASE + (LIVE ? '/LCK5QZWSFA3?n=1' : '/studio/nfc/r/?t=lck5qzwsfa3&n=1')]]) {
    const p = await page('qrtestkit');
    await p.goto(k[1], { waitUntil: 'domcontentloaded' }).catch(e => errs.push('goto ' + e.message));
    await p.waitForTimeout(6000);
    log(k[0], '| final url:', p.url(), '| activate page:', /\/studio\/activate\/\?t=(4nwmwfp5cfp6tt|2anr2k57k9p3cr)/.test(p.url()));
    await p.screenshot({ path: 'out/' + k[0] + '.png' }); await p.context().close();
  }
  if (!LIVE) {
    // LCQR draws the paid QR with the code, text stays plain
    const p = await page('', async (pg) => { await pg.route(BASE + '/__q.html', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>' })); });
    await p.goto(BASE + '/__q.html', { waitUntil: 'domcontentloaded' }).catch(() => { });
    await p.addScriptTag({ url: BASE + '/studio/qr.js' }); await p.addScriptTag({ url: BASE + '/studio/lc-qr.js?v=t' + Date.now() });
    await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js' });
    const r = await p.evaluate(async () => {
      const fake = { rpc: () => Promise.resolve({ data: { ok: true, why: 'card', uno: 7, store: '/store/', qk: 'a1234abcd', qs: 'LC1234567', sl: 'LC1234567' } }) };
      await LCQR.tier(fake, 'x1');
      const out = {};
      for (const u of ['https://livecard.in/v/LC1234567', 'https://livecard.in/v/LC1234567?src=qr', 'https://livecard.in/v/LC7654321']) {
        const c = document.createElement('canvas'); await LCQR.draw(c, u, 900, 'paid', { uno: 7 });
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); const q = jsQR(d.data, c.width, c.height); out[u] = q ? q.data : 'no-decode';
      }
      const fc = document.createElement('canvas'); await LCQR.draw(fc, 'https://livecard.in/v/LC1234567', 900, 'free'); const fd = fc.getContext('2d').getImageData(0, 0, fc.width, fc.height); const fq = jsQR(fd.data, fc.width, fc.height); out.free = fq ? fq.data : 'no-decode';
      return out;
    });
    log('6-LCQR', JSON.stringify(r));
    await p.context().close();
    // admin page with mocked data
    const a = await page('', async (pg) => {
      await pg.addInitScript(() => { localStorage.setItem('spywell-studio-auth', JSON.stringify({ access_token: 'x.eyJzdWIiOiIxIn0.y', refresh_token: 'r', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'a@b.c' } })); });
      pg.blocks = [];
      await pg.route('**/rest/v1/rpc/**', async (r) => { const n = r.request().url().split('/rpc/')[1].split('?')[0];
        const now = new Date().toISOString();
        if (n === 'studio_is_admin') return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' });
        if (n === 'lc_qr_suspects') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ since: '2026-12-28T15:00:00Z', min: 5, rows: [
          { uid: 'u1', design: 'd1', lc: 'LC0001234', title: 'राजेश इलेक्ट्रॉनिक्स', name: 'राजेश शर्मा', mobile: '9876543210', direct: 14, last: now, warned: now, blocked: false, scans: 0 },
          { uid: 'u2', design: 'd2', lc: 'LC0001235', title: 'Test Shop', name: 'Amit', mobile: '9876500000', bad: 3, last: now, blocked: false, scans: 2 },
          { uid: 'u3', design: 'd3', lc: 'LC0001236', title: 'Old', name: 'Suresh', mobile: '', direct: 7, last: now, blocked: true, scans: 1 }] }) });
        if (n === 'studio_admin_set_block') { pg.blocks.push(r.request().postData()); return r.fulfill({ status: 204, body: '' }); }
        return r.fulfill({ status: 200, contentType: 'application/json', body: 'null' }); });
    });
    await a.goto(BASE + '/studio/qrscan/', { waitUntil: 'networkidle' }).catch(e => errs.push('goto ' + e.message));
    await a.waitForTimeout(2500); await a.screenshot({ path: 'out/7-admin.png', fullPage: true });
    const bt = a.locator('button.b.sus').first(); await bt.click(); await a.waitForTimeout(300); log('7-admin first press text:', await bt.textContent()); await bt.click(); await a.waitForTimeout(1500);
    log('7-admin rows:', await a.locator('.c.a').count(), '| suspend call:', JSON.stringify(a.blocks));
    await a.screenshot({ path: 'out/7-admin-after.png', fullPage: true }); await a.context().close();
    // warning for a flagged user
    const w = await page('', async (pg) => {
      await pg.addInitScript(() => { localStorage.setItem('spywell-studio-auth', JSON.stringify({ access_token: 'x.eyJzdWIiOiIxIn0.y', expires_at: 4102444800 })); localStorage.removeItem('lc_qrwarn_at'); });
      await pg.route('**/rest/v1/rpc/lc_qr_warn_me', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ warn: true, lc: 'LC0001234', store: '/store/' }) }));
      await pg.route(BASE + '/__w.html', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:sans-serif;background:#fff7ec"><h2 style="padding:20px">LiveCard डैशबोर्ड</h2><script src="/studio/lc-qrwarn.js?v=1"></script></body></html>' }));
    });
    await w.goto(BASE + '/__w.html', { waitUntil: 'load' }); await w.waitForTimeout(3500);
    log('8-warning shown:', await w.isVisible('#lc-qrwarn'), '| buy link:', await w.getAttribute('#lc-qrwarn a', 'href').catch(() => ''));
    await w.screenshot({ path: 'out/8-warning.png' }); await w.context().close();
    // insights section (drawIns from the dashboard with sample data)
    const src = fs.readFileSync(path.join(SITE, 'studio/index.html'), 'utf8');
    function fn(name) { const i = src.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } } return ''; }
    const clk = (/var CLK=\{[^}]*\}/.exec(src) || ['var CLK={}'])[0];
    const code = "var RC='#d4141c',RTR='#f3dcdb';\n" + ['mk', 'mtile', 'ring', 'hbar', 'drawIns'].map(fn).join('\n') + '\n' + clk + ';';
    const ip = await page('');
    await ip.route(BASE + '/__i.html', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--mut:#7a6a6a}.k{color:#7a6a6a;font-size:12px}body{font-family:sans-serif;background:#fff7f6;padding:10px}</style></head><body><div id="b"></div></body></html>' }));
    await ip.goto(BASE + '/__i.html');
    const now = Date.now();
    await ip.evaluate(({ code, now }) => { (0, eval)(code); drawIns(document.getElementById('b'), { card: { total: 40, unique: 22, today: 3, last7: 18, clicks: { call: 5 } } }, { days: [], qr: { total: 12, unique: 9, today: 2, last7: 7, by: [{ s: 'k', n: 6 }, { s: 'a', n: 4 }, { s: 's', n: 2 }], cities: [{ c: 'Saharanpur', n: 7 }, { c: 'Dehradun', n: 3 }], recent: [{ t: new Date(now - 6e5).toISOString(), s: 'k', c: 'Saharanpur' }, { t: new Date(now - 864e5).toISOString(), s: 'a', c: 'Dehradun' }] } }); }, { code, now }).catch(e => errs.push('drawIns ' + e.message));
    log('9-insights has QR section:', (await ip.textContent('#b')).includes('LiveCard QR स्कैन'));
    await ip.screenshot({ path: 'out/9-insights.png', fullPage: true }); await ip.context().close();
  } else {
    const p = await page('');
    for (const u of ['/studio/lc-qr.js?v=20261228o', '/studio/lc-qrwarn.js?v=1', '/studio/qrscan/', '/studio/', '/studio/app/']) { const r = await p.request.get(BASE + u); const t = await r.text(); log('LIVE', u, r.status(), u === '/studio/' ? 'warn tag ' + t.includes('lc-qrwarn.js') + ' lcQrO ' + t.includes('lcQrO') + ' QR section ' + t.includes('LiveCard QR स्कैन') : u === '/studio/app/' ? 'QR card ' + t.includes('LiveCard QR स्कैन') : u.indexOf('lc-qr.js') >= 0 ? 'addO ' + t.includes('function addO') : ''); }
    const r404 = await (await p.request.get(BASE + '/zz-qr-404-check/')).text(); log('LIVE 404 forwards o:', r404.includes("get('o')"));
    await p.context().close();
  }
  log('ERRORS', JSON.stringify(errs, null, 1));
  await b.close();
})();
