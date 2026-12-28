// LiveCard social auto-post runner (see .github/workflows/social.yml).
//   node scripts/social-run.mjs check  -> asks lc-social who is due, saves /tmp/social-jobs.json, sets output n
//   node scripts/social-run.mjs run    -> makes each video in headless Chrome, uploads it, asks lc-social to post it
import fs from 'node:fs';
import { createRequire } from 'node:module';
const FN = 'https://rxhanrtoaplwphmwpgqg.supabase.co/functions/v1/lc-social';
const SITE = process.env.LC_SITE || 'https://livecard.in';
const JOBS = '/tmp/social-jobs.json';

async function oidc() {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error('no OIDC (needs permissions: id-token: write)');
  const r = await fetch(u + '&audience=lc-social', { headers: { Authorization: 'Bearer ' + t } });
  const j = await r.json(); if (!j.value) throw new Error('OIDC token failed'); return j.value;
}
async function call(body) {
  const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-gh-oidc': await oidc() }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('lc-social ' + r.status + ' ' + JSON.stringify(j)); return j;
}
const out = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function check() {
  const j = await call({ a: 'jobs' }); const L = j.jobs || [];
  fs.writeFileSync(JOBS, JSON.stringify(L)); out('n', String(L.length));
  console.log('due now:', L.length);
}

async function run() {
  const L = JSON.parse(fs.readFileSync(JOBS, 'utf8')); if (!L.length) return;
  const require = createRequire(import.meta.url); const { chromium } = require('playwright');
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('page error:', e.message));
  await p.goto(SITE + '/studio/dp/render.html?v=' + Date.now(), { waitUntil: 'load' });
  await p.waitForFunction(() => document.getElementById('st')?.textContent === 'ready', null, { timeout: 90000 });
  let ok = 0, bad = 0;
  for (const job of L) {
    const tag = job.uid.slice(0, 8);
    try {
      if (!job.up) throw new Error('no upload url');
      const t = Date.now(); const r = await p.evaluate((j) => window.lcRender(j), { d: job.d, who: job.who });
      if (!r.ok) throw new Error('render: ' + r.error);
      const buf = Buffer.from(r.b64, 'base64');
      const up = await fetch(job.up, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'x-upsert': 'true' }, body: buf });
      if (!up.ok) throw new Error('upload ' + up.status + ' ' + (await up.text()).slice(0, 200));
      const pr = await call({ a: 'rpub', uid: job.uid, d: job.d, path: job.path, caption: r.caption });
      console.log(tag, 'video', Math.round(buf.length / 1024) + ' KB', Math.round((Date.now() - t) / 1000) + ' s', JSON.stringify(pr.res || pr));
      ok++;
    } catch (e) { bad++; console.log(tag, 'FAILED', e.message); }
  }
  await b.close();
  // Instagram needs a minute to process each reel; finish them here (the 5-minute cron also does it later)
  for (let i = 0; i < 16; i++) {
    await sleep(20000);
    const f = await call({ a: 'rfin' }).catch((e) => ({ res: {}, e: e.message }));
    const v = Object.values(f.res || {}); console.log('instagram:', JSON.stringify(f.res || f.e));
    if (!v.includes('wait')) break;
  }
  console.log(`done: ${ok} made, ${bad} failed`);
}

const cmd = process.argv[2];
(cmd === 'check' ? check() : run()).catch((e) => { console.error(e); if (cmd === 'check') { out('n', '0'); } process.exit(cmd === 'check' ? 0 : 1); });
