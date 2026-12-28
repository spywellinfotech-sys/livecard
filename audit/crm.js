// CRM-tab audit (Dec 28 2026). Read only: fake login, every database call answered here; /studio/* served from a checkout of the website repo (REF).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const SITE = 'https://livecard.in', ROOT = process.env.ROOT || '../site/public';
const WV = 'Mozilla/5.0 (Linux; Android 13; Phone; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36';
const UID = '00000000-0000-4000-8000-00000000c0de';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const EXP = Math.floor(Date.now() / 1000) + 86400 * 30;
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'audit@livecard.in', phone: '', app_metadata: { provider: 'email' }, user_metadata: { full_name: 'Audit User', fu_on: true }, created_at: '2026-12-01T00:00:00Z' };
const TOKEN = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp: EXP, aud: 'authenticated', email: USER.email }) + '.c2ln';
const SESSION = { access_token: TOKEN, refresh_token: 'x', token_type: 'bearer', expires_in: 2592000, expires_at: EXP, user: USER };
const now = Date.now(), iso = (d) => new Date(now + d * 864e5).toISOString();
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
function rpcBody(name, prof) {
  const P = {
    lc_points_me: prof.pts ? { on: true, balance: 200, new: 0, tasks: [{ pts: 50, done: false }] } : { on: false },
    lc_rs_me: prof.rs ? { active: true, code: 'LC9999999', balance: 0 } : null,
    lc_rs_my_request: null,
    lc_store_orders_me: prof.store ? { store: true, n: 0 } : { store: false, n: 0 },
    studio_is_admin: false, lc_my_phone: '9876543210', lc_pp_me: { enabled: true, active: true },
  };
  return name in P ? JSON.stringify(P[name]) : '[]';
}
function table(t) {
  if (t === 'studio_followups') return [{ id: 1, name: 'Ramesh Kumar', mobile: '9876500001', due_at: iso(0.1), note: 'रेट भेजना है', status: 'open' }, { id: 2, name: 'Sita Traders', mobile: '9876500002', due_at: iso(-1), status: 'open' }];
  if (t === 'studio_contacts') return [{ id: 11, user_id: UID, name: 'Ramesh Kumar', business: 'Shyam Traders', mobile: '9876500001', industry: 'retail', src: 'manual', created_at: iso(-3) }, { id: 12, user_id: UID, name: 'Sita Devi', business: 'Sita Traders', mobile: '9876500002', src: 'scan', created_at: iso(-2) }];
  return [];
}
async function setup(ctx, prof) {
  await ctx.addInitScript(([s, lang]) => { try { localStorage.setItem('spywell-studio-auth', s); if (lang) localStorage.setItem('sp_lang', lang); else localStorage.removeItem('sp_lang'); localStorage.setItem('lc_mob_ok_' + JSON.parse(s).user.id, String(Date.now())); localStorage.setItem('sp_fu_on_' + JSON.parse(s).user.id, '1'); if (window.__open) localStorage.setItem('sp_fu_more', '1'); } catch (e) { } window.ViNative = { isAdminApp: () => false, isPlay: () => false, versionCode: () => 999999 }; }, [JSON.stringify(SESSION), prof.lang]);
  await ctx.route(/google-analytics\.com|googletagmanager\.com/, (r) => r.abort());
  await ctx.route(/supabase\.co\/(rest|auth|functions|storage)\/v1\//, (r) => {
    const u = r.request().url(); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': r.request().headers()['access-control-request-headers'] || '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    let body = '[]'; let m;
    if (/\/auth\/v1\/user/.test(u)) body = JSON.stringify(USER);
    else if (/\/auth\/v1\/token/.test(u)) body = JSON.stringify(SESSION);
    else if ((m = u.match(/\/rpc\/([a-z_0-9]+)/))) body = rpcBody(m[1], prof);
    else if (/\/functions\/v1\//.test(u)) body = '{}';
    else if ((m = u.match(/\/rest\/v1\/([a-z_0-9]+)/))) { const rows = table(m[1]); body = /vnd\.pgrst\.object/.test(r.request().headers()['accept'] || '') ? JSON.stringify(rows[0] || {}) : JSON.stringify(rows); }
    r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body });
  });
  await ctx.route(/^https:\/\/livecard\.in\/studio\//, (r) => {
    const u = new URL(r.request().url()); let p = path.join(ROOT, decodeURIComponent(u.pathname));
    try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); } catch (e) { return r.continue(); }
    if (!fs.existsSync(p)) return r.continue();
    r.fulfill({ status: 200, contentType: MIME[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(p) });
  });
}
(async () => {
  const b = await chromium.launch(); fs.mkdirSync('shots', { recursive: true }); const out = [];
  const runs = [
    ['john-en-saved', { lang: null, pts: 1, rs: 1, store: 1 }, '#saved'],
    ['john-hi-saved', { lang: 'hi', pts: 1, rs: 1, store: 1 }, '#saved'],
    ['user-en-saved', { lang: null, pts: 0, rs: 0, store: 0 }, '#saved'],
    ['user-hi-saved', { lang: 'hi', pts: 0, rs: 0, store: 0 }, '#saved'],
    ['john-hi-home', { lang: 'hi', pts: 1, rs: 1, store: 1 }, '#home'],
    ['john-hi-me', { lang: 'hi', pts: 1, rs: 1, store: 1 }, '#me'],
  ];
  for (const [name, prof, hash] of runs) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: WV });
    await setup(ctx, prof); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
    await pg.goto(SITE + '/studio/?lc_chk=' + Date.now() + hash, { waitUntil: 'load', timeout: 60000 }).catch((e) => errs.push('goto ' + e.message));
    await pg.waitForTimeout(6000);
    await pg.evaluate(() => { const m = document.getElementById('fu-more'); if (m) m.open = true; const t = document.getElementById('ct-tile'); if (t) t.open = true; }).catch(() => { });
    await pg.waitForTimeout(800);
    await pg.screenshot({ path: 'shots/' + name + '.png', fullPage: true }).catch((e) => errs.push('shot ' + e.message));
    const info = await pg.evaluate(() => { const v = document.getElementById('v-dash'); if (!v) return null; return [...v.children].filter((c) => c.tagName !== 'SCRIPT' && getComputedStyle(c).display !== 'none' && !c.hidden && c.getBoundingClientRect().height > 0).map((c) => (c.id || c.tagName) + ' :: ' + (c.innerText || '').replace(/\s+/g, ' ').slice(0, 140)); }).catch((e) => String(e));
    const tab = await pg.evaluate(() => document.body.getAttribute('data-tab')).catch(() => '');
    out.push({ name, tab, errs, visible: info }); await ctx.close();
  }
  await b.close(); fs.writeFileSync('result.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
})();
