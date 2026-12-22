// LiveCard layout check at every common screen size (22 Dec 2026, John: "Sab Platform pe layout check karo", "Har resolution pe",
// "Adaptive system banao"). Read only: it orders nothing, pays nothing, mails nobody.
// Pass 1 (public): real livecard.in pages as a visitor.
// Pass 2 (app): the signed-in user/admin pages with a made-up test login; every database call is answered here with empty
//   data, so nothing reaches the real database. This shows the page frame (menus, buttons, boxes) at each size.
// Finds: page wider than the screen, content stuck to one side on wide screens, JS errors. Screenshots + result.json.
const { chromium } = require('playwright');
const fs = require('fs');
const SITE = 'https://livecard.in';
const ONLY = (process.env.PATHS || '').trim();
const PUBLIC = ['/', '/store/', '/store/pvc-smart-card/', '/store/nfc-smart-card/', '/v/livecard', '/v/9837900303', '/studio/',
  '/studio/store/view/?s=9837900303', '/lead/', '/free/', '/admin/', '/studio/printer/?p=0000000000000000000000000000000000000000',
  '/privacy/', '/how-it-works/', '/plans/', '/reseller/'];
const APP = ['/studio/', '/studio/admin/', '/studio/printers/', '/studio/setup/', '/studio/printer/', '/studio/insights/',
  '/studio/smartorders/', '/studio/leads/', '/studio/address/', '/studio/reseller/', '/studio/waremind/', '/studio/store/',
  '/studio/siteins/', '/studio/nfc/', '/studio/editor/', '/studio/apphome/'];
const MOB = 'Mozilla/5.0 (Linux; Android 13; Phone) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const WV = 'Mozilla/5.0 (Linux; Android 13; Phone; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36';
// [width, height, kind]  kind: m = phone browser, w = Android app WebView, d = computer
const SIZES = [[320, 640, 'm'], [360, 780, 'm'], [390, 844, 'm'], [393, 800, 'w'], [414, 896, 'm'], [768, 1024, 'm'],
  [1024, 768, 'd'], [1280, 800, 'd'], [1366, 768, 'd'], [1920, 1080, 'd']];
const SHOT_AT = new Set([360, 393, 768, 1366, 1920]);
const UID = '00000000-0000-4000-8000-00000000c0de';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const EXP = Math.floor(Date.now() / 1000) + 86400 * 30;
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'layout-check@livecard.in', phone: '', app_metadata: { provider: 'email' },
  user_metadata: { full_name: 'Layout Check' }, created_at: '2026-12-01T00:00:00Z' };
const TOKEN = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp: EXP, aud: 'authenticated', email: USER.email }) + '.c2ln';
const SESSION = { access_token: TOKEN, refresh_token: 'layout-check', token_type: 'bearer', expires_in: 2592000, expires_at: EXP, user: USER };

async function mock(ctx) {
  await ctx.addInitScript((s) => { try { localStorage.setItem('spywell-studio-auth', s); localStorage.setItem('lc_lang', 'hi'); localStorage.setItem('lc_mob_ok_' + JSON.parse(s).user.id, String(Date.now())); } catch (e) { } }, JSON.stringify(SESSION));
  await ctx.route(/supabase\.co\/(rest|auth|functions)\/v1\//, (r) => {
    const u = r.request().url();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': r.request().headers()['access-control-request-headers'] || 'authorization,apikey,content-type,x-client-info,prefer,accept-profile,content-profile,range,x-supabase-api-version', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    let body = '[]';
    if (/\/auth\/v1\/user/.test(u)) body = JSON.stringify(USER);
    else if (/\/auth\/v1\/token/.test(u)) body = JSON.stringify(SESSION);
    else if (/\/rpc\/[a-z_]*(is_admin|admin_ok|is_printer_admin)\b/.test(u)) body = 'true';
    else if (/\/rpc\/lc_my_phone\b/.test(u)) body = '"9876543210"';
    else if (/\/functions\/v1\//.test(u)) body = '{}';
    else if (/vnd\.pgrst\.object/.test(r.request().headers()['accept'] || '')) body = '{}';
    r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body });
  });
}

async function measure(pg, w) {
  return pg.evaluate((w) => {
    const W = innerWidth, out = { over: document.documentElement.scrollWidth - W, wide: [], L: 1e9, R: -1e9 };
    const bs = getComputedStyle(document.body), bl = parseFloat(bs.paddingLeft) || 0, br = parseFloat(bs.paddingRight) || 0;
    const vis = (e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 };
    const clipped = (e, rc) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const ps = getComputedStyle(p); if (ps.overflowX !== 'visible' || ps.overflow !== 'visible') { const pr = p.getBoundingClientRect(); if (rc.left >= pr.right - 1 || rc.right <= pr.left + 1) return true; if (rc.right > pr.right + 2) return false } } return false };
    const inFixed = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) { const ps = getComputedStyle(p).position; if (ps === 'fixed' || ps === 'sticky') return true } return false };
    for (const e of document.querySelectorAll('body *')) {
      const rc = e.getBoundingClientRect(); if (!rc.width || !rc.height || !vis(e)) continue;
      if (inFixed(e)) continue;
      if (rc.right <= 0 || rc.bottom <= 0 || rc.left >= W) continue; // hidden off-screen on purpose (spam trap, slide-out menu)
      if (clipped(e, rc)) continue; // slides of a carousel etc. hidden by their own box
      if (rc.right > W + 2 && out.wide.length < 5) out.wide.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className || '').split(' ')[0] + ' ' + Math.round(rc.right));
      const leaf = !e.children.length || /^(IMG|BUTTON|INPUT|SVG|CANVAS|IFRAME|VIDEO|TEXTAREA|SELECT|A)$/.test(e.tagName);
      if (leaf && rc.top < innerHeight * 2.5 && rc.width < W * 0.98) { out.L = Math.min(out.L, rc.left - bl); out.R = Math.max(out.R, rc.right + br); out.n = (out.n || 0) + 1 }
    }
    // floating buttons/tabs (fixed, not full-width bars) must not cover a button, field or link of the page
    out.cover = [];
    const fl = [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); if (s.position !== 'fixed' || !vis(e)) return false; const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.width < W * 0.9 && r.height < innerHeight * 0.6 && !(e.parentElement && getComputedStyle(e.parentElement).position === 'fixed') });
    if (fl.length) for (const c of document.querySelectorAll('button,input,select,textarea,a,[role=button]')) {
      if (inFixed(c) || !vis(c)) continue; const a = c.getBoundingClientRect(); if (a.width < 8 || a.height < 8 || a.bottom <= 0 || a.top >= innerHeight) continue;
      for (const f of fl) { if (f.contains(c)) continue; const b = f.getBoundingClientRect(); const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (ix * iy > a.width * a.height * 0.35 && out.cover.length < 3) out.cover.push((f.id || f.className || f.tagName).toString().split(' ')[0] + ' ढके ' + (c.innerText || c.value || c.placeholder || c.tagName).toString().trim().slice(0, 24)) }
    }
    out.text = document.body.innerText.slice(0, 120);
    return out;
  }, w);
}

