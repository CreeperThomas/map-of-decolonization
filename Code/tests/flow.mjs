// End-to-end check of the prototype flow for one or more themes.
// usage: node tests/flow.mjs [--out DIR] [--base URL] theme1 theme2 ...
// world → fly into West Africa (click on land) → open event card → close → back to world,
// then the same on a 390×844 phone viewport, plus: world event-point click, Act II legend.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
let out = 'tests/out', base = 'http://127.0.0.1:5173';
const themes = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') out = args[++i];
  else if (args[i] === '--base') base = args[++i];
  else themes.push(args[i]);
}
if (!themes.length) themes.push(...[...fs.readFileSync(new URL('../shared/themes.js', import.meta.url), 'utf8').matchAll(/id: '([^']+)'/g)].map(m => m[1]));
fs.mkdirSync(out, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const YEAR = 1975;           // non-default year: must survive every step
const LAND = [[-1.0, 7.9], [-1.6, 12.2], [-8.0, 12.5], [8.5, 10.0], [-11.5, 8.6]]; // points inside West Africa
const EVENT = 'wa-assembly';
const WORLD_EVENT = 'se-archipelago';

async function waitIdle(page, timeout = 6000) {
  await page.waitForFunction(() => window.__mod && !window.__mod.state.flying, null, { timeout });
  await sleep(250);
}

async function screenPoint(page, lonlat) {
  return page.evaluate(ll => {
    const a = window.__mod; const p = a.projection(ll); if (!p) return null;
    const t = a.transform || window.d3.zoomIdentity;
    const r = a.el.stage.getBoundingClientRect();
    return [r.left + t.applyX(p[0]), r.top + t.applyY(p[1])];
  }, lonlat);
}

async function hitInfo(page, xy) {
  return page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    const c = el && el.closest && el.closest('.country');
    const m = el && el.closest && el.closest('.marker');
    return { tag: el && (el.className?.baseVal || el.className || el.tagName), region: c?.dataset.region || null, marker: m?.dataset.id || null };
  }, xy);
}

