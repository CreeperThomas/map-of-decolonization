// Act II · Trade Dependence (shared/act2.js, data/act2-trade.json, data/act2-story.json).
// usage: node tests/act2.mjs [--out DIR] [--base URL] [--quick]
// Desktop 1440×900:
//   free map  ?act=2 opens at 1960 with the author's data: colours follow the workbook's classes
//             for Ghana, Senegal and Niger at 1960 / 2008 / 2025, the timeline has the five nodes
//             (1975 and 1991 minor), the legend has six classes and no demo text, the hover readout
//             names the share, the 17 territory marks show at 2025 only, entries replace demo events,
//             switching to Act I from 2008 lands on 1991.
//   story     Play at 1960: era card, introduction, Ghana (31%), Resolution 1514, CFA franc at 1965
//             (Senegal 81%), counter through 1975 / 1991 to 2008 (outlines), Niger 2023 → 2024,
//             territories at 2025, the ending, unlocked at 2025. Every card text is checked
//             against data/act2-story.json. Then a second run is skipped with Escape.
//   handover  Act I Present → "Is it over?" → Act II story starts by itself.
import { chromium } from 'playwright';
import fs from 'node:fs';

const args = process.argv.slice(2);
let out = 'tests/out/act2', base = 'http://127.0.0.1:5173', quick = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') out = args[++i];
  else if (args[i] === '--base') base = args[++i];
  else if (args[i] === '--quick') quick = true;
}
fs.mkdirSync(out, { recursive: true });
const story = JSON.parse(fs.readFileSync(new URL('../data/act2-story.json', import.meta.url)));
const trade = JSON.parse(fs.readFileSync(new URL('../data/act2-trade.json', import.meta.url)));

let failed = 0;
const check = (tag, name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} [${tag}] ${name}${ok ? '' : `  ${detail}`}`);
};
const shareOf = (id, year) => trade.countries[id].share[year - trade.years[0]];
const binOf = (id, year) => trade.countries[id].bin[year - trade.years[0]];

const browser = await chromium.launch({ channel: 'chrome', args: process.env.CHROME_ARGS?.split('|') || [] });
const viewport = { width: 1440, height: 900 };
const tag = 'desktop';
const open = async (query) => {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}/proto.html?theme=plate&${query}`);
  await page.waitForFunction(() => window.__mod?.trade && window.__mod.history, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  return { page, errors, shot: name => page.screenshot({ path: `${out}/${tag}-${name}.png` }) };
};
const fills = (page, ids) => page.evaluate(ids => Object.fromEntries(ids.map(id => {
  const n = document.querySelector(`.layer-land .country[data-id="${id}"]`);
  return [id, { fill: n.style.fill, status: n.dataset.status }];
})), ids);