(async () => {
  const b = await chromium.launch(); const rows = [];
  fs.mkdirSync('shots', { recursive: true });
  const ADMAPP = ['/studio/', '/studio/admin/', '/studio/printers/', '/studio/setup/'];
  const passes = [['public', PUBLIC], ['app', APP], ['adminapp', ADMAPP]];
  // every screen size runs at the same time (one browser tab per size), so the whole check takes a few minutes
  await Promise.all(SIZES.map(async ([w, h, k]) => {
    for (const [pass, list] of passes) {
      const paths = ONLY ? ONLY.split(/\s+/).filter((p) => pass === 'public' || list.includes(p.split('?')[0])) : list;
      if (!paths.length) continue;
      if (!paths.length) continue;
      const opt = k === 'd' ? { viewport: { width: w, height: h } } : { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: k === 'w' ? WV : MOB };
      const ctx = await b.newContext(opt);
      await ctx.route(/google-analytics\.com|googletagmanager\.com/, (r) => r.abort());
      if (pass === 'adminapp' && k !== 'w') { await ctx.close(); continue; } // the Admin app is a phone app: check it at the app size only
      if (pass !== 'public') await mock(ctx);
      // user app (WebView) with an admin login: must show no admin tab/pill (John: "Mera app jo hai Vo alag user app rakhna hai")
      if (pass === 'app' && k === 'w') await ctx.addInitScript(() => { window.ViNative = { isAdminApp: () => false, isPlay: () => false, versionCode: () => 999999 }; });
      if (pass === 'adminapp') await ctx.addInitScript(() => { window.ViNative = { isAdminApp: () => true, isPlay: () => false, versionCode: () => 999999 }; try { sessionStorage.setItem('lc_adm_stay', '1'); } catch (e) { } });
      for (const p of paths) {
        const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 100)));
        const r = { pass, p, w, kind: k, issues: [] };
        try {
          await pg.goto(SITE + p + (p.includes('?') ? '&' : '?') + 'lc_chk=' + Date.now(), { waitUntil: 'load', timeout: 45000 });
          await pg.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => { }); await pg.waitForTimeout(1500);
          const m = await measure(pg, w);
          if (m.over > 2) r.issues.push('स्क्रीन से ' + m.over + 'px चौड़ा: ' + m.wide.join(', '));
          if (w >= 1024 && m.R > 0 && m.n >= 6) { const lg = m.L, rg = w - m.R; if (Math.abs(lg - rg) > w * 0.12) r.issues.push('एक तरफ़ खिसका: बाएँ ' + Math.round(lg) + 'px, दाएँ ' + Math.round(rg) + 'px') }
          if (pass === 'app' && k === 'w') { const adm = await pg.evaluate(() => ['lc-dock-tab', 'lc-adm-pill'].filter((i) => document.getElementById(i))); if (adm.length) r.issues.push('यूज़र ऐप में एडमिन बटन दिखा: ' + adm.join(', ')) }
          if (m.cover.length) r.issues.push('तैरता बटन ढक रहा है: ' + m.cover.join(', '));
          if (errs.length && pass === 'public') r.issues.push('JS: ' + errs[0]);
          r.text = m.text;
        } catch (e) { r.issues.push('नहीं खुला: ' + String(e.message || e).slice(0, 80)) }
        const f = 'shots/' + pass + '-' + w + (k === 'w' ? 'app' : '') + (p.replace(/[^a-z0-9]+/gi, '_').replace(/_+$/, '') || '_home') + '.png';
        if (r.issues.length || SHOT_AT.has(w)) { await pg.screenshot({ path: f }).catch(() => { }); r.shot = f }
        rows.push(r); await pg.close();
      }
      await ctx.close();
    }
  }));
  await b.close();
  const bad = rows.filter((x) => x.issues.length);
  const res = { ok: !bad.length, at: new Date().toISOString(), checked: rows.length, bad, all: rows.map((x) => [x.pass, x.p, x.w, x.issues.length, (x.text || '').slice(0, 50)]) };
  fs.writeFileSync('result.json', JSON.stringify(res, null, 1)); console.log(JSON.stringify({ ok: res.ok, checked: res.checked, bad: bad.length }));
  for (const x of bad) console.log(x.pass, x.w, x.p, x.issues.join(' | '));
})();
