// Act I source frames: all ten keyframes, picker, details, tiny islands, scrubbing,
// transitions in both directions, reduced motion, phone overlaps, Act II round trip.
// usage: node tests/act1-frames.mjs [--out DIR] [--base URL]
// Checks interface behaviour only; it makes no claims about the historical content.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const base = option('--base', 'http://127.0.0.1:5173');
const output = option('--out', 'tests/out');
const YEARS = [1763, 1826, 1914, 1923, 1945, 1950, 1960, 1975, 1991, 2025];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
await fs.mkdir(output, { recursive: true });

const results = [];
const check = (tag, name, ok, detail = '') => {
  results.push({ tag, name, ok: !!ok, detail: String(detail) });
  if (!ok) console.log(`  ✗ [${tag}] ${name} ${detail}`);
};

const settled = page => page.waitForFunction(() => {
  const app = window.__mod;
  const h = app?.root.dataset.history;
  return app && ['ready', 'pending', 'unavailable'].includes(h) && !app.root.dataset.transition && !app.history.transition;
}, null, { timeout: 30000 });

const frameState = page => page.evaluate(() => {
  const app = window.__mod;
  const frame = app.history.frame;
  const paths = [...document.querySelectorAll('.history-shapes path.history-territory')];
  return {
    year: app.state.year,
    history: app.root.dataset.history,
    snapshot: frame?.snapshotDate || null,
    snapshotLabel: frame?.snapshotLabel || null,
    features: frame?.features.length || 0,
    paths: paths.length,
    groups: document.querySelectorAll('.history-shapes .history-frame').length,
    outgoing: document.querySelectorAll('.history-frame.is-outgoing').length,
    faded: paths.filter(p => p.style.opacity && p.style.opacity !== '1').length,
    wrongFill: paths.filter(p => p.getAttribute('fill') !== p.__data__.fillTarget).length,
    labels: document.querySelectorAll('.history-labels .history-label').length,
    picker: document.querySelectorAll('.history-picker option').length,
    credit: document.querySelector('.history-credit')?.textContent || '',
    date: document.querySelector('.history-date')?.textContent || '',
    legend: document.querySelector('.mod-legend')?.innerText || '',
    badge: document.querySelector('.mod-demo-badge')?.hidden ? '' : document.querySelector('.mod-demo-badge')?.textContent,
  };
});

const clean = (s, year) => s.groups === 1 && s.outgoing === 0 && s.faded === 0 && s.wrongFill === 0
  && s.paths === s.features && s.labels === s.features && s.year === year;

