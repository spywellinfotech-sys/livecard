const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = process.env.SITE || 'site/public', OUT = 'out', BASE = 'http://localhost:8080';
const SB = 'https://rxhanrtoaplwphmwpgqg.supabase.co', BUCKET = SB + '/storage/v1/object/public/studio-assets/';
const PHOTO = fs.readFileSync(path.join(SITE, 'studio/livecard-mark.png'));
const ROW = { slug: 'nt-test', user_id: 'u-test', template_id: null, product_type: 'visiting', title: 'टेस्ट', status: 'published',
  content_json: { fields: { name: 'सुरेश चंद', designation: 'ग्राम प्रधान', business: 'ग्राम पंचायत रामपुर, सहारनपुर', mobile: '9876543210', whatsapp: '9876543210', about: 'पिछले 10 साल से गाँव की सेवा में।', achievements: 'गाँव में पक्की सड़क बनवाई\nपानी की नई टंकी लगवाई\nस्कूल में शौचालय', address: 'पंचायत भवन, रामपुर', city: 'सहारनपुर', since: '2015' },
    services: ['पेंशन फ़ॉर्म में मदद | हर सोमवार', 'राशन कार्ड'], highlights: ['हर घर नल', 'साफ़ गलियाँ'], style: { kind: 'neta', site: true }, images: { photo: { url: BUCKET + 'test/p.png', size: 108, pos: 50 }, g1: { url: BUCKET + 'test/g1.png', size: 0, pos: 50 } } } };
