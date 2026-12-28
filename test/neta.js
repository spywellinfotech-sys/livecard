const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = process.env.SITE || 'site/public', OUT = 'out', BASE = 'http://localhost:8080';
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const R = {};
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await pg.goto(BASE + '/studio/janseva/', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(3000);
  R.btns = await pg.evaluate(() => !!document.getElementById('sup-a4') && !!document.getElementById('sup-sq') && !!window.StudioQR);
  for (const sq of [false, true]) {
    const d = await pg.evaluate(async (sq) => { await DP.fonts(); const A = await DP.assets(); const ph = await DP.img('/studio/livecard-mark.png');
      const bl = await JS.posterBlob({ name: 'सुरेश चंद', post: 'ग्राम प्रधान', area: 'ग्राम पंचायत रामपुर, सहारनपुर', photo: ph, logo: A.logo, url: 'https://livecard.in/studio/today/?nt=LC1234567' }, sq);
      const fr = new FileReader(); return await new Promise(r => { fr.onload = () => r(fr.result); fr.readAsDataURL(bl); }); }, sq);
    fs.writeFileSync(OUT + '/poster-' + (sq ? 'sq' : 'a4') + '.jpg', Buffer.from(d.split(',')[1], 'base64'));
  }
  R.jansevaTitle = await pg.evaluate(() => document.title + ' | ' + document.body.innerText.slice(0, 400));
  R.jansevaOld = await pg.evaluate(() => document.body.innerText.indexOf('जनप्रतिनिधि') >= 0);
  await pg.goto(BASE + '/dyname/netaji/', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(3500);
  R.netaji = await pg.evaluate(() => ({ t: document.title, h: (document.querySelector('h1') || {}).innerText, old: document.body.innerText.indexOf('जनप्रतिनिधि') >= 0, ov: document.documentElement.scrollWidth > innerWidth + 2, cta: [...document.querySelectorAll('a')].filter(a => /go=neta/.test(a.href)).length }));
  await pg.screenshot({ path: OUT + '/netaji.png', fullPage: false });
  await pg.goto(BASE + '/dyname/janpratinidhi/?x=1', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(2500);
  R.redirect = pg.url();
  R.errs = errs; await b.close(); fs.writeFileSync(OUT + '/result.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R));
})();
