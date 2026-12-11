// End-to-end check of the prototype flow for one or more themes.
// usage: node tests/flow.mjs [--out DIR] [--base URL] theme1 theme2 ...
// world → fly into West Africa (click on land) → open event card → close → back to world,
// then the same on a 390×844 phone viewport, plus: world event-point click, Act II legend.
// runEntry (below) checks the share entry, first-run playback, card pause and phone legend.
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
    // history=0: this flow checks the engine's demo camera/marker/card path. Act I years
    // now show source frames (no demo markers), which tests/act1-frames.mjs covers.
    await page.goto(`${base}/proto.html?theme=${theme}&history=0`, { waitUntil: 'load' });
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
    if (vp.width < 640) {
      // Phone: the event sheet stands on the timeline; Play, the track and the year stay visible.
      const tl = await page.evaluate(() => { const t = document.querySelector('.mod-timeline'); const c = document.querySelector('.mod-card-pos').getBoundingClientRect(); const r = t.getBoundingClientRect(); return { opacity: +getComputedStyle(t).opacity, timelineTop: Math.round(r.top), cardBottom: Math.round(c.bottom), year: +getComputedStyle(document.querySelector('.mod-year')).opacity }; });
      check('phone: event sheet leaves the timeline and year visible', tl.opacity > 0.9 && tl.year > 0.9 && tl.cardBottom <= tl.timelineTop + 1, JSON.stringify(tl));
    }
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
    // Former-power marks take each homeland's own Act I colour (Power E: NLD mauve, ESP gamboge).
    const inks = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.pl-former-band')].map(p => [p.dataset.id, getComputedStyle(p).stroke])));
    if (Object.keys(inks).length) check('Act II: Spain and the Netherlands keep their own Act I homeland colours', inks.ESP === 'rgb(205, 164, 79)' && inks.NLD === 'rgb(154, 127, 165)', JSON.stringify(inks));
    await shot('8-act2');
    return { theme, tag, flightMs, checks, errors };
  } catch (e) {
    await shot('error').catch(() => {});
    return { theme, tag, checks, errors: [...errors, String(e && e.stack || e)] };
  } finally {
    await ctx.close();
  }
}

