// Act I performance probe, 1763 → 1945 (opening, story segments, plain playback to 1945).
// usage: node tests/perf-act1.mjs [--base URL] [--json FILE] [--profile] [--headed]
// Drives the story with short reading times (Continue after a moment) but lets every change,
// flight and switch run at its own speed, and reports per phase: frames, mean fps, p95 / max
// frame time, frames over 33 ms, long tasks (> 50 ms) and the longest one. --profile adds the
// top self-time functions of each phase (CDP Profiler) for the hot-spot hunt.
import { chromium } from 'playwright';
import fs from 'node:fs';

const args = process.argv.slice(2);
let base = 'http://127.0.0.1:5173', json = null, profile = false, headed = false, reduced = false, trace = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--base') base = args[++i];
  else if (args[i] === '--json') json = args[++i];
  else if (args[i] === '--profile') profile = true;
  else if (args[i] === '--headed') headed = true;
  else if (args[i] === '--reduced') reduced = true;
  else if (args[i] === '--trace') trace = args[++i];
}

const browser = await chromium.launch({ channel: 'chrome', headless: !headed });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
await page.addInitScript(() => {
  window.__perf = { phase: 'load', frames: [], long: [] };
  let last = performance.now();
  const tick = now => { window.__perf.frames.push([window.__perf.phase, now - last]); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) window.__perf.long.push([window.__perf.phase, e.duration, e.startTime]);
  }).observe({ type: 'longtask', buffered: true });
});
const cdp = profile ? await context.newCDPSession(page) : null;
if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); }
const profiles = {};
let current = null;
const phase = async name => {
  if (cdp && current) {
    const { profile: p } = await cdp.send('Profiler.stop');
    profiles[current] = topSelf(p);
  }
  current = name;
  await page.evaluate(n => { window.__perf.phase = n; console.timeStamp(`phase:${n}`); }, name);
  if (cdp) await cdp.send('Profiler.start');
};
function topSelf(p) {
  const self = new Map();
  const dt = p.timeDeltas;
  const byId = new Map(p.nodes.map(n => [n.id, n]));
  const hits = new Map();
  p.samples.forEach((id, i) => hits.set(id, (hits.get(id) || 0) + (dt[i] || 0)));
  for (const [id, us] of hits) {
    const n = byId.get(id); const f = n.callFrame;
    if (['(idle)', '(program)', '(root)'].includes(f.functionName)) continue;
    const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`;
    self.set(key, (self.get(key) || 0) + us / 1000);
  }
  return [...self].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, ms]) => `${ms.toFixed(0)}ms ${k}`);
}
const q = (fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout });
const click = sel => page.evaluate(s => document.querySelector(s)?.click(), sel);
const storyOn = () => page.evaluate(() => document.querySelector('.mod-app').classList.contains('is-story'));

if (trace) await browser.startTracing(page, { path: trace, categories: ['devtools.timeline'] });
await page.goto(`${base}/proto.html?theme=plate`);
await q(() => window.__mod?.history && document.querySelector('.mod-app').dataset.history === 'ready', null, 30000);

// Opening.
await phase('intro: era card');
await q(() => document.querySelector('.story-overview.is-on'), null, 15000);
await phase('intro: overview');
await page.waitForTimeout(1500);
await click('.story-overview .story-continue');
for (let i = 0; i < 5; i++) {
  await phase(`intro: tour ${i + 1}`);
  await q(n => document.querySelectorAll('.story-tour').length >= 1 && document.querySelector('.story-caption.is-on') && !document.querySelector('.story-tour.is-seen'), i, 10000);
  await page.waitForTimeout(2600);
  await page.evaluate(() => document.querySelector('.story-tour')?.classList.add('is-seen'));
  await click('.story-caption .story-continue');
}
await q(() => !document.querySelector('.mod-app').classList.contains('is-story'), null, 10000);
await page.waitForTimeout(600);

// One story segment: lead + flight, reading (cut short), change, after (cut short), tail + switch.
async function segment(label) {
  await phase(`${label}: start`);
  await click('.mod-play');
  let n = 0;
  for (;;) {
    const state = await page.waitForFunction(() => {
      const app = document.querySelector('.mod-app');
      if (!app.classList.contains('is-story')) return 'done';
      const card = document.querySelector('.story-card.is-on');
      if (card && !window.__mod.state.flying) return 'card';
      return false;
    }, null, { timeout: 90000 }).then(h => h.jsonValue());
    if (state === 'done') break;
    const title = await page.textContent('.story-card .story-title');
    n++;
    await phase(`${label}: ${title.slice(0, 26)} · read`);
    await page.waitForTimeout(700);
    await click('.story-card .story-continue');
    const isSwitch = await page.evaluate(() => true);
    await phase(`${label}: ${title.slice(0, 26)} · change`);
    await q(() => !document.querySelector('.story-card .story-continue').hidden && document.querySelector('.story-card .story-phase').textContent === '', null, 60000);
    await phase(`${label}: ${title.slice(0, 26)} · after`);
    await page.waitForTimeout(500);
    await phase(`${label}: next ${n} (lead / flight / tail)`);
    await click('.story-card .story-continue');
  }
  await page.waitForFunction(() => window.__mod.history.isSettled(), null, { timeout: 20000 });
  await phase(`${label}: settled`);
  await page.waitForTimeout(800);
}
await segment('1763→1826');
await segment('1826→1914');
await segment('1914→1923');
// 1923 → 1945: plain playback, stops at 1945.
await phase('1923→1945: play');
await click('.mod-play');
await q(() => window.__mod.state.year === 1945, null, 30000);
await phase('1923→1945: switch');
await page.waitForFunction(() => window.__mod.history.isSettled(), null, { timeout: 20000 });
await phase('1923→1945: hold');
await q(() => !window.__mod.state.playing, null, 30000);
await phase('end');
await page.waitForTimeout(300);

const data = await page.evaluate(() => ({ perf: window.__perf, metrics: window.__mod.history.metrics, state: { year: window.__mod.state.year, shown: document.querySelector('.mod-year-value').textContent, overlays: document.querySelectorAll('.story-overlay,.story-tour').length, masks: document.querySelectorAll('mask.story-mask').length, story: document.querySelector('.mod-app').classList.contains('is-story') } }));
if (cdp && current) { const { profile: p } = await cdp.send('Profiler.stop'); profiles[current] = topSelf(p); }
if (trace) await browser.stopTracing();
await browser.close();

const phases = new Map();
for (const [p, dt] of data.perf.frames) {
  if (!phases.has(p)) phases.set(p, { frames: [], long: [] });
  phases.get(p).frames.push(dt);
}
for (const [p, d] of data.perf.long) { if (!phases.has(p)) phases.set(p, { frames: [], long: [] }); phases.get(p).long.push(d); }
const rows = [];
for (const [p, { frames, long }] of phases) {
  if (p === 'load' || p === 'end') { rows.push({ phase: p, long: long.length, longMax: Math.round(Math.max(0, ...long)) }); continue; }
  const f = frames.slice(1).sort((a, b) => a - b);
  if (!f.length) continue;
  const sum = f.reduce((a, b) => a + b, 0);
  rows.push({
    phase: p, frames: f.length, fps: +(1000 * f.length / sum).toFixed(1),
    p95: +f[Math.floor(f.length * 0.95)].toFixed(1), max: +f[f.length - 1].toFixed(1),
    over33: f.filter(x => x > 33.4).length, long: long.length, longMax: Math.round(Math.max(0, ...long)),
  });
}
console.table(rows);
console.log('frame metrics (switches):', data.metrics.map(m => `${m.year}:${m.mode} render ${m.renderMs}ms${m.loadMs != null ? ` load ${m.loadMs} parse ${m.parseMs}` : ''}`).join(' | '));
console.log('end state:', JSON.stringify(data.state));
if (profile) for (const [p, top] of Object.entries(profiles)) if (top.length) console.log(`\n# ${p}\n  ${top.join('\n  ')}`);
if (errors.length) console.log('console:', errors.slice(0, 12).join('\n  '));
if (json) fs.writeFileSync(json, JSON.stringify({ rows, metrics: data.metrics, state: data.state, profiles }, null, 1));