// ── Free map ─────────────────────────────────────────────────────────────────
{
  const { page, errors, shot } = await open('act=2');
  const ticks = await page.evaluate(() => [...document.querySelectorAll('.mod-tick')].map(t => `${t.dataset.year}${t.classList.contains('is-minor') ? 'm' : ''}`));
  check(tag, 'timeline: 1960, 1975 (minor), 1991 (minor), 2008, 2025', ticks.join() === '1960,1975m,1991m,2008,2025', ticks.join());
  const palette = await page.evaluate(() => Object.fromEntries(['1', '2', '3', '4', '5'].map(b => [b, window.__mod.theme.palette.tradeBin(b)])));
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
  for (const year of [1960, 2008, 2025]) {
    if (year !== 1960) { await page.evaluate(y => window.__mod.setYear(y), year); await page.waitForTimeout(700); }
    const f = await fills(page, ['GHA', 'SEN', 'NER', 'DZA', 'CHN', 'GBR']);
    const want = id => { const b = binOf(id, year); return b in palette ? rgb(palette[b]) : null; };
    const ok = ['GHA', 'SEN', 'NER'].every(id => !want(id) || f[id].fill === want(id));
    check(tag, `${year}: Ghana, Senegal, Niger take the workbook class colour`, ok, JSON.stringify({ f, bins: ['GHA', 'SEN', 'NER'].map(id => binOf(id, year)) }));
    if (year === 1960) check(tag, '1960: Algeria not yet independent, China not in scope', f.DZA.status === 'before' && f.CHN.status === 'na' && f.GBR.status === 'na', JSON.stringify(f));
    const nsgt = await page.evaluate(() => getComputedStyle(document.querySelector('.a2-nsgt')).display);
    check(tag, `${year}: territory marks ${year === 2025 ? 'shown' : 'hidden'}`, (nsgt !== 'none') === (year === 2025), nsgt);
    await shot(`free-${year}`);
  }
  const legend = await page.evaluate(() => ({ text: document.querySelector('.mod-legend').textContent, bins: document.querySelectorAll('.a2-bin').length, badge: getComputedStyle(document.querySelector('.mod-demo-badge')).display, note: document.querySelector('.mod-scene-note').textContent }));
  const usedBins = new Set(Object.values(trade.countries).flatMap(r => [...r.bin]));
  const nBins = trade.bins.filter(b => usedBins.has(b.key)).length;
  check(tag, `legend: ${nBins} classes, no demo text; badge hidden; scene note names the data`, legend.bins === nBins && !/demo/i.test(legend.text) && legend.badge === 'none' && /IMF/.test(legend.note), JSON.stringify(legend));
  // Hover readout.
  await page.evaluate(y => window.__mod.setYear(y), 1960);
  await page.waitForTimeout(500);
  const gha = await page.evaluate(() => {
    const n = document.querySelector('.layer-land .country[data-id="GHA"]');
    const r = n.getBoundingClientRect();
    return [r.left + r.width * 0.45, r.top + r.height * 0.55];
  });
  await page.mouse.move(gha[0], gha[1]);
  await page.waitForTimeout(250);
  const tip = await page.evaluate(() => ({ on: document.querySelector('.a2-tip').classList.contains('is-on'), text: document.querySelector('.a2-tip').textContent }));
  check(tag, 'hover readout: Ghana 31% to the United Kingdom in 1960', tip.on && /Ghana/.test(tip.text) && /31% of goods exports went to United Kingdom in 1960 \(high\)/.test(tip.text), JSON.stringify(tip));
  await shot('free-hover-ghana');
  // Entries replace the demo events.
  const marks = await page.evaluate(() => [...document.querySelectorAll('.layer-markers .marker')].map(m => m.dataset.id));
  // Free mode shows the placed cards whose year has come (2026-12-10): at this year, those up to it.
  const year = await page.evaluate(() => window.__mod.state.year);
  const due = story.beats.filter(b => b.entry && !(b.year > year)).map(b => `a2-${b.id}`);
  check(tag, 'entries: the story cards up to this year, no demo events', marks.join() === due.join() && marks.length > 0, `${year}: ${marks.join()}`);
  await page.mouse.move(10, 400);
  // (the mark's box includes its name tag, so a plain click would land on the land beside it)
  // At world view the first click flies to the region, the second opens the card.
  const clickMark = () => page.evaluate(() => document.querySelector('.layer-markers .marker[data-id="a2-ghana"] .marker-hit').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await clickMark();
  await page.waitForFunction(() => window.__mod.state.view === 'region' && !window.__mod.state.flying, null, { timeout: 6000 });
  await page.waitForTimeout(500);
  await shot('free-region-west-africa');
  await clickMark();
  await page.waitForSelector('.mod-card.is-open', { timeout: 6000 });
  await page.waitForTimeout(900);
  const card = await page.evaluate(() => ({ title: document.querySelector('.pl-title').textContent, body: [...document.querySelectorAll('.pl-body p')].map(p => p.textContent), stamp: !!document.querySelector('.pl-stamp') }));
  const beat = story.beats.find(b => b.id === 'ghana');
  check(tag, 'entry card: the author text verbatim, no demo stamp', card.title === beat.title && JSON.stringify(card.body) === JSON.stringify(beat.body) && !card.stamp, JSON.stringify(card).slice(0, 300));
  await shot('free-entry-ghana');
  await page.evaluate(() => window.__mod.backToWorld());
  await page.waitForTimeout(1800);
  // Act I from 2008 lands on 1991.
  await page.evaluate(() => { window.__mod.setYear(2008); window.__mod.setAct(1); });
  await page.waitForTimeout(400);
  check(tag, 'Act I from Act II 2008 lands on 1991', await page.evaluate(() => window.__mod.state.year === 1991 && window.__mod.state.act === 1));
  check(tag, 'free map: no page errors', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ── Story ────────────────────────────────────────────────────────────────────
if (!quick) {
  const { page, errors, shot } = await open('act=2');
  const state = () => page.evaluate(() => ({
    year: document.querySelector('.mod-year-value').textContent, story: document.querySelector('.mod-app').classList.contains('is-story'),
    title: document.querySelector('.a2-story-layer .story-card.is-on .story-title')?.textContent || null,
    body: [...document.querySelectorAll('.a2-story-layer .story-card.is-on .story-body p')].map(p => p.textContent),
    tags: [...document.querySelectorAll('.a2-story-layer .story-tag')].map(t => t.textContent),
    pin: document.querySelector('.a2-story-layer .story-pin.is-on .story-pin-label')?.textContent || null,
    outlines: document.querySelectorAll('.a2-outline').length,
  }));
  const cont = sel => page.click(`.a2-story-layer ${sel} .story-continue`);
  await page.click('.mod-play');
  await page.waitForSelector('.a2-story-layer .story-era.is-on', { timeout: 5000 });
  await page.waitForTimeout(2600);
  const era = await page.evaluate(() => [...document.querySelectorAll('.a2-story-layer .story-era p')].map(p => p.textContent));
  check(tag, 'story: era card Act II / 1960 – 2025 / Is It Over?', era.join('|') === 'Act II|1960 – 2025|Is It Over?' && (await state()).story, era.join('|'));
  await shot('story-0-era');
  await page.waitForSelector('.a2-story-layer .story-overview.is-on', { timeout: 8000 });
  await page.waitForTimeout(900);
  const intro = await page.evaluate(() => [...document.querySelectorAll('.a2-story-layer .story-overview .story-body p')].map(p => p.textContent));
  check(tag, 'story: introduction verbatim', JSON.stringify(intro) === JSON.stringify(story.opening.overview.body), intro.join(' ').slice(0, 120));
  await shot('story-1-intro');
  await cont('.story-overview');
  for (const beat of story.beats) {
    await page.waitForFunction(t => document.querySelector('.a2-story-layer .story-card.is-on .story-title')?.textContent === t, beat.title, { timeout: 30000 });
    await page.waitForTimeout(2300);
    const s = await state();
    check(tag, `story: ${beat.id} at ${beat.year}, text verbatim`, s.year === String(beat.year) && JSON.stringify(s.body) === JSON.stringify(beat.body), JSON.stringify({ year: s.year, body: s.body[0]?.slice(0, 60) }));
    if (beat.tags) {
      const want = beat.tags.map(id => `${id}`);
      check(tag, `story: ${beat.id} tags ${s.tags.join(', ')}`, s.tags.length >= want.length, s.tags.join());
    }
    if (beat.id === 'ghana') check(tag, 'story: Ghana tag reads 31%', s.tags.some(t => /Ghana · 31%/.test(t)), s.tags.join());
    if (beat.id === 'cfa-franc') check(tag, 'story: Senegal tag reads 81% in 1965', s.tags.some(t => /Senegal · 81%/.test(t)), s.tags.join());
    if (beat.outline === 'quarter') {
      const n = Object.values(trade.countries).filter(c => c.share[2008 - 1960] >= 0.25).length;
      check(tag, `story: 2008 outlines the ${n} countries at 25% and over`, s.outlines === n, `${s.outlines}`);
    }
    if (beat.territories) check(tag, 'story: 17 territory marks shown at 2025', await page.evaluate(() => getComputedStyle(document.querySelector('.a2-nsgt')).display !== 'none' && document.querySelectorAll('.a2-nsgt-mark').length === 17));
    await shot(`story-2-${beat.id}`);
    await cont('.story-card');
    if (beat.to) {
      await page.waitForFunction(y => document.querySelector('.mod-year-value').textContent === String(y), beat.to, { timeout: 15000 });
      await page.waitForTimeout(400);
      const s2 = await state();
      if (beat.id === 'niger-uranium') check(tag, 'story: Niger falls to near 0 in 2024', s2.tags.some(t => /Niger · 0\.0\d%/.test(t)), s2.tags.join());
      await shot(`story-2-${beat.id}-after`);
      await cont('.story-card');
    }
  }
  await page.waitForFunction(() => document.querySelector('.a2-story-layer .story-overview.is-on .story-title')?.textContent === 'The End', null, { timeout: 30000 });
  await page.waitForTimeout(900);
  const end = await page.evaluate(() => [...document.querySelectorAll('.a2-story-layer .story-overview .story-body p')].map(p => p.textContent));
  check(tag, 'story: ending verbatim', JSON.stringify(end) === JSON.stringify(story.ending.body), end.join(' ').slice(0, 80));
  await shot('story-3-end');
  await cont('.story-overview');
  await page.waitForFunction(() => !document.querySelector('.mod-app').classList.contains('is-story'), null, { timeout: 8000 });
  await page.waitForTimeout(900);
  const done = await page.evaluate(() => ({ year: window.__mod.state.year, label: document.querySelector('.mod-year-value').textContent, overlays: document.querySelectorAll('.a2-outline').length, inert: window.__mod.el.stage.inert }));
  check(tag, 'story: ends unlocked at 2025, no overlay left', done.year === 2025 && done.label === '2025' && !done.overlays && !done.inert, JSON.stringify(done));
  await shot('story-4-done');
  // Second run, skipped.
  await page.evaluate(() => window.__mod.setYear(1960));
  await page.waitForTimeout(300);
  await page.click('.mod-play');
  await page.waitForSelector('.a2-story-layer .story-era.is-on', { timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  const skipped = await page.evaluate(() => ({ year: window.__mod.state.year, story: document.querySelector('.mod-app').classList.contains('is-story'), veil: document.querySelector('.a2-story-layer .story-veil').classList.contains('is-on') }));
  check(tag, 'story: Escape skips to 2025, unlocked', skipped.year === 2025 && !skipped.story && !skipped.veil, JSON.stringify(skipped));
  check(tag, 'story: no page errors', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ── Act I → Act II handover ───────────────────────────────────────────────────
if (!quick) {
  const { page, errors, shot } = await open('year=1991&intro=0');
  await page.waitForFunction(() => document.querySelector('.mod-app').dataset.history === 'ready', null, { timeout: 20000 });
  await page.evaluate(() => window.__mod.setYear(2025));
  await page.waitForTimeout(1500);
  await page.click('.mod-play');
  await page.waitForSelector('.mod-app.is-finale', { timeout: 20000 });
  await shot('handover-0-finale');
  await page.waitForSelector('.a2-story-layer .story-era.is-on', { timeout: 20000 });
  const h = await page.evaluate(() => ({ act: window.__mod.state.act, year: window.__mod.state.year }));
  check(tag, 'handover: Act I finale hands over to the Act II story at 1960', h.act === 2 && h.year === 1960, JSON.stringify(h));
  await page.waitForTimeout(1500);
  await shot('handover-1-era');
  check(tag, 'handover: no page errors', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