// Share entry, first-run playback and the phone legend, with the real Act I history layer.
// share link (/?theme=…) → map itself at Act I 1763, no dev chrome → Play holds every frame
// in full (key 6 s, normal 4 s, clock starts when the frame has settled) → a territory card
// pauses, Play continues from the same year → arrows / drag stop play → phone legend toggle →
// deep links → finale rewinds into Act II 1960 (the Act II story) → ?dev=1 hub.
async function runEntry(browser, theme, vp, tag) {
  const phone = vp.width < 640;
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail: String(detail) });
  const shot = async name => page.screenshot({ path: path.join(out, `${theme}-${tag}-entry-${name}.png`) });
  const st = () => page.evaluate(() => ({ ...window.__mod.state }));
  const tapSel = async sel => { const b = await page.locator(sel).first().boundingBox(); if (!b) throw new Error(`no box for ${sel}`); if (phone) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  const settled = (timeout = 20000) => page.waitForFunction(() => { const a = window.__mod; return a && (!a.history || a.frameReady()); }, null, { timeout });
  // Visible and on top at its centre (not covered by the legend, a card or another panel).
  const onTop = sels => page.evaluate(list => Object.fromEntries(list.map(sel => {
    const n = document.querySelector(sel); if (!n) return [sel, 'missing'];
    const r = n.getBoundingClientRect(); const cs = getComputedStyle(n);
    if (!r.width || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.5) return [sel, 'hidden'];
    if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) return [sel, 'offscreen'];
    // pointer-events:none panels (the year plate) are made hittable for the probe only
    const pe = n.style.pointerEvents; n.style.pointerEvents = 'auto';
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 14));
    n.style.pointerEvents = pe;
    return [sel, hit && (n === hit || n.contains(hit)) ? 'ok' : `covered by ${hit?.className?.baseVal ?? hit?.className ?? hit?.tagName}`];
  })), sels);
  const CHROME = ['.mod-play', '.mod-track', '.mod-year'];

  try {
    // 1. Share entry: plain link → the map itself, Act I, 1763, world, no dev chrome.
    // story=0: this flow checks plain playback from 1763; story mode has tests/story.mjs.
    await page.goto(`${base}/?theme=${theme}&story=0`, { waitUntil: 'load' });
    await page.waitForSelector('.mod-app.is-ready', { timeout: 15000 });
    await settled();
    let s = await st();
    const entry = await page.evaluate(() => ({
      path: location.pathname, search: location.search, title: document.title, iframes: document.querySelectorAll('iframe').length,
      dev: ['nav.themes', '#region', '#replay', '#phone', '#keep', '#frame'].filter(q => document.querySelector(q)),
      demoAll: /All data is demo data/i.test(document.body.innerText + document.title),
      desc: document.querySelector('meta[name="description"]')?.content || '',
    }));
    check('share link opens the map page itself', /proto\.html$/.test(entry.path) && entry.search.includes(`theme=${theme}`) && entry.iframes === 0, JSON.stringify(entry));
    check('share entry has no dev chrome', entry.dev.length === 0, entry.dev.join(','));
    check('share entry starts at Act I 1763 world', s.act === 1 && s.year === 1763 && s.view === 'world' && !s.playing, JSON.stringify(s));
    check('no "All data is demo data" claim; description names both acts', !entry.demoAll && /formal independence/i.test(entry.desc) && /trade dependence/i.test(entry.desc), `${entry.title} | ${entry.desc}`);
    check('year plate shows 1763', (await page.locator('.mod-year-value').innerText()).trim() === '1763');

    // 2. Phone legend: folded by default, one tap unfolds it, chrome stays usable.
    const legendState = () => page.evaluate(() => ({
      open: document.querySelector('.mod-app').classList.contains('is-legend-open'),
      expanded: document.querySelector('.mod-legend-toggle').getAttribute('aria-expanded'),
      legend: getComputedStyle(document.querySelector('.mod-legend')).display,
      toggle: getComputedStyle(document.querySelector('.mod-legend-toggle')).display,
    }));
    let lg = await legendState();
    if (phone) {
      check('phone: legend folded by default, toggle shown', !lg.open && lg.expanded === 'false' && lg.legend === 'none' && lg.toggle !== 'none', JSON.stringify(lg));
      check('phone: Play, timeline and year visible (legend folded)', Object.values(await onTop(CHROME)).every(v => v === 'ok'), JSON.stringify(await onTop(CHROME)));
      await shot('1-start');
      await tapSel('.mod-legend-toggle');
      await sleep(300);
      lg = await legendState();
      check('phone: one tap unfolds the legend', lg.open && lg.expanded === 'true' && lg.legend !== 'none', JSON.stringify(lg));
      const legendText = await page.locator('.mod-legend').innerText();
      check('phone: unfolded legend has content and the territory finder', legendText.length > 40 && await page.locator('.mod-legend .history-picker select').count() === 1, legendText.slice(0, 60));
      const ot = await onTop([...CHROME, '.mod-legend-toggle']);
      check('phone: Play, timeline, year and toggle visible with legend open', Object.values(ot).every(v => v === 'ok'), JSON.stringify(ot));
      await shot('2-legend-open');
    } else {
      check('desktop: legend open, no toggle', lg.legend !== 'none' && lg.toggle === 'none', JSON.stringify(lg));
      await shot('1-start');
    }

    // 3. Play: the first frame is held in full (1763 is a key year: 6 s), then 1826 is held
    //    4 s from the moment its frame has settled.
    await page.evaluate(() => {
      window.__log = []; const t0 = performance.now(); window.__t0 = t0;
      window.__mod.on('*', e => { if (['year', 'play-hold', 'history-frame', 'pause', 'play'].includes(e.type)) window.__log.push({ t: performance.now() - t0, type: e.type, year: e.type === 'history-frame' ? e.year : window.__mod.state.year, ms: e.ms }); });
    });
    const timing = await page.evaluate(() => ({ ...window.__mod.cfg.timing }));
    check('Act I starts with a 3.5 s reading hold, then uses 2.3 s for regular frames', timing.historyHold === 2300 && timing.historyKeyHold === 3500 && JSON.stringify(timing.keyYears) === '[1763,1914,1960,1991]', JSON.stringify(timing));
    await tapSel('.mod-play');
    await sleep(1200);
    s = await st();
    const progress = await page.locator('.mod-track-fill').evaluate(n => parseFloat(n.style.width));
    check('playhead advances while the first snapshot (1763) remains visible', s.playing && s.year === 1763 && progress > 0 && progress < 100 / 9, JSON.stringify({ s, progress }));
    await shot('3-playing-1763');
    await page.waitForFunction(() => window.__mod.state.year === 1826, null, { timeout: 12000 });
    // Capture the ink spread mid-transition.
    await sleep(350);
    await shot('4-mid-1763-1826');
    await page.waitForFunction(() => window.__log.some(l => l.type === 'play-hold' && l.year === 1826), null, { timeout: 20000 });
    await page.waitForFunction(() => window.__mod.state.year === 1914, null, { timeout: 12000 });
    const log = await page.evaluate(() => window.__log);
    const at = (type, year) => log.find(l => l.type === type && l.year === year)?.t;
    const play0 = at('play', 1763), y1826 = at('year', 1826), f1826 = at('history-frame', 1826), h1826 = at('play-hold', 1826), y1914 = at('year', 1914);
    check('1763 held about 3.5 s before 1826', y1826 - play0 >= 3450 && y1826 - play0 < 5500, Math.round(y1826 - play0));
    check('1826 hold starts only after its frame settled', f1826 != null && h1826 >= f1826 && h1826 - y1826 >= 300, `year ${Math.round(y1826)} frame ${Math.round(f1826)} hold ${Math.round(h1826)}`);
    check('1826 held about 2.3 s after settling', y1914 - h1826 >= 2250 && y1914 - h1826 < 4000, Math.round(y1914 - h1826));

    // 4. A territory card pauses; closing it does not resume; Play continues from 1914.
    await settled();
    if (phone && !(await legendState()).open) await tapSel('.mod-legend-toggle');
    // The finder sits under the region menu on desktop (2026-12-10), in the folded key on a phone.
    const finder = phone ? '.mod-legend .history-picker' : '.history-find .history-picker';
    const option = await page.evaluate(sel => [...document.querySelectorAll(`${sel} option`)].map(o => o.value).find(Boolean), finder);
    await page.locator(`${finder} select`).selectOption(option);
    await sleep(500);
    s = await st();
    const playText = await page.locator('.mod-play').getAttribute('aria-label');
    check('opening a territory card pauses playback', !s.playing && s.year === 1914 && /Play/.test(playText), `${JSON.stringify(s)} ${playText}`);
    const otCard = await onTop(CHROME);
    check('Play, timeline and year visible with a territory card open', Object.values(otCard).every(v => v === 'ok'), JSON.stringify(otCard));
    await shot('5-card-paused');
    await page.locator('.history-close').click();
    await sleep(1200);
    s = await st();
    check('closing the card does not resume', !s.playing && s.year === 1914, JSON.stringify(s));
    if (s.view === 'region') { await page.evaluate(() => window.__mod.backToWorld()); await sleep(1500); }
    await page.evaluate(() => window.__mod.play());
    await sleep(2000);
    s = await st();
    check('Play after a card continues from the same year (no jump to start)', s.playing && s.year === 1914, JSON.stringify(s));

    // 5. Arrow keys and timeline drag stop play; drag shows the selected year at once.
    // focus left the picker / card: arrows go to the page (a select keeps its own arrows)
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('ArrowRight');
    await sleep(150);
    s = await st();
    check('→ key steps forward and stops play', !s.playing && s.year === 1923, JSON.stringify(s));
    await page.keyboard.press('ArrowLeft');
    await sleep(150);
    s = await st();
    check('← key steps back', !s.playing && s.year === 1914, JSON.stringify(s));
    await page.evaluate(() => window.__mod.play());
    const tb = await page.locator('.mod-track').boundingBox();
    await page.mouse.move(tb.x + tb.width * 0.02, tb.y + tb.height / 2);
    await page.mouse.down();
    await page.mouse.move(tb.x + tb.width * (6 / 9), tb.y + tb.height / 2, { steps: 6 });
    const mid = await page.evaluate(() => ({ year: window.__mod.state.year, shown: document.querySelector('.mod-year-value').textContent, playing: window.__mod.state.playing }));
    await page.mouse.up();
    check('dragging stops play and shows the selected year at once', !mid.playing && mid.year === 1960 && mid.shown === '1960', JSON.stringify(mid));
    await settled();
    await sleep(300);
    await shot('6-dragged-1960');

    // 5b. Switching acts by hand while playing gives the new act's first frame a fresh, full hold.
    await page.evaluate(() => { window.__holds = []; window.__mod.on('play-hold', e => window.__holds.push({ year: e.year, ms: e.ms, act: window.__mod.state.act, t: performance.now() })); window.__mod.play(); });
    await sleep(1000);
    await page.locator(".mod-act-btn[data-act=\"2\"]").click();
    await sleep(600);
    const holds = await page.evaluate(() => ({ holds: window.__holds, state: { ...window.__mod.state } }));
    check('act switch while playing: Act II 1960 gets its own full hold', holds.state.playing && holds.state.act === 2 && holds.holds.some(h => h.act === 2 && h.year === 1960 && h.ms >= 4000), JSON.stringify(holds));
    await page.evaluate(() => { window.__mod.stop(); window.__mod.setAct(1); });
    await settled();

    // 6. Finale (timings shortened): Present → "Is it over?" → rewind → Act II 1960, still playing.
    await page.evaluate(() => { const t = window.__mod.cfg.timing; Object.assign(t, { historyHold: 500, historyKeyHold: 500, finaleHold: 900, rewind: 600, resumeAfterAct: 200 }); window.__mod.setYear(1991); window.__mod.play(); });
    await page.waitForFunction(() => window.__mod.root.classList.contains('is-finale'), null, { timeout: 20000 });
    s = await st();
    check('finale plate after Present', s.year === 2025 && s.act === 1 && s.playing, JSON.stringify(s));
    await shot('7-finale');
    // With the author's trade data loaded the Act II story takes over at 1960 (tests/act2.mjs
    // walks it); the demo layer (?trade=0) keeps playing through the Act II frames instead.
    await page.waitForFunction(() => { const a = window.__mod; return a.state.act === 2 && (a.trade?.story?.active || (a.state.playing && a.root.dataset.playPhase === 'hold')); }, null, { timeout: 15000 });
    s = await st();
    const storyOn = await page.evaluate(() => !!window.__mod.trade?.story?.active);
    check('finale rewinds into Act II 1960 and keeps going (the Act II story, or play on the demo layer)', s.act === 2 && s.year === 1960 && (storyOn || s.playing), JSON.stringify({ ...s, storyOn }));
    await shot('8-act2-1960');
    await page.evaluate(() => { const a = window.__mod; if (a.trade?.story?.active) a.trade.story.skip(); else a.stop(); });

    // 7. Deep links keep working.
    await page.goto(`${base}/?theme=${theme}&year=1914`, { waitUntil: 'load' });
    await page.waitForSelector('.mod-app.is-ready', { timeout: 15000 });
    s = await st();
    check('deep link ?year=1914 opens at 1914', s.act === 1 && s.year === 1914, JSON.stringify(s));
    await page.goto(`${base}/proto.html?theme=${theme}&act=2`, { waitUntil: 'load' });
    await page.waitForSelector('.mod-app.is-ready', { timeout: 15000 });
    s = await st();
    check('deep link ?act=2 opens Act II 1960', s.act === 2 && s.year === 1960, JSON.stringify(s));
    await page.goto(`${base}/proto.html?theme=${theme}&region=west-africa`, { waitUntil: 'load' });
    await page.waitForSelector('.mod-app.is-ready', { timeout: 15000 });
    s = await st();
    check('deep link ?region= lands in the region at 1763', s.view === 'region' && s.regionId === 'west-africa' && s.year === 1763, JSON.stringify(s));

    // 7b. Act II focus rings follow the input: a marker opened by a click or tap rings nothing;
    // Escape (keyboard) closes the card and rings the marker. Act I-only regions name their countries.
    await page.goto(`${base}/proto.html?theme=${theme}&act=2&year=1975&region=west-africa`, { waitUntil: 'load' });
    await page.waitForSelector('.mod-app.is-ready', { timeout: 15000 });
    await page.waitForFunction(() => !window.__mod.state.flying); await sleep(700);
    const ringed = () => page.evaluate(() => { const a = document.activeElement; return { cls: a?.getAttribute('class') || a?.tagName, ring: !!a && a.matches(':focus-visible:not(.is-pointer-focus)') }; });
    await tapSel('.marker.is-local .marker-hit');
    await page.waitForSelector('.mod-card [data-close]', { timeout: 4000 }).catch(() => {});
    await sleep(300);
    const mr = await ringed();
    check('Act II: a marker opened by a click shows no focus ring on the card', !!(await st()).cardId && !mr.ring, JSON.stringify(mr));
    await page.keyboard.press('Escape'); await sleep(400);
    const er = await ringed();
    check('Act II: Escape returns focus to the marker with a ring', /marker/.test(er.cls) && er.ring, JSON.stringify(er));
    await page.goto(`${base}/proto.html?theme=${theme}&act=2&region=north-africa`, { waitUntil: 'load' });
    await page.waitForSelector('.mod-app.is-ready', { timeout: 15000 });
    await page.waitForFunction(() => !window.__mod.state.flying); await sleep(700);
    // The name only: with the author's data a former colony's label also holds a chip whose <title> names the power.
    const na = await page.evaluate(() => [...document.querySelectorAll('.label-country.in-region')].map(n => (n.querySelector('text') || n).textContent));
    check('Act II North Africa marks its countries in-region (labels can show)', ['Algeria', 'Egypt', 'Libya'].every(n => na.includes(n)) && !na.includes('Iraq'), JSON.stringify(na));
    // 7c. Phone, Act II in a region (author, 2026-12-09): opening the legend keeps every numbered
    // mark clear of it; closing it returns to the reader's frame.
    if (phone) {
      for (const reg of ['west-africa', 'east-africa', 'caribbean']) {
        await page.goto(`${base}/proto.html?theme=${theme}&act=2&year=1975&region=${reg}`, { waitUntil: 'load' });
        await page.waitForSelector('.mod-app.is-ready', { timeout: 15000 });
        await page.waitForFunction(() => !window.__mod.state.flying); await sleep(900);
        const before = await page.evaluate(() => ({ ...window.__mod.transform }));
        await tapSel('.mod-legend-toggle'); await sleep(1000);
        const cover = await page.evaluate(() => {
          const a = window.__mod, L = document.querySelector('.mod-legend').getBoundingClientRect(), S = a.el.svgNode.getBoundingClientRect();
          return a.events.filter(e => a.isLocalEvent(e)).map(e => { const [x, y] = a.markerScreen(e.id); return [e.id, S.x + x, S.y + y]; })
            .filter(([, x, y]) => x > L.left - 12 && x < L.right + 12 && y > L.top - 12 && y < L.bottom + 12).map(m => m[0]);
        });
        check(`Act II phone ${reg}: the open legend covers no numbered mark`, cover.length === 0, JSON.stringify(cover));
        await tapSel('.mod-legend-toggle'); await sleep(1000);
        const after = await page.evaluate(() => ({ ...window.__mod.transform }));
        check(`Act II phone ${reg}: closing the legend returns to the frame before it`, Math.abs(after.k - before.k) < 1e-3 && Math.abs(after.x - before.x) < 1.5 && Math.abs(after.y - before.y) < 1.5, JSON.stringify({ before, after }));
      }
    }

    // 8. ?dev=1 keeps the design hub, and its "keep my place" does not inject a year.
    await page.goto(`${base}/?dev=1&theme=${theme}`, { waitUntil: 'load' });
    await page.waitForSelector('nav.themes', { state: 'attached', timeout: 10000 });
    const frame = page.frameLocator('#view');
    await frame.locator('.mod-app.is-ready').waitFor({ timeout: 15000 });
    const hub = await page.evaluate(() => ({
      path: location.pathname, search: location.search, src: document.getElementById('view').getAttribute('src'),
      sub: document.getElementById('sub').textContent, dev: ['#region', '#replay', '#phone'].every(q => document.querySelector(q)),
      year: document.getElementById('view').contentWindow.__mod?.state.year,
    }));
    check('dev=1 shows the hub with its dev controls', !/proto/.test(hub.path) && hub.search.includes('dev=1') && hub.dev, JSON.stringify(hub));
    check('dev hub first load does not inject year=1960', !/year=/.test(hub.src) && hub.year === 1763, hub.src);
    check('hub subtitle names source-review Act I and demo Act II', /source-review/i.test(hub.sub) && /Act II: demo trade data/i.test(hub.sub) && !/All data is demo data/i.test(hub.sub), hub.sub);
    await shot('9-dev-hub');
    return { theme, tag: `${tag}-entry`, checks, errors };
  } catch (e) {
    await shot('error').catch(() => {});
    return { theme, tag: `${tag}-entry`, checks, errors: [...errors, String(e && e.stack || e)] };
  } finally {
    await ctx.close();
  }
}

const browser = await chromium.launch({ channel: 'chrome', args: process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split('|') : [] });
const results = [];
for (const theme of themes) {
  results.push(await runFlow(browser, theme, { width: 1440, height: 900 }, 'desktop'));
  results.push(await runFlow(browser, theme, { width: 390, height: 844 }, 'phone'));
  results.push(await runEntry(browser, theme, { width: 1440, height: 900 }, 'desktop'));
  results.push(await runEntry(browser, theme, { width: 390, height: 844 }, 'phone'));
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