async function openPage(context, url) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${base}${url}`);
  await page.locator('.mod-app.is-ready').waitFor();
  await settled(page);
  return { page, errors };
}

const browser = await chromium.launch({ channel: 'chrome', args: process.env.CHROME_ARGS?.split('|') || [] });
const table = [];
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const tag = viewport.width < 640 ? 'phone' : 'desktop';
    const phone = tag === 'phone';
    const context = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone });
    try {
      const { page, errors } = await openPage(context, '/proto.html?theme=plate&year=1763');
      const tap = async (x, y) => phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);

      // 'history-frame' (contract C1): recorded with the app year at the moment of emission.
      await page.evaluate(() => {
        window.__hf = [];
        window.__mod.listeners.push(e => { if (e.type === 'history-frame') window.__hf.push({ year: e.year, state: e.state, now: window.__mod.state.year, settled: window.__mod.history.isSettled() }); });
      });
      const takeEvents = () => page.evaluate(() => window.__hf.splice(0));

      // 1. Every keyframe loads (ready or pending) with its snapshot date in the credit.
      for (const year of YEARS) {
        const changes = await page.evaluate(y => window.__mod.state.year !== y, year);
        await takeEvents();
        await page.evaluate(y => window.__mod.setYear(y), year);
        await settled(page);
        await sleep(80);
        const events = await takeEvents();
        check(tag, `${year} 'history-frame' emitted ${changes ? 'once' : 'not at all (year unchanged)'}, for the current year, when settled`,
          events.length === (changes ? 1 : 0) && events.every(e => e.year === year && e.now === year && e.settled && ['ready', 'pending', 'unavailable'].includes(e.state)),
          JSON.stringify(events));
        check(tag, `${year} isSettled() after the switch`, await page.evaluate(() => window.__mod.history.isSettled()));
        const s = await frameState(page);
        if (s.history === 'ready') {
          // A frame may carry a snapshotLabel (Present: "… release 2022 · no as-of date") instead of a bare date.
          const when = s.snapshotLabel || s.snapshot;
          check(tag, `${year} ready with snapshot date in credit`, s.credit.startsWith(when) && s.date.includes(when), `${s.credit.slice(0, 40)} | ${s.date}`);
          check(tag, `${year} picker lists every territory`, s.picker === s.features + 1, `${s.picker - 1}/${s.features}`);
          check(tag, `${year} one clean frame`, clean(s, year), JSON.stringify({ ...s, legend: undefined, credit: undefined }));
          check(tag, `${year} legend is source legend, not demo`, !/Demo data|Power A/.test(s.legend) && /No record in this source/.test(s.legend), s.legend.slice(0, 80));
          // Legend explains itself: Homeland / Territory key, split swatches, one row per shown state.
          const key = await page.evaluate(() => {
            const head = document.querySelector('.history-key-head');
            const rows = [...document.querySelectorAll('.history-row-power')];
            const frame = window.__mod.history.frame;
            const statuses = new Set(frame.features.filter(f => !window.__mod.history.homeOf(f.properties)).map(f => f.properties.status));
            return {
              head: head?.innerText || '', rows: rows.length,
              pairs: rows.filter(r => r.querySelectorAll('svg.is-pair rect').length === 2).length,
              occupiedRow: !!document.querySelector('.history-row-occupied'), occupied: statuses.has('occupied'),
              occupiedPaths: document.querySelectorAll('.history-frame:not(.is-outgoing) .history-occupied').length,
              occupiedUnits: frame.features.filter(f => f.properties.status === 'occupied').length,
              footnote: /Deeper band/.test(document.querySelector('.history-credit')?.textContent || ''),
            };
          });
          check(tag, `${year} legend keys Homeland and Territory on every core row`, /Homeland/.test(key.head) && /Territory/.test(key.head) && key.rows > 0 && key.pairs === key.rows && !key.footnote, JSON.stringify(key));
          check(tag, `${year} occupied units hatched, with an "Occupied (hatched)" row`, key.occupiedRow === key.occupied && key.occupiedPaths === key.occupiedUnits, JSON.stringify(key));
        } else {
          check(tag, `${year} pending state is explicit`, s.history === 'pending' && /Source pending/.test(s.legend + s.badge), s.history);
        }
        if (tag === 'desktop') table.push({ year, history: s.history, snapshot: s.snapshot, features: s.features, source: s.credit.split(' · ')[1] || '' });
        await page.screenshot({ path: path.join(output, `act1-${tag}-${year === 2025 ? 'present' : year}.png`) });
      }

      // 2. A real click on a territory opens details with its source and record.
      await page.evaluate(() => window.__mod.setYear(1914));
      await settled(page);
      const target = await page.evaluate(() => {
        const app = window.__mod, stage = app.el.stage.getBoundingClientRect();
        const big = app.history.frame.features.filter(f => !f.properties.small).sort((a, b) => b.area - a.area);
        for (const f of big) {
          const [x, y] = app.transform.apply(app.path.centroid(f));
          const hit = document.elementFromPoint(stage.left + x, stage.top + y);
          if (hit?.__data__ === f && hit.matches('.history-territory')) return { x: stage.left + x, y: stage.top + y, name: f.properties.name, record: f.properties.sourceRecord };
        }
        return null;
      });
      check(tag, 'a large territory is directly clickable', target, '');
      if (target) {
        await page.evaluate(() => { window.__flyBackup = window.__mod.flyToRegion; window.__mod.flyToRegion = () => {}; });
        await tap(target.x, target.y);
        const details = page.getByRole('region', { name: 'Territory details' });
        await details.waitFor();
        const text = await details.innerText();
        check(tag, 'details show date, name, status, source and record', text.includes('1914-12-31') && text.includes(target.name) && /CShapes 2\.1/.test(text) && text.includes(target.record), text.replace(/\s+/g, ' ').slice(0, 160));
        await page.getByRole('button', { name: 'Close territory details' }).click();
      }

      // 2b. One period name for gw-365 everywhere (label, title, aria, picker, card, event);
      //     the source name stays in the card. Display names are catalog copy for review.
      for (const [year, expected] of [[1914, 'Russian Empire'], [1923, 'Soviet Union'], [1960, 'Soviet Union'], [1991, 'Russia']]) {
        await page.evaluate(y => window.__mod.setYear(y), year);
        await settled(page);
        // The name is written on the world map in every period (phone too: a vast homeland
        // whose label point sits in a crowd moves its name to the centre of its territory).
        const shown = await page.evaluate(() => {
          const label = [...document.querySelectorAll('.history-label:not(.is-outgoing)')].find(n => n.__data__.properties.id === 'gw-365');
          const text = label?.querySelector('text');
          return { cls: label?.getAttribute('class'), display: text && getComputedStyle(text).display, text: text?.textContent };
        });
        check(tag, `${year} world view: the gw-365 name "${expected}" is written on the map`, shown.display !== 'none' && shown.text === expected && !/is-dot|is-offscreen/.test(shown.cls), JSON.stringify(shown));
        const names = await page.evaluate(() => {
          const path = document.querySelector('.history-frame:not(.is-outgoing) .history-territory[data-id="gw-365"]');
          const label = [...document.querySelectorAll('.history-label:not(.is-outgoing)')].find(n => n.__data__.properties.id === 'gw-365');
          const option = [...document.querySelectorAll('.history-picker option')].find(o => o.value === 'gw-365');
          const legend = [...document.querySelectorAll('.history-row-power')].find(n => n.dataset.power === 'gw-365');
          return { aria: path?.getAttribute('aria-label'), title: path?.querySelector('title')?.textContent, label: label?.querySelector('text')?.textContent,
            dotTitle: label?.querySelector('title')?.textContent, option: option?.textContent, legend: legend?.querySelector('.history-row-name')?.textContent };
        });
        await page.evaluate(() => { window.__terr = null; window.__mod.listeners.push(e => { if (e.type === 'territory') window.__terr = { name: e.name, sourceName: e.sourceName }; }); });
        // The picker is driven directly: on phone the legend (and its picker) may be folded away.
        await page.evaluate(() => { const sel = document.querySelector('.history-picker select'); sel.value = 'gw-365'; sel.dispatchEvent(new Event('change')); });
        const details = page.getByRole('region', { name: 'Territory details' });
        await details.waitFor();
        const card = { h2: await details.locator('h2').innerText(), source: await details.locator('.history-source-name').innerText().catch(() => '') };
        const terr = await page.evaluate(() => window.__terr);
        const all = [names.aria, names.title, names.label, names.dotTitle, names.option, names.legend, card.h2, terr?.name];
        check(tag, `${year} gw-365 is "${expected}" in label, title, aria, picker, legend, card and event`, all.every(n => n === expected), JSON.stringify({ names, card, terr }));
        check(tag, `${year} card keeps the source name "Russia (Soviet Union)"`, /Source name · Russia \(Soviet Union\)/.test(card.source) && terr?.sourceName === 'Russia (Soviet Union)', card.source);
        if (year === 1991) await page.screenshot({ path: path.join(output, `act1-${tag}-1991-russia-card.png`) });
        await page.getByRole('button', { name: 'Close territory details' }).click();
      }

      // 2c. Settler-colonial hatch: only the four states named in PROJECT_PLAN, only where independent.
      for (const [year, ids] of [[1763, []], [1826, ['clio-united-states-of-america']], [1960, ['gw-2', 'gw-20', 'gw-900', 'gw-920']]]) {
        await page.evaluate(y => window.__mod.setYear(y), year);
        await settled(page);
        const got = await page.evaluate(() => ({
          ids: [...document.querySelectorAll('.history-frame:not(.is-outgoing) path.history-settler')].map(n => n.dataset.id).sort(),
          fill: document.querySelector('.history-frame:not(.is-outgoing) path.history-settler')?.getAttribute('fill') || null,
          row: !!document.querySelector('.history-row-settler'),
        }));
        check(tag, `${year} settler hatch on ${ids.join(', ') || 'no unit'}`, JSON.stringify(got.ids) === JSON.stringify(ids.slice().sort()) && got.row === ids.length > 0 && (!ids.length || got.fill === 'url(#pat-settler)'), JSON.stringify(got));
      }

      // 3. A tiny-island dot is clickable at world view (generous target).
      await page.evaluate(() => window.__mod.setYear(1960));
      await settled(page);
      await sleep(200);
      const dot = await page.evaluate(() => {
        const app = window.__mod, stage = app.el.stage.getBoundingClientRect();
        const chrome = [...app.root.querySelectorAll('.mod-header,.mod-year,.mod-acts,.mod-legend,.mod-timeline,.history-lab:not([hidden])')].map(n => n.getBoundingClientRect());
        const free = (x, y) => !chrome.some(r => x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14);
        const nodes = [...document.querySelectorAll('.history-label.is-tiny.is-dot:not(.is-offscreen)')];
        const out = [];
        for (const node of nodes) {
          const f = node.__data__;
          const x = stage.left + f.screen[0], y = stage.top + f.screen[1];
          // isolated: no other dot within the hit radius, so the expected answer is unique
          const r = Number(node.querySelector('.history-hit').getAttribute('r'));
          const alone = nodes.every(o => o === node || Math.hypot(o.__data__.screen[0] - f.screen[0], o.__data__.screen[1] - f.screen[1]) > r * 1.6);
          if (free(x, y) && alone) out.push({ name: f.displayName || f.properties.name, x, y, r, area: f.area });
        }
        return out.sort((a, b) => a.area - b.area)[0] || null;
      });
      check(tag, 'an isolated tiny island is drawn as a dot', dot, '');
      if (dot) {
        check(tag, `tiny-island hit target ≥ ${phone ? 26 : 22} px`, dot.r * 2 >= (phone ? 26 : 22), dot.r * 2);
        await tap(dot.x + dot.r * 0.6, dot.y - dot.r * 0.4);   // off-centre, inside the target
        const details = page.getByRole('region', { name: 'Territory details' });
        await details.waitFor();
        check(tag, `tiny island "${dot.name}" opens its own details`, (await details.locator('h2').innerText()) === dot.name, await details.locator('h2').innerText());
        await page.screenshot({ path: path.join(output, `act1-${tag}-tiny-island.png`) });
        await page.getByRole('button', { name: 'Close territory details' }).click();
      }
      await page.evaluate(() => { if (window.__flyBackup) window.__mod.flyToRegion = window.__flyBackup; });

      // 4. Rapid setYear calls: the last one wins and exactly one frame remains.
      const sequence = [1950, 1763, 1991, 1826, 2025, 1914, 1960, 1923, 1975, 1945, 1950, 1960, 1826, 1763, 1923];
      await takeEvents();
      await page.evaluate(async seq => { for (const y of seq) { window.__mod.setYear(y); await new Promise(r => setTimeout(r, 15)); } }, sequence);
      await settled(page);
      await sleep(80);
      const rapid = await takeEvents();
      check(tag, "rapid setYear: 'history-frame' only for the year that settled", rapid.length === 1 && rapid[0].year === 1923 && rapid.every(e => e.year === e.now), JSON.stringify(rapid));
      let s = await frameState(page);
      check(tag, 'rapid setYear: last year wins, one clean frame', clean(s, sequence.at(-1)) && s.snapshot?.startsWith('1923'), JSON.stringify({ year: s.year, snapshot: s.snapshot, groups: s.groups }));

      // 5. A real pointer drag that starts on the thumb (current tick) and crosses the track.
      await page.evaluate(() => window.__mod.setYear(1960));
      await settled(page);
      const track = await page.locator('.mod-track').boundingBox();
      const xAt = i => track.x + track.width * i / 9;
      const y = track.y + track.height / 2;
      await page.evaluate(() => { window.__seen = []; window.__mod.listeners.push(e => { if (e.type === 'year') window.__seen.push(e.state.year); }); });
      await page.mouse.move(xAt(6), y);
      await page.mouse.down();
      for (const i of [7, 8, 9, 8, 5, 3, 1, 0, 1, 2, 3, 2]) { await page.mouse.move(xAt(i), y, { steps: 3 }); await sleep(12); }
      await page.mouse.up();
      await settled(page);
      await sleep(400);
      s = await frameState(page);
      const seen = await page.evaluate(() => window.__seen);
      check(tag, 'drag from the thumb: final year is where the pointer stopped', clean(s, 1914) && s.snapshot === '1914-12-31' && seen.at(-1) === 1914, `${s.year} ${s.snapshot} seen=${seen.join(',')}`);
      const thumb = await page.evaluate(() => document.querySelector('.mod-tick.is-current')?.dataset.year);
      check(tag, 'year display, ticks and map agree after drag', thumb === '1914' && (await page.locator('.mod-year-value').innerText()) === '1914', thumb);

      // 6. Transitions for both pairs, both directions: mid-state, then no residue.
      await page.keyboard.press('l');            // open the lab (frame screenshots above are without it)
      await page.locator('.history-lab-slow').check();
      for (const [a, b] of [[1763, 1826], [1950, 1960]]) {
        for (const [from, to] of [[a, b], [b, a]]) {
          await page.evaluate(y => window.__mod.setYear(y), from);
          await settled(page);
          await page.evaluate(y => window.__mod.setYear(y), to);
          const mid = await page.evaluate(() => ({ mode: window.__mod.root.dataset.transition, date: document.querySelector('.history-date').textContent, groups: document.querySelectorAll('.history-frame').length }));
          check(tag, `${from}→${to} runs a transition showing both dates`, mid.mode && mid.date.includes('→') && mid.groups === 2, JSON.stringify(mid));
          if (from === a) check(tag, `${from}→${to} keeps matching outlines (local mode)`, mid.mode === 'local', mid.mode);
          await sleep(900);
          await page.screenshot({ path: path.join(output, `act1-${tag}-transition-${from}-${to}-mid.png`) });
          await settled(page);
          s = await frameState(page);
          check(tag, `${from}→${to} leaves exactly one clean frame`, clean(s, to), JSON.stringify({ groups: s.groups, outgoing: s.outgoing, faded: s.faded, wrongFill: s.wrongFill, paths: s.paths, features: s.features }));
        }
      }
      await page.locator('.history-lab-slow').uncheck();
      // The lab preview loops A→B→A; stopping it mid-switch must leave no ghost layer.
      await page.getByRole('button', { name: 'Preview 1950 ⇄ 1960' }).click();
      await page.waitForFunction(() => window.__mod.state.year === 1950);
      await page.waitForFunction(() => window.__mod.state.year === 1960, null, { timeout: 8000 });
      await sleep(250);
      await page.getByRole('button', { name: /Stop 1950 ⇄ 1960/ }).click();
      await settled(page);
      s = await frameState(page);
      check(tag, 'lab preview stops cleanly', clean(s, 1960), JSON.stringify({ groups: s.groups, year: s.year }));
      // Interrupting a running switch with the next year finishes the old one instantly.
      await page.evaluate(() => { window.__mod.setYear(1950); window.__mod.setYear(1960); window.__mod.setYear(1950); });
      const interrupted = await page.evaluate(() => document.querySelectorAll('.history-frame').length);
      await settled(page);
      s = await frameState(page);
      check(tag, 'interrupted switches never stack layers', interrupted <= 2 && clean(s, 1950), `${interrupted} groups mid, ${s.groups} after`);

      // 6b. Change marks (history-b): carmine outline on what changed between two snapshots of one
      //     source, dashed ghost of an old outline; never on a source crossfade; no residue.
      const marks = () => page.evaluate(() => ({
        change: [...document.querySelectorAll('.history-marks path.history-change')].map(n => n.dataset.id),
        ghost: [...document.querySelectorAll('.history-marks path.history-ghost')].map(n => n.dataset.id),
        statics: document.querySelectorAll('.history-marks path.is-static').length,
      }));
      // Units of `to` whose status or administering power differ from `from` (computed from the data).
      const statusChanged = (from, to) => page.evaluate(([a, b]) => {
        const h = window.__mod.history;
        const A = h.parsed.get(h.entryFor(a).file), B = h.parsed.get(h.entryFor(b).file);
        const before = new Map(A.features.map(f => [f.properties.id, f]));
        const out = { changed: [], unchanged: [] };
        for (const f of B.features) {
          const o = before.get(f.properties.id);
          const diff = !o || o.properties.status !== f.properties.status || (o.properties.administeringPower || null) !== (f.properties.administeringPower || null) || o.sig !== f.sig;
          const same = o && !diff && (o.displayName || o.properties.name) === (f.displayName || f.properties.name) && o.fillTarget === f.fillTarget;
          if (diff) out.changed.push(f.properties.id); else if (same) out.unchanged.push(f.properties.id);
        }
        return out;
      }, [from, to]);
      for (const [from, to] of [[1950, 1960], [1960, 1950]]) {
        await page.evaluate(y => window.__mod.setYear(y), from);
        await settled(page);
        await takeEvents();
        await page.evaluate(y => window.__mod.setYear(y), to);
        await sleep(650);
        const mid = await marks();
        const want = await statusChanged(from, to);
        const set = new Set(mid.change);
        check(tag, `${from}→${to}: every unit whose status, power or borders changed is outlined`, want.changed.length > 10 && want.changed.every(id => set.has(id)), `${mid.change.length} outlined, missing ${want.changed.filter(id => !set.has(id)).join(',')}`);
        check(tag, `${from}→${to}: unchanged units get no outline`, want.unchanged.length > 50 && want.unchanged.every(id => !set.has(id)), want.unchanged.filter(id => set.has(id)).join(','));
        if (from === 1950) await page.screenshot({ path: path.join(output, `act1-${tag}-marks-1950-1960-mid.png`) });
        await settled(page);
        const atSettle = await marks();
        const events = await takeEvents();
        check(tag, `${from}→${to}: 'history-frame' is not delayed by the fading outline`, events.length === 1 && events[0].year === to && atSettle.change.length > 0, JSON.stringify({ events, atSettle: atSettle.change.length }));
        const caption = await page.evaluate(() => ({ hint: document.querySelector('.mod-world-hint').textContent, row: document.querySelector('.history-row-changed')?.textContent || '' }));
        check(tag, `${from}→${to}: caption names both snapshot dates, not one year`, /between the 1950-12-31 and 1960-12-31 snapshots/.test(caption.hint) && caption.row.includes(`${from}-12-31`), JSON.stringify(caption));
        await sleep(2300);
        const after = await marks();
        s = await frameState(page);
        check(tag, `${from}→${to}: outlines gone after ≈2 s, one clean frame`, !after.change.length && !after.ghost.length && clean(s, to), JSON.stringify(after));
        const gone = await page.evaluate(() => ({ row: !!document.querySelector('.history-row-changed'), hint: document.querySelector('.mod-world-hint').textContent }));
        check(tag, `${from}→${to}: legend row and hint about the outlines go with them`, !gone.row && !/Outlined briefly/.test(gone.hint), JSON.stringify(gone));
      }
      // Card: the change is dated between the snapshots, with the CShapes record start.
      await page.evaluate(() => window.__mod.setYear(1960));
      await settled(page);
      await page.evaluate(() => { const sel = document.querySelector('.history-picker select'); sel.value = 'gw-433'; sel.dispatchEvent(new Event('change')); });
      let card = await page.getByRole('region', { name: 'Territory details' }).innerText();
      check(tag, 'Senegal 1960 card: changed between the 1950 and 1960 snapshots, independent from the record start', /Changed between the 1950-12-31 and 1960-12-31 snapshots: Colony · France → Independent/.test(card) && /independent from 1960-06-21 \(CShapes record start\)/.test(card), card.replace(/\s+/g, ' ').slice(0, 200));
      await page.getByRole('button', { name: 'Close territory details' }).click();
      // 1975 → 1991: ghost of the 1975 gw-365 outline mid-switch, gone afterwards; names and colours right.
      await page.evaluate(() => window.__mod.setYear(1975));
      await settled(page);
      await page.evaluate(() => window.__mod.setYear(1991));
      await sleep(450);
      let mid = await marks();
      check(tag, '1975→1991: ghost of the Soviet outline and outlines on the new states mid-switch', mid.ghost.includes('gw-365') && ['gw-365', 'gw-369', 'gw-705', 'gw-366'].every(id => mid.change.includes(id)), JSON.stringify({ ghost: mid.ghost, n: mid.change.length }));
      await page.screenshot({ path: path.join(output, `act1-${tag}-marks-1975-1991-mid.png`) });
      await settled(page);
      await sleep(1700);
      mid = await marks();
      const ru = await page.evaluate(() => {
        const n = document.querySelector('.history-frame:not(.is-outgoing) .history-territory[data-id="gw-365"]');
        return { fill: n.getAttribute('fill'), name: n.getAttribute('aria-label'), home: window.__mod.history.display('gw-365').home };
      });
      check(tag, '1975→1991: ghost gone, Russia raw umber and named Russia', !mid.ghost.length && !mid.change.length && ru.fill === ru.home && ru.home === '#9a7b6b' && ru.name === 'Russia', JSON.stringify(ru));
      // Source-family crossfade (1826 → 1914): never any marks.
      await page.evaluate(() => window.__mod.setYear(1826));
      await settled(page);
      await page.evaluate(() => window.__mod.setYear(1914));
      await sleep(400);
      mid = await marks();
      const crossMode = await page.evaluate(() => window.__mod.root.dataset.transition);
      check(tag, '1826→1914 (source crossfade): no change outlines or ghosts', crossMode === 'snapshot' && !mid.change.length && !mid.ghost.length, JSON.stringify({ crossMode, mid }));
      await settled(page);

      // Germany: 1945 occupied units with display names; 1950 FRG / GDR outlined in charcoal; 1991 dates.
      await page.evaluate(() => window.__mod.setYear(1945));
      await settled(page);
      const de45 = await page.evaluate(() => ['gw-260', 'gw-265'].map(id => {
        const n = document.querySelector(`.history-frame:not(.is-outgoing) .history-territory[data-id="${id}"]`);
        const label = [...document.querySelectorAll('.history-label:not(.is-outgoing)')].find(l => l.__data__.properties.id === id);
        const option = [...document.querySelectorAll('.history-picker option')].find(o => o.value === id);
        return { id, aria: n?.getAttribute('aria-label'), label: label?.querySelector('text')?.textContent, option: option?.textContent, status: n?.dataset.status, occupied: !!document.querySelector(`.history-frame:not(.is-outgoing) .history-occupied[data-id="${id}"]`), power: n?.__data__.properties.administeringPower };
      }));
      const names45 = { 'gw-260': 'Germany (occupied, western part)', 'gw-265': 'Germany (occupied, eastern part)' };
      check(tag, '1945: two occupied German units named as occupied parts (label, aria, picker), hatched, powers as coded',
        // The map label may use the catalog short form ("Germany (occ.)") when the full name has no room.
        de45.every(d => [d.aria, d.option].every(n => n === names45[d.id]) && [names45[d.id], 'Germany (occ.)'].includes(d.label) && d.status === 'occupied' && d.occupied) && de45[0].power === 'gw-2' && de45[1].power === 'gw-365', JSON.stringify(de45));
      await page.evaluate(() => { const sel = document.querySelector('.history-picker select'); sel.value = 'gw-260'; sel.dispatchEvent(new Event('change')); });
      card = await page.getByRole('region', { name: 'Territory details' }).innerText();
      check(tag, '1945 card keeps the source name German Federal Republic', /Source name · German Federal Republic/.test(card) && /Germany \(occupied, western part\)/.test(card), card.replace(/\s+/g, ' ').slice(0, 160));
      await page.getByRole('button', { name: 'Close territory details' }).click();
      await page.evaluate(() => window.__mod.setYear(1950));
      await settled(page);
      const de50 = await page.evaluate(() => ({
        outlines: [...document.querySelectorAll('.history-frame:not(.is-outgoing) path.history-outline')].map(n => ({ id: n.dataset.id, power: n.dataset.power, stroke: getComputedStyle(n).stroke, fill: getComputedStyle(n).fill, ve: getComputedStyle(n).vectorEffect })),
        fills: ['gw-260', 'gw-265'].map(id => document.querySelector(`.history-frame:not(.is-outgoing) .history-territory[data-id="${id}"]`).getAttribute('fill')),
        paper: window.__mod.theme.palette.independent,
        row: document.querySelector('.history-row-outline')?.textContent || '',
      }));
      check(tag, '1950: FRG and GDR outlined in charcoal (no fill), border between them kept, legend row',
        de50.outlines.map(o => o.id).sort().join() === 'gw-260,gw-265' && de50.outlines.every(o => o.power === 'gw-255' && o.stroke === 'rgb(61, 60, 58)' && o.fill === 'none' && o.ve === 'non-scaling-stroke')
        && de50.fills.every(f => f === de50.paper) && /Germany/.test(de50.row), JSON.stringify(de50));
      await page.evaluate(() => window.__mod.setYear(1991));
      await settled(page);
      await page.evaluate(() => { const sel = document.querySelector('.history-picker select'); sel.value = 'gw-260'; sel.dispatchEvent(new Event('change')); });
      card = await page.getByRole('region', { name: 'Territory details' }).innerText();
      const de91 = await page.evaluate(() => ({ fill: document.querySelector('.history-frame:not(.is-outgoing) .history-territory[data-id="gw-260"]').getAttribute('fill'), outlines: document.querySelectorAll('.history-frame:not(.is-outgoing) path.history-outline').length, gdr: !!window.__mod.history.frame.features.find(f => f.properties.id === 'gw-265') }));
      check(tag, '1991: one German unit in charcoal, card separates map date from the 1990-10-03 record start',
        de91.fill === '#3d3c3a' && !de91.outlines && !de91.gdr && /Map date 1991-12-31 · unified from 1990-10-03 \(CShapes record start\)/.test(card), JSON.stringify({ de91, card: card.replace(/\s+/g, ' ').slice(0, 120) }));
      await page.getByRole('button', { name: 'Close territory details' }).click();

      // Interrupt safety: pause, or drag the timeline, in the middle of a switch (both directions).
      const residue = async (label, year) => {
        await settled(page);
        await sleep(2300);
        const m = await marks();
        const st = await frameState(page);
        const ru = await page.evaluate(() => {
          const n = document.querySelector('.history-frame:not(.is-outgoing) .history-territory[data-id="gw-365"]');
          return n ? { name: n.getAttribute('aria-label'), fill: n.getAttribute('fill'), want: n.__data__.fillTarget, expect: window.__mod.history.displayName(n.__data__.properties) } : null;
        });
        check(tag, `${label}: no ghost, outline, wrong colour or wrong name left`, !m.change.length && !m.ghost.length && clean(st, year) && (!ru || (ru.name === ru.expect && ru.fill === ru.want)), JSON.stringify({ m, year: st.year, groups: st.groups, wrongFill: st.wrongFill, ru }));
      };
      for (const [from, to] of [[1950, 1960], [1960, 1950], [1975, 1991], [1991, 1975]]) {
        await page.evaluate(y => window.__mod.setYear(y), from);
        await settled(page);
        if (to > from) {
          // Forward: a real Play step (the frame is held first, then the switch starts).
          await page.evaluate(() => window.__mod.play());
          await page.waitForFunction(y => window.__mod.state.year !== y, from, { timeout: 15000 });
        } else {
          // Play only steps forward: switch backwards, then start and pause playback mid-switch.
          await page.evaluate(y => { window.__mod.setYear(y); window.__mod.play(); }, to);
        }
        await sleep(350);
        await page.evaluate(() => window.__mod.stop());
        const yearNow = await page.evaluate(() => window.__mod.state.year);
        await residue(`pause mid ${from}→${yearNow}`, yearNow);
      }
      const trackBox = await page.locator('.mod-track').boundingBox();
      const tickX = i => trackBox.x + trackBox.width * i / 9;
      const trackY = trackBox.y + trackBox.height / 2;
      for (const [from, to, dragTo] of [[1950, 1960, 8], [1960, 1950, 7], [1975, 1991, 4], [1991, 1975, 8]]) {
        await page.evaluate(y => window.__mod.setYear(y), from);
        await settled(page);
        await page.evaluate(y => window.__mod.setYear(y), to);
        await sleep(400);
        const before = await marks();
        await page.mouse.move(tickX([1763, 1826, 1914, 1923, 1945, 1950, 1960, 1975, 1991, 2025].indexOf(to)), trackY);
        await page.mouse.down();
        await page.mouse.move(tickX(dragTo), trackY, { steps: 4 });
        const during = await marks();
        await page.mouse.up();
        const year = [1763, 1826, 1914, 1923, 1945, 1950, 1960, 1975, 1991, 2025][dragTo];
        check(tag, `drag mid ${from}→${to}: marks cleared as soon as the scrub switches`, before.change.length > 0 && !during.change.length && !during.ghost.length, JSON.stringify({ before: before.change.length, during }));
        await residue(`drag mid ${from}→${to} to ${year}`, year);
      }
      // The Lab Africa preview flies to an Africa region first, then loops 1950 ⇄ 1960 with the camera still.
      await page.getByRole('button', { name: 'Preview West Africa 1950 ⇄ 1960' }).click();
      await page.waitForFunction(() => window.__mod.state.regionId === 'west-africa' && window.__mod.state.year === 1950, null, { timeout: 8000 });
      await page.waitForFunction(() => window.__mod.state.year === 1960, null, { timeout: 12000 });
      const camera = await page.evaluate(() => String(window.__mod.transform));
      await sleep(500);
      const preview = await marks();
      const camera2 = await page.evaluate(() => String(window.__mod.transform));
      await page.screenshot({ path: path.join(output, `act1-${tag}-lab-africa-mid.png`) });
      await page.getByRole('button', { name: /Stop West Africa 1950 ⇄ 1960/ }).click();
      check(tag, 'Lab "Preview West Africa 1950 ⇄ 1960": in West Africa, camera still, outlines shown', preview.change.length > 0 && camera === camera2, JSON.stringify({ n: preview.change.length, camera, camera2 }));
      await residue('Africa preview stopped', 1960);
      await page.getByRole('button', { name: 'Back to world' }).click();
      await page.waitForFunction(() => window.__mod.state.view === 'world' && !window.__mod.state.flying);

      // 7. Focus ring follows the territory boundary, not a rectangle.
      if (!phone) {
        const focus = await page.evaluate(() => {
          const node = document.querySelector('.history-frame .history-territory[aria-label="France"]');
          node.focus();
          const style = getComputedStyle(node);
          return { outline: style.outlineStyle, stroke: Number.parseFloat(style.strokeWidth), vectorEffect: style.vectorEffect };
        });
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        const ring = await page.evaluate(() => {
          const node = document.activeElement;
          const style = getComputedStyle(node);
          return { tag: node.tagName, visible: node.matches(':focus-visible'), outline: style.outlineStyle, stroke: Number.parseFloat(style.strokeWidth) };
        });
        check(tag, 'keyboard focus: no rectangular box, boundary highlighted', focus.outline === 'none' && ring.outline === 'none' && ring.visible && ring.stroke >= 2 && focus.vectorEffect === 'non-scaling-stroke', JSON.stringify({ focus, ring }));
      }

      // 8. Phone/desktop: legend and details never cover Back, Play, act switch or close.
      await page.evaluate(() => window.__mod.setYear(1960));
      await settled(page);
      await page.locator('.history-lab-close').click();
      const coverage = async label => page.evaluate(label => {
        const vis = s => { const n = document.querySelector(s); if (!n || n.hidden) return null; const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.1 || cs.pointerEvents === 'none') return null; const r = n.getBoundingClientRect(); return r.width ? r : null; };
        const panels = { legend: vis('.mod-legend'), details: vis('.history-details') };
        const buttons = { back: vis('.mod-back'), play: vis('.mod-play'), acts: vis('.mod-acts'), close: vis('.history-close') };
        const bad = [];
        for (const [a, ra] of Object.entries(panels)) for (const [b, rb] of Object.entries(buttons)) {
          if (!ra || !rb || (a === 'details' && b === 'close')) continue;
          if (Math.min(ra.right, rb.right) > Math.max(ra.left, rb.left) && Math.min(ra.bottom, rb.bottom) > Math.max(ra.top, rb.top)) bad.push(`${a}×${b}`);
        }
        for (const [b, rb] of Object.entries(buttons)) {
          if (!rb) continue;
          const el = document.elementFromPoint(rb.left + rb.width / 2, rb.top + rb.height / 2);
          const sel = { back: '.mod-back', play: '.mod-play', acts: '.mod-acts', close: '.history-close' }[b];
          if (!el?.closest(sel)) bad.push(`${b} not on top`);
        }
        return { label, bad, shown: Object.keys(buttons).filter(k => buttons[k]) };
      }, label);
      let cov = await coverage('world');
      check(tag, 'world view: no panel covers a button', !cov.bad.length, JSON.stringify(cov));
      // Phone folds the legend by default; one tap on its toggle opens it (and the picker).
      const toggle = page.locator('.mod-legend-toggle');
      if (await toggle.isVisible()) {
        await toggle.click();
        cov = await coverage('world, legend open');
        check(tag, 'world view, legend open: no panel covers a button', !cov.bad.length, JSON.stringify(cov));
      }
      await page.getByLabel('Find a territory').selectOption({ label: 'Algeria' });
      await page.waitForFunction(() => window.__mod.state.view === 'region' && !window.__mod.state.flying);
      await sleep(350);
      cov = await coverage('region + details');
      check(tag, 'region + details: Back, Play, acts and close all reachable', !cov.bad.length && cov.shown.includes('back') && cov.shown.includes('close'), JSON.stringify(cov));
      await page.screenshot({ path: path.join(output, `act1-${tag}-details.png`) });
      await page.getByRole('button', { name: 'Close territory details' }).click();
      cov = await coverage('region');
      check(tag, 'region, details closed: no overlap', !cov.bad.length, JSON.stringify(cov));
      await page.getByRole('button', { name: 'Back to world' }).click();
      await page.waitForFunction(() => window.__mod.state.view === 'world' && !window.__mod.state.flying);

      // 9. Act II round trip restores the Act I source frame.
      await page.evaluate(() => window.__mod.setYear(1950));
      await settled(page);
      await page.getByRole('button', { name: /Trade Dependence/ }).click();
      await sleep(300);
      const act2 = await page.evaluate(() => ({ history: window.__mod.root.dataset.history ?? null, legend: document.querySelector('.mod-legend').innerText, act: window.__mod.state.act, year: window.__mod.state.year, shapes: document.querySelectorAll('.history-frame').length }));
      check(tag, 'Act II: demo trade layer, no history layer', act2.history === null && /No data/i.test(act2.legend) && act2.act === 2 && act2.shapes === 0, JSON.stringify({ ...act2, legend: act2.legend.slice(0, 40) }));
      await page.screenshot({ path: path.join(output, `act1-${tag}-act2.png`) });
      await page.getByRole('button', { name: /Formal Independence/ }).click();
      await settled(page);
      s = await frameState(page);
      // Entered Act II from 1950 and left it untouched: Act I resumes at 1950 (not 1960).
      check(tag, 'back to Act I: resumes at the Act I year that was left, source frame restored', clean(s, 1950) && s.history === 'ready' && s.credit.startsWith(s.snapshot), JSON.stringify({ year: s.year, snapshot: s.snapshot, history: s.history }));

      // 10. The lab toggles with L.
      await page.keyboard.press('l');
      check(tag, 'L opens the lab', await page.locator('.history-lab').isVisible());
      await page.keyboard.press('l');

      const metrics = await page.evaluate(() => window.__mod.history.metrics);
      await fs.writeFile(path.join(output, `act1-${tag}-metrics.json`), JSON.stringify(metrics, null, 1));
      check(tag, 'no page or console errors', !errors.length, errors.join(' | '));
      await page.close();

      // 11. Reduced motion: switches are instant.
      const reduced = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce' });
      const r = await openPage(reduced, '/proto.html?theme=plate&year=1950');
      await r.page.evaluate(() => window.__mod.history.load('act1/1960-cshapes-review.geojson'));
      const instant = await r.page.evaluate(() => {
        window.__mod.setYear(1960);
        return { transition: window.__mod.root.dataset.transition ?? null, groups: document.querySelectorAll('.history-frame').length, snapshot: window.__mod.history.frame.snapshotDate };
      });
      check(tag, 'reduced motion: instant switch, one frame', instant.transition === null && instant.groups === 1 && instant.snapshot === '1960-12-31', JSON.stringify(instant));
      // Reduced motion: change outlines are static (no fade, no ghost) and replaced by the next switch.
      const rm = await r.page.evaluate(async () => {
        const count = () => ({ change: document.querySelectorAll('.history-marks .history-change').length, statics: document.querySelectorAll('.history-marks .is-static').length, ghost: document.querySelectorAll('.history-marks .history-ghost').length });
        const a = count();
        await new Promise(res => setTimeout(res, 2500));
        const b = count();
        window.__mod.setYear(1975);
        await new Promise(res => setTimeout(res, 300));
        const ids = [...document.querySelectorAll('.history-marks .history-change')].map(n => n.dataset.id);
        return { a, b, c: count(), senegal: ids.includes('gw-433'), algeria: ids.includes('gw-615') };
      });
      check(tag, 'reduced motion: static change outlines, no ghost, replaced on the next switch',
        rm.a.change > 10 && rm.a.statics === rm.a.change && !rm.a.ghost && rm.b.change === rm.a.change && rm.c.change > 0 && !rm.senegal && rm.algeria, JSON.stringify(rm));
      await reduced.close();

      // 12. Pending entries: explicit "Source pending", neutral land, no demo colours.
      const pending = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone });
      await pending.route('**/data/act1-frames.json', route => route.fulfill({ json: {
        powers: [], frames: { 1960: 'act1/1960-cshapes-review.geojson', 1923: { pending: 'Test reason: layer not delivered.' } },
      } }));
      const p = await openPage(pending, '/proto.html?theme=plate&year=1923');
      const state = await p.page.evaluate(() => ({
        history: window.__mod.root.dataset.history,
        badge: document.querySelector('.mod-demo-badge').textContent,
        legend: document.querySelector('.mod-legend').innerText,
        date: document.querySelector('.history-date').textContent,
        fills: [...new Set([...document.querySelectorAll('.layer-land .country')].map(n => getComputedStyle(n).fill))],
        markers: getComputedStyle(document.querySelector('.layer-markers')).display,
      }));
      check(tag, 'pending year: badge, note and legend say Source pending', state.history === 'pending' && state.badge === 'Source pending' && /Source pending/.test(state.legend) && /Test reason/.test(state.legend) && state.date === 'Source pending', JSON.stringify(state));
      check(tag, 'pending year: land is one neutral colour, no demo markers', state.fills.length === 1 && state.markers === 'none', state.fills.join(','));
      await p.page.screenshot({ path: path.join(output, `act1-${tag}-pending.png`) });
      await p.page.evaluate(() => window.__mod.setYear(1914));
      await settled(p.page);
      check(tag, 'unregistered year is pending too', await p.page.evaluate(() => window.__mod.root.dataset.history) === 'pending');
      await p.page.evaluate(() => window.__mod.setYear(1960));
      await settled(p.page);
      check(tag, 'registered year after pending is ready', await p.page.evaluate(() => window.__mod.root.dataset.history) === 'ready');
      check(tag, 'pending flow: no errors', !p.errors.length, p.errors.join(' | '));
      await pending.close();
    } finally {
      await context.close();
    }
    const mine = results.filter(r => r.tag === tag);
    console.log(`Act I frames [${tag}] ${mine.filter(r => r.ok).length}/${mine.length} ok`);
  }
} finally {
  await browser.close();
}
await fs.writeFile(path.join(output, 'act1-frames-report.json'), JSON.stringify({ results, table }, null, 1));
const failed = results.filter(r => !r.ok);
console.log(failed.length ? `FAILED: ${failed.length}` : 'ALL PASS');
process.exit(failed.length ? 1 : 0);
