const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const SITE = process.env.SITE;
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync(path.join(SITE, '__cl.html'), `<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="/studio/i18n-data.js"></script><script src="/studio/i18n-extra.js"></script><script src="/studio/i18n.js"></script><script src="/studio/wizard.js"></script><script src="/studio/qr.js"></script><script src="/studio/render.js"></script></head><body style="margin:0"><div id="b"></div></body></html>`);
const F = { name: 'राजेश शर्मा', business: 'शर्मा इलेक्ट्रॉनिक्स', designation: 'प्रोपराइटर', mobile: '9876543210', whatsapp: '9876543210', email: 'r@example.com', address: 'मेन बाज़ार', city: 'सहारनपुर',
  facebook: 'https://facebook.com/x', instagram: 'https://instagram.com/x', telegram: '@rajesh_shop', xhandle: 'https://twitter.com/RajeshS', booking: 'calendly.com/rajesh/15min', about: 'टीवी, फ्रिज' };
const CFG = { bz: 7, font: 'hind', layout: 'band', palette: { ac: '#8b1a2b', bg: '#fdf6e8', fg: '#2b1a14' } };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  async function run(name, fn) {
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ' pageerror ' + e.message));
    await p.goto('http://127.0.0.1:8080/__cl.html?flip=' + (name === 'list' ? '0' : '1'), { waitUntil: 'networkidle' });
    await p.evaluate(fn, { F, CFG }).catch(e => errs.push(name + ' eval ' + e.message));
    await p.waitForTimeout(1500);
    const hrefs = await p.$$eval('a', as => as.map(a => a.href).filter(h => /t\.me|x\.com|calendly/.test(h)));
    const labels = await p.$$eval('a', as => as.filter(a => /t\.me|x\.com|calendly/.test(a.href)).map(a => (a.getAttribute('aria-label') || a.textContent).trim()));
    console.log(name, JSON.stringify(hrefs), JSON.stringify(labels));
    await p.screenshot({ path: 'out/cl-' + name + '.png', fullPage: true });
    await p.close();
  }
  await run('flip', a => StudioRender.render(document.getElementById('b'), 'visiting', a.CFG, { fields: a.F, services: ['बिक्री'] }, { demo: true }));
  await run('list', a => StudioRender.render(document.getElementById('b'), 'visiting', a.CFG, { fields: a.F, services: ['बिक्री'] }, { demo: true, flip: false }));
  await run('pf', a => StudioRender.render(document.getElementById('b'), 'visiting', a.CFG, { fields: a.F, services: [], style: { kind: 'portfolio' } }, { demo: true, flip: false }));
  await run('site', a => StudioRender.site(document.getElementById('b'), a.CFG, { fields: a.F, services: ['बिक्री'] }, { demo: true }));
  // bad handles must not make links
  await run('bad', a => { var f = Object.assign({}, a.F, { telegram: 'not a handle!!', xhandle: 'javascript:alert(1)', booking: 'javascript:alert(1)' }); StudioRender.render(document.getElementById('b'), 'visiting', a.CFG, { fields: f }, { demo: true }); });
  // fields list has the new keys
  const p = await ctx.newPage(); await p.goto('http://127.0.0.1:8080/__cl.html'); console.log('fields', JSON.stringify(await p.evaluate(() => StudioRender.fieldsFor('visiting', {}).map(d => d[0]).filter(k => /telegram|xhandle|booking/.test(k)))));
  console.log('ERRORS', JSON.stringify(errs, null, 1)); await b.close();
})();