const BIZ = JSON.parse(JSON.stringify(ROW)); BIZ.slug = 'biz-test'; BIZ.content_json.style = { site: true }; BIZ.content_json.fields.business = 'शर्मा इलेक्ट्रॉनिक्स';
const R = { pages: {} };
async function mock(ctx) {
  await ctx.route(SB + '/rest/v1/**', async (rt) => {
    const u = rt.request().url(), acc = (rt.request().headers()['accept'] || '');
    let row = null; if (/studio_designs/.test(u)) { if (/nt-test/.test(u)) row = ROW; else if (/biz-test/.test(u)) row = BIZ; }
    if (/\/rpc\//.test(u)) return rt.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    if (acc.indexOf('object') >= 0) { if (row) return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(row) }); return rt.fulfill({ status: 406, contentType: 'application/json', body: '{"code":"PGRST116","message":"none"}' }); }
    return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(row ? [row] : []) });
  });
  await ctx.route(SB + '/storage/**', (rt) => rt.fulfill({ status: 200, contentType: 'image/png', body: PHOTO, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://wsrv.nl/**', (rt) => rt.fulfill({ status: 200, contentType: 'image/png', body: PHOTO, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(SB + '/auth/**', (rt) => rt.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
}
async function page(ctx, name, url, fn) {
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push('pageerror: ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  const r = { url, errs }; R.pages[name] = r;
  try { await pg.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await pg.waitForTimeout(2500); await fn(pg, r); }
  catch (e) { r.fail = String(e).slice(0, 400); }
  try { r.overflow = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); } catch (e) { }
  try { await pg.screenshot({ path: OUT + '/' + name + '.png', fullPage: !!r.full }); } catch (e) { }
  await pg.close();
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; Phone) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36' });
  await mock(ctx);
  await page(ctx, 'landing', '/dyname/janpratinidhi/', async (pg, r) => { r.full = true; r.canvas = await pg.evaluate(() => { const c = document.getElementById('demo'); const d = c.getContext('2d').getImageData(c.width / 2, c.height - 60, 1, 1).data; return Array.from(d); }); });
  await page(ctx, 'janseva-np', '/studio/janseva/?t=np', async (pg, r) => {
    await pg.fill('#np-n', 'सुरेश चंद'); await pg.fill('#np-p', 'ग्राम प्रधान'); await pg.fill('#np-a', 'रामपुर, सहारनपुर'); await pg.fill('#np-o', 'जनसेवा समिति');
    await pg.waitForTimeout(2500); await pg.locator('#np-cv').screenshot({ path: OUT + '/strip-preview.png' });
    await pg.click('#np-png'); await pg.waitForSelector('#np-res img', { timeout: 15000 }); r.png = await pg.evaluate(() => { const i = document.querySelector('#np-res img'); return [i.naturalWidth, i.naturalHeight]; });
    await pg.setInputFiles('#np-photo', path.join(SITE, 'dyname/banner.jpg')); await pg.waitForTimeout(2500); r.photo = await pg.evaluate(() => { const i = document.querySelector('#np-res img'); return i ? [i.naturalWidth, i.naturalHeight] : null; });
    await pg.locator('#np-res img').screenshot({ path: OUT + '/strip-on-photo.png' }).catch(() => { });
    r.video = await pg.evaluate(async () => {
      const cv = document.createElement('canvas'); cv.width = 360; cv.height = 640; const c = cv.getContext('2d'), st = cv.captureStream(30), rec = new MediaRecorder(st, { mimeType: 'video/webm' }), ch = [];
      rec.ondataavailable = e => ch.push(e.data); const done = new Promise(r => rec.onstop = r); rec.start(200); const t0 = performance.now();
      await new Promise(res => { (function f() { const t = (performance.now() - t0) / 1000; c.fillStyle = 'hsl(' + (t * 90) + ',60%,40%)'; c.fillRect(0, 0, 360, 640); if (t > 2.5) return res(); requestAnimationFrame(f); })(); });
      rec.stop(); await done; const src = new File(ch, 'v.webm', { type: 'video/webm' });
      try { const o = { name: 'सुरेश चंद', post: 'ग्राम प्रधान', area: 'रामपुर', org: 'समिति', c1: '#0b2a6b', c2: '#f5b301' }; const t1 = performance.now(); const out = await JS.burnVideo(src, o, null, 180); return { type: out.type, size: out.size, secs: Math.round(performance.now() - t1) / 1000 }; } catch (e) { return { err: String(e) }; }
    });
  });
  await page(ctx, 'janseva-tr', '/studio/janseva/?t=tr', async (pg, r) => {
    await pg.setInputFiles('#tr-photo', path.join(SITE, 'dyname/banner.jpg')); await pg.fill('#tr-n', 'स्वर्गीय श्री रामप्रकाश शर्मा'); await pg.fill('#tr-d', '1949 – 2026'); await pg.click('#tr-mc button >> nth=0');
    await pg.waitForTimeout(5000); await pg.locator('#tr-cv').screenshot({ path: OUT + '/tribute-preview.png' });
    await pg.click('#tr-img'); await pg.waitForSelector('#tr-res img', { timeout: 15000 }); await pg.locator('#tr-res img').screenshot({ path: OUT + '/tribute-photo.png' });
    r.photo = await pg.evaluate(() => { const i = document.querySelector('#tr-res img'); return [i.naturalWidth, i.naturalHeight]; });
    await pg.click('#tr-vid'); await pg.waitForSelector('#tr-res video', { timeout: 90000 });
    r.video = await pg.evaluate(async () => { const v = document.querySelector('#tr-res video'); const bl = await (await fetch(v.src)).blob(); await new Promise(r => { if (v.readyState >= 1) r(); else v.onloadedmetadata = r; }); return { type: bl.type, size: bl.size, dur: v.duration, w: v.videoWidth, h: v.videoHeight }; });
  });
  await page(ctx, 'janseva-sup', '/studio/janseva/', async (pg, r) => { r.text = (await pg.innerText('main')).slice(0, 400); });
  await page(ctx, 'today-nt', '/studio/today/?nt=nt-test', async (pg, r) => {
    await pg.waitForSelector('#ntc:not([hidden])', { timeout: 15000 }); await pg.fill('#nt-by', 'रमेश कुमार'); await pg.fill('#nt-pl', 'वार्ड 12'); await pg.waitForTimeout(4500);
    r.cap = await pg.innerText('#cap'); r.h1 = await pg.innerText('#h1t'); await pg.locator('#cv').screenshot({ path: OUT + '/today-nt-canvas.png' });
    await pg.click('#b-share'); await pg.click('#b-vid'); await pg.waitForSelector('#res video', { timeout: 90000 }).catch(() => { });
    r.vid = await pg.evaluate(async () => { const v = document.querySelector('#res video'); if (!v) return null; const bl = await (await fetch(v.src)).blob(); return { type: bl.type, size: bl.size }; });
  });
  await page(ctx, 'today-plain', '/studio/today/', async (pg, r) => { r.h1 = await pg.innerText('#h1t'); r.ntc = await pg.evaluate(() => document.getElementById('ntc').hidden); });
  await page(ctx, 'web-neta', '/studio/view/?t=w&s=nt-test', async (pg, r) => { r.full = true; await pg.waitForTimeout(2500); const t = await pg.innerText('body'); r.has = ['परिचय', 'किए गए काम', 'जनता के लिए सेवाएँ', 'हमारी प्राथमिकताएँ', 'समर्थकों के लिए', 'जनसंपर्क कार्यालय', 'शुभकामना पोस्ट बनाएँ', 'शिकायत / सुझाव'].map(k => [k, t.indexOf(k) >= 0]); r.hasNot = ['मालिक / संपर्क व्यक्ति', 'प्रोडक्ट'].map(k => [k, t.indexOf(k) >= 0]); r.postHref = await pg.evaluate(() => { const a = [...document.querySelectorAll('a')].find(x => /शुभकामना पोस्ट बनाएँ/.test(x.textContent)); return a && a.getAttribute('href'); }); });
  await page(ctx, 'web-biz', '/studio/view/?t=w&s=biz-test', async (pg, r) => { const t = await pg.innerText('body'); r.has = ['हमारे बारे में', 'सेवाएँ', 'मालिक / संपर्क व्यक्ति', 'पूछताछ'].map(k => [k, t.indexOf(k) >= 0]); r.hasNot = ['समर्थकों के लिए', 'किए गए काम'].map(k => [k, t.indexOf(k) >= 0]); });
  await page(ctx, 'card-neta', '/studio/view/?t=v&s=nt-test', async (pg, r) => { await pg.waitForTimeout(2000); r.pill = await pg.evaluate(() => { const a = document.getElementById('lc-ntpost'); return a ? [a.getAttribute('href'), a.textContent] : null; }); });
  await page(ctx, 'card-biz', '/studio/view/?t=v&s=biz-test', async (pg, r) => { r.pill = await pg.evaluate(() => !!document.getElementById('lc-ntpost')); });
  /* the card form with a fake backend */
  await page(ctx, 'quickedit', '/dyname/janpratinidhi/', async (pg, r) => {
    r.res = await pg.evaluate(async () => {
      localStorage.setItem('lc_newkind', JSON.stringify({ k: 'neta', at: Date.now() }));
      function ld(s) { return new Promise((res, rej) => { const e = document.createElement('script'); e.src = s; e.onload = res; e.onerror = rej; document.head.appendChild(e); }); }
      await ld('/studio/render.js?v=t'); await ld('/studio/lc-quickedit.js?v=t');
      const D = { id: 'd1', user_id: 'u1', product_type: 'visiting', content_json: { fields: { name: 'सुरेश चंद', mobile: '9876543210' }, images: {}, style: {} } }; window.__UPD = null;
      function B() { const b = { select() { return b; }, eq() { return b; }, is() { return b; }, order() { return b; }, limit() { return b; }, update(x) { window.__UPD = x; return b; }, insert() { return b; }, single() { return Promise.resolve({ data: window.__UPD ? { id: 'd1' } : D }); }, maybeSingle() { return Promise.resolve({ data: D }); }, then(f, g) { return Promise.resolve({ data: [] }).then(f, g); } }; return b; }
      const sb = { from: () => B(), rpc: () => Promise.resolve({ data: null }), auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) }, storage: { from: () => ({ upload: () => Promise.resolve({ error: 'x' }) }) } };
      let done = false; LCQuickEdit.open(sb, 'd1', { isNew: true, done: () => { done = true; } });
      await new Promise(r => setTimeout(r, 800));
      const txt = document.body.innerText, out = { neta: txt.indexOf('जनसेवा पेज बनेगा') >= 0, area: txt.indexOf('क्षेत्र / निर्वाचन क्षेत्र') >= 0, post: txt.indexOf('पद (जैसे विधायक') >= 0, nlist: !!localStorage.getItem('lc_newkind') };
      const pb = [...document.querySelectorAll('button')].find(x => /सूची से पद चुनें/.test(x.textContent)); out.pickBtn = !!pb; pb.click(); await new Promise(r => setTimeout(r, 200));
      const q = [...document.querySelectorAll('input[type=search]')].pop(); q.value = 'प्रधान'; q.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 100));
      const opt = [...document.querySelectorAll('button')].find(x => x.firstChild && x.firstChild.textContent === 'ग्राम प्रधान'); out.opt = !!opt; opt.click();
      const des = document.querySelector('[data-k=designation]'); out.des = des && des.value;
      const set = (k, v) => { const i = document.querySelector('[data-k=' + k + ']'); if (i) { i.value = v; i.dispatchEvent(new Event('input')); } };
      set('business', 'ग्राम पंचायत रामपुर'); set('email', 'a@b.in'); set('address', 'पंचायत भवन'); set('city', 'सहारनपुर');
      const sv = [...document.querySelectorAll('button')].find(x => /सेव करें/.test(x.textContent)); sv.click(); await new Promise(r => setTimeout(r, 600));
      const U = window.__UPD; out.saved = U && { kind: U.content_json.style.kind, industry: U.content_json.fields.industry, des: U.content_json.fields.designation }; out.done = done;
      out.score = LCQuickEdit.score({ fields: { name: 'a', mobile: '9876543210' }, style: { kind: 'neta' } }).miss.slice(0, 6).map(d => d[2]);
      return out;
    });
  });
  await b.close();
  fs.writeFileSync(OUT + '/result.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1));
})();
// rerun 0921
