// 28 Dec 2026 full-system check (John: "Pure system ko check kar lena"). Read only: opens every page of livecard.in
// as a visitor on a phone, inside the app (WebView) and on a computer; records JS crashes, missing files and wide pages.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = 'https://livecard.in', SRC = process.env.SRC;
const pages = new Set(['/', '/store/', '/store/pvc-smart-card/', '/store/nfc-smart-card/', '/v/livecard', '/v/LC9999999', '/getapp/', '/partner/', '/join/?r=TEST', '/lead/', '/apply/']);
for (const [dir, pre] of [['studio', '/studio/'], ['dyname', '/']]) {
  for (const f of fs.readdirSync(path.join(SRC, dir))) {
    const p = path.join(SRC, dir, f);
    if (fs.statSync(p).isDirectory() && fs.existsSync(path.join(p, 'index.html'))) pages.add(pre + f + '/');
  }
}
if (process.env.ONLY) { pages.clear(); process.env.ONLY.split(',').forEach((x) => pages.add(x)); }
const DEV = {
  phone: { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Phone) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36' },
  app: { viewport: { width: 393, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Phone; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 LiveCardApp' },
  pc: { viewport: { width: 1366, height: 800 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' },
};
const devs = (process.env.DEVS || 'phone,app,pc').split(',');
(async () => {
  const b = await chromium.launch(); const out = []; fs.mkdirSync('out/shots', { recursive: true });
  for (const dv of devs) {
    const ctx = await b.newContext(DEV[dv]);
    await ctx.addInitScript(() => { try { localStorage.setItem('lc_notrack', '1'); } catch (e) { } });
    if (dv === 'app') await ctx.addInitScript(() => { window.ViNative = window.ViNative || { versionCode: function () { return 999 } }; });
    // never let a test page talk to Razorpay / payment / mail endpoints
    await ctx.route(/checkout\.razorpay\.com|api\.razorpay\.com/, (r) => r.abort());
    const list = [...pages].filter((p) => dv === 'phone' || (!/printer|admin|setup|qrscan|kits|partners|dailyposts|socialpost|carddesigns|digital-visiting-card-|blog/.test(p) && (dv === 'app' ? /^\/studio\/|^\/v\//.test(p) : !/^\/studio\/./.test(p))));
    for (const p of list) {
      const pg = await ctx.newPage(), errs = [], bad = [], cons = [];
      pg.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 160)));
      pg.on('console', (m) => { if (m.type() === 'error') cons.push(m.text().slice(0, 160)); });
      pg.on('response', (r) => { const u = r.url(); if (r.status() >= 400 && /livecard\.in/.test(u) && !/smoke=|\/rest\/v1\//.test(u)) bad.push(r.status() + ' ' + u.replace(SITE, '').slice(0, 100)); });
      pg.on('requestfailed', (r) => { const u = r.url(); if (/livecard\.in\/[^?]*\.(js|css)/.test(u)) bad.push('FAIL ' + u.replace(SITE, '').slice(0, 100)); });
      let st = 0, wide = false, txt = '', err = '';
      try {
        const r = await pg.goto(SITE + p + (p.includes('?') ? '&' : '?') + 'fc=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 45000 });
        st = r ? r.status() : 0;
        await pg.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
        await pg.waitForTimeout(2500);
        txt = ((await pg.evaluate(() => document.body ? document.body.innerText : '')) || '').replace(/\s+/g, ' ').slice(0, 140);
        wide = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 8);
        if (dv === 'phone') await pg.screenshot({ path: 'out/shots/' + (p.replace(/[^a-z0-9]+/gi, '_') || 'home') + '.png' });
      } catch (e) { err = String(e.message || e).slice(0, 120); }
      out.push({ dv, p, st, errs, bad, cons: cons.filter((c) => !/401|403|Failed to load resource|permission|JWT|not admin|forbidden|not_allowed/i.test(c)).slice(0, 4), wide: wide && dv !== 'pc', txt, err });
      await pg.close();
    }
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync('out/result.json', JSON.stringify(out, null, 1));
  const prob = out.filter((x) => x.err || x.st >= 400 || x.errs.length || x.bad.length || x.wide || x.cons.length);
  fs.writeFileSync('out/problems.json', JSON.stringify(prob, null, 1));
  console.log('pages', out.length, 'with problems', prob.length);
})();