async function runFlow(browser, theme, vp, tag) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: vp.width < 640, isMobile: vp.width < 640 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail: String(detail) });
  const shot = async name => page.screenshot({ path: path.join(out, `${theme}-${tag}-${name}.png`) });
  const st = () => page.evaluate(() => ({ ...window.__mod.state }));
  const click = async (xy) => { if (vp.width < 640) await page.touchscreen.tap(xy[0], xy[1]); else await page.mouse.click(xy[0], xy[1]); };

  try {
    await page.goto(`${base}/proto.html?theme=${theme}`, { waitUntil: 'load' });
    await page.waitForSelector('.mod-app.is-ready', { timeout: 10000 });
    await sleep(600);
    // set a non-default year through the timeline UI
    const tick = await page.$(`.mod-tick[data-year="${YEAR}"]`);
    if (tick) { const b = await tick.boundingBox(); await click([b.x + b.width / 2, b.y + b.height / 2]); }
    await sleep(400);
    let s = await st();
    check('timeline sets year', s.year === YEAR, s.year);
    await shot('1-world');

    // 1. fly into West Africa by clicking on land
    let target = null, hit = null;
    for (const ll of LAND) {
      const xy = await screenPoint(page, ll);
      if (!xy) continue;
      hit = await hitInfo(page, xy);
      if (hit.region === 'west-africa' && !hit.marker) { target = xy; break; }
    }
    check('West Africa land is clickable in world view', target, JSON.stringify(hit));
    if (!target) throw new Error('no clickable West Africa point');
    await page.evaluate(() => { window.__frames = []; const loop = t => { window.__frames.push(t); if (window.__frames.length < 600) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    const t0 = Date.now();
    await click(target);
    await sleep(320);
    await shot('2-midflight');
    const mid = await page.evaluate(() => ({ flying: window.__mod.state.flying, k: window.__mod.transform.k }));
    check('camera is animating mid-flight', mid.flying && mid.k > 1.02, JSON.stringify(mid));
    await waitIdle(page);
    const flightMs = Date.now() - t0 - 250;
    const fps = await page.evaluate(ms => { const f = window.__frames; if (f.length < 2) return 0; const end = f[0] + ms; const n = f.filter(t => t <= end).length; return Math.round(n / (ms / 1000)); }, flightMs);
    check('flight frame rate ≥ 30 fps (headless estimate)', fps >= 30, fps);
    s = await st();
    const k = await page.evaluate(() => window.__mod.transform.k);
    check('landed in West Africa', s.view === 'region' && s.regionId === 'west-africa', `${s.view}/${s.regionId}`);
    check('zoomed in (k ≥ 2)', k >= 2, k.toFixed(2));
    check('year kept after flying in', s.year === YEAR, s.year);
    check('no card after first click', !s.cardId, s.cardId);
    const backVisible = await page.evaluate(() => { const b = document.querySelector('.mod-back'); const cs = getComputedStyle(b); const r = b.getBoundingClientRect(); return cs.opacity > 0.5 && cs.visibility !== 'hidden' && r.width > 0 && cs.pointerEvents !== 'none'; });
    check('Back to world visible', backVisible);
    const localMarkers = await page.evaluate(() => [...document.querySelectorAll('.marker.is-local')].filter(m => { const r = m.getBoundingClientRect(); return r.width > 0 && getComputedStyle(m).opacity > 0.3 && getComputedStyle(m).visibility !== 'hidden'; }).length);
    check('local markers visible after landing', localMarkers >= 3, localMarkers);
    await shot('3-region');

    // 2. open the event card
    let mxy = await screenPoint(page, await page.evaluate(id => { const e = window.__mod.eventById.get(id); return [e.lon, e.lat]; }, EVENT));
    const mhit = await hitInfo(page, mxy);
    check('marker is on top at its point', mhit.marker === EVENT, JSON.stringify(mhit));
    await click(mxy);
    await sleep(800);
    s = await st();
    check('card opened on second click', s.cardId === EVENT, s.cardId);
    check('still in region with card', s.view === 'region' && s.regionId === 'west-africa');
    const geo = await page.evaluate(id => {
      const a = window.__mod; const pos = document.querySelector('.mod-card-pos'); const card = document.querySelector('.mod-card');
      if (!pos) return null;
      const r = pos.getBoundingClientRect(); const [mx, my] = a.markerScreen(id);
      const sr = a.el.stage.getBoundingClientRect();
      const X = sr.left + mx, Y = sr.top + my;
      const inside = X > r.left && X < r.right && Y > r.top && Y < r.bottom;
      const dx = Math.max(r.left - X, 0, X - r.right), dy = Math.max(r.top - Y, 0, Y - r.bottom);
      const conn = document.querySelector('.mod-connector-path');
      const cs = getComputedStyle(card);
      return { inside, dist: Math.hypot(dx, dy), rect: [r.left, r.top, r.width, r.height].map(Math.round), marker: [X, Y].map(Math.round),
        inView: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        connector: conn && conn.getAttribute('d') ? getComputedStyle(conn).opacity : 'none', opacity: cs.opacity,
        mapVisible: (r.width * r.height) / (innerWidth * innerHeight) };
    }, EVENT);
    check('card does not cover its marker', geo && !geo.inside, JSON.stringify(geo));
    check('card sits near its marker (≤ 260px)', geo && geo.dist <= 260, geo && geo.dist.toFixed(0));
    check('card fully inside viewport', geo && geo.inView, geo && geo.rect);
    check('map still mostly visible around card (card ≤ 55% of screen)', geo && geo.mapVisible <= 0.55, geo && geo.mapVisible.toFixed(2));
    await shot('4-card');

    // 3. close the card — stay local
    const close = await page.$('.mod-card [data-close]');
    check('card has a close control', close);
    if (close) { const b = await close.boundingBox(); await click([b.x + b.width / 2, b.y + b.height / 2]); }
    await sleep(600);
    s = await st();
    const kAfter = await page.evaluate(() => window.__mod.transform.k);
    check('card closed', !s.cardId && !(await page.$('.mod-card.is-open')));
    check('still in region after closing', s.view === 'region' && s.regionId === 'west-africa' && kAfter >= 2, `${s.view} k=${kAfter.toFixed(2)}`);
    check('year kept after card', s.year === YEAR, s.year);
    await shot('5-closed');

    // 4. back to world
    const back = await page.$('.mod-back');
    const bb = await back.boundingBox();
    await click([bb.x + bb.width / 2, bb.y + bb.height / 2]);
    await sleep(350);
    await waitIdle(page);
    s = await st();
    const kHome = await page.evaluate(() => window.__mod.transform.k);
    check('back in world view', s.view === 'world' && !s.regionId && Math.abs(kHome - 1) < 0.02, `${s.view} k=${kHome.toFixed(2)}`);
    check('year kept after returning', s.year === YEAR, s.year);
    await shot('6-back');

    // 5. world-level event point → flies (no card)
    mxy = await screenPoint(page, await page.evaluate(id => { const e = window.__mod.eventById.get(id); return [e.lon, e.lat]; }, WORLD_EVENT));
    const whit = await hitInfo(page, mxy);
    await click(mxy);
    await sleep(300);
    await waitIdle(page);
    s = await st();
    check('world event point flies to its region', s.view === 'region' && s.regionId === 'southeast-asia' && !s.cardId, `${s.view}/${s.regionId}/${s.cardId} hit=${JSON.stringify(whit)}`);
    await shot('7-event-fly');
    await page.evaluate(() => window.__mod.backToWorld());
    await waitIdle(page);

    // 6. Act II legend
    const act2 = await page.$('.mod-act-btn[data-act="2"]');
    if (act2) { const b = await act2.boundingBox(); await click([b.x + b.width / 2, b.y + b.height / 2]); }
    await sleep(900);
    s = await st();
    check('Act II switch works', s.act === 2, s.act);
    const leg = await page.evaluate(() => document.querySelector('.mod-legend')?.innerText || '');
    check('Act II legend separates 0% and No data', /0%/.test(leg) && /no data/i.test(leg), leg.replace(/\s+/g, ' ').slice(0, 120));
    await shot('8-act2');
    return { theme, tag, flightMs, checks, errors };
  } catch (e) {
    await shot('error').catch(() => {});
    return { theme, tag, checks, errors: [...errors, String(e && e.stack || e)] };
  } finally {
    await ctx.close();
  }
}

const browser = await chromium.launch({ channel: 'chrome', args: process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split('|') : [] });
const results = [];
for (const theme of themes) {
  results.push(await runFlow(browser, theme, { width: 1440, height: 900 }, 'desktop'));
  results.push(await runFlow(browser, theme, { width: 390, height: 844 }, 'phone'));
}
await browser.close();
fs.writeFileSync(path.join(out, `report-${themes.join('_')}.json`), JSON.stringify(results, null, 2));
let failed = 0;
for (const r of results) {
  const bad = r.checks.filter(c => !c.ok);
  failed += bad.length + (r.errors.length ? 1 : 0);
  console.log(`\n${r.theme} [${r.tag}] flight≈${r.flightMs ?? '?'}ms  ${r.checks.length - bad.length}/${r.checks.length} ok`);
  bad.forEach(c => console.log(`  ✗ ${c.name}  ${c.detail}`));
  r.errors.forEach(e => console.log(`  ! ${e.split('\n')[0]}`));
}
console.log(failed ? `\nFAILED: ${failed}` : '\nALL PASS');
process.exit(failed ? 1 : 0);
