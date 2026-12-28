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
  R.errs = errs; await b.close(); fs.writeFileSync(OUT + '/result.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R));
})();
