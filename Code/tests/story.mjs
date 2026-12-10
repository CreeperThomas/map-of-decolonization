// Act I story mode (shared/story.js, data/act1-story.json).
// usage: node tests/story.mjs [--out DIR] [--base URL]
// Desktop: the opening (era card, overview, five-empire tour) plays on load, then Play at 1763 starts the story, the map is locked, the year counter and
// playhead move, the US beat card appears, Continue starts the change (overlay spreads, counter
// runs 1776 → 1783), then the Haiti beat (1791 → 1804, pin moves to Gonaïves) and Spanish America (1810 → 1826,
// republics change in turn with name tags, Cuba and Puerto Rico outlined), the story ends at 1826 unlocked with no overlay left; then Escape skips a
// second run straight to 1826.
import { chromium } from 'playwright';
import fs from 'node:fs';

const args = process.argv.slice(2);
let out = 'tests/out/story', base = 'http://127.0.0.1:5173';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') out = args[++i];
  else if (args[i] === '--base') base = args[++i];
}
fs.mkdirSync(out, { recursive: true });

let failed = 0;
const check = (tag, name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} [${tag}] ${name}${ok ? '' : `  ${detail}`}`);
};
const isStory = page => page.evaluate(() => document.querySelector('.mod-app').classList.contains('is-story'));

const browser = await chromium.launch({ channel: 'chrome', args: process.env.CHROME_ARGS?.split('|') || [] });
// Desktop only for now (phone layout of story mode is not designed yet, author 2026-12-09).
for (const [tag, viewport] of [['desktop', { width: 1440, height: 900 }]]) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
  await page.goto(`${base}/proto.html?theme=plate`);
  await page.waitForFunction(() => window.__mod?.history && document.querySelector('.mod-app').dataset.history === 'ready', null, { timeout: 20000 });

  // Opening: era card → overview → empire tour, map locked; ends at 1763, unlocked, Play hinted.
  await page.waitForSelector('.story-era.is-on', { timeout: 5000 });
  await page.waitForTimeout(2600);
  const era = await page.evaluate(() => ({ year: document.querySelector('.story-era-year').textContent, sub: document.querySelector('.story-era-sub').textContent, inert: window.__mod.el.stage.inert, skip: document.querySelector('.story-skip').textContent }));
  check(tag, 'opening: era card 1763 over a locked map', era.year === '1763' && !!era.sub && era.inert && /Skip intro/.test(era.skip), JSON.stringify(era));
  await shot('0a-era');
  await page.waitForSelector('.story-overview.is-on', { timeout: 8000 });
  await page.waitForTimeout(900);
  check(tag, 'opening: overview shows the author text, no draft mark', await page.evaluate(() => document.querySelector('.story-overview .story-draft').hidden && /The Colonization/.test(document.querySelector('.story-overview').textContent)));
  await shot('0b-overview');
  await page.click('.story-overview .story-continue');
  const powers = [];
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(n => document.querySelectorAll('.story-tour').length === 1 && document.querySelector('.story-caption.is-on')
      && !document.querySelector('.story-tour[data-power].is-seen'), i, { timeout: 8000 });
    await page.waitForTimeout(1600);
    const stop = await page.evaluate(() => {
      const g = document.querySelector('.story-tour');
      g.classList.add('is-seen');
      return { power: g.dataset.power, name: document.querySelector('.story-caption-name').textContent, flows: g.querySelectorAll('.story-flow').length, tags: document.querySelectorAll('.story-tag').length };
    });
    powers.push(stop);
    if (i === 0 || i === 2 || i === 4) await shot(`0c-tour-${stop.power}`);
    await page.click('.story-caption .story-continue');
    await page.waitForTimeout(400);
  }
  check(tag, 'opening: five empires toured, each with flows and tags', powers.length === 5 && new Set(powers.map(p => p.power)).size === 5 && powers.every(p => p.flows >= 3 && p.tags >= p.flows + 1), JSON.stringify(powers));
  await page.waitForFunction(() => !document.querySelector('.mod-app').classList.contains('is-story'), null, { timeout: 8000 });
  const after = await page.evaluate(() => ({ year: window.__mod.state.year, inert: window.__mod.el.stage.inert, tours: document.querySelectorAll('.story-tour').length, hint: document.querySelector('.mod-app').classList.contains('is-play-hint') }));
  check(tag, 'opening ends at 1763, unlocked, tour cleared, Play hinted', after.year === 1763 && !after.inert && !after.tours && after.hint, JSON.stringify(after));
  await page.waitForTimeout(800);

  await page.click('.mod-play');
  await page.waitForTimeout(1200);
  const lead = await page.evaluate(() => ({
    year: window.__mod.state.year, shown: +document.querySelector('.mod-year-value').textContent,
    fill: parseFloat(window.__mod.el.track.querySelector('.mod-track-fill').style.width), inert: window.__mod.el.stage.inert,
  }));
  check(tag, 'Play at 1763 starts the story: map locked, counter and playhead move, frame stays 1763',
    (await isStory(page)) && lead.inert && lead.year === 1763 && lead.shown > 1763 && lead.shown < 1777 && lead.fill > 0, JSON.stringify(lead));
  await shot('1-lead');

  await page.waitForSelector('.story-card.is-on', { timeout: 15000 });
  await page.waitForTimeout(1200);
  const t0 = await page.evaluate(() => JSON.stringify(window.__mod.transform));
  await page.mouse.move(viewport.width * 0.7, viewport.height * 0.3);
  await page.mouse.wheel(0, -500);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const locked = await page.evaluate(() => [JSON.stringify(window.__mod.transform), window.__mod.state.year, document.querySelector('.mod-year-value').textContent]);
  check(tag, 'beat card up at 1776; wheel and arrow keys do nothing', locked[0] === t0 && locked[1] === 1763 && locked[2] === '1776', JSON.stringify(locked));
  const title = await page.textContent('.story-title');
  check(tag, 'card shows the US beat', /US Declare Independence/.test(title), title);
  await shot('2-reading');

  await page.click('.story-continue');
  await page.waitForTimeout(2600);
  const mid = await page.evaluate(() => ({ shown: +document.querySelector('.mod-year-value').textContent, r: +document.querySelector('.story-mask circle')?.getAttribute('r') }));
  check(tag, 'Continue starts the change: counter between 1776 and 1783, overlay spreading', mid.shown > 1776 && mid.shown < 1783 && mid.r > 0, JSON.stringify(mid));
  await shot('3-changing');
  await page.waitForTimeout(3400);
  check(tag, 'change ends at 1783', (await page.textContent('.mod-year-value')) === '1783');
  await shot('4-after');

  // Haiti: Continue leaves the US card; the counter runs on to 1791 and the camera moves on.
  await page.click('.story-continue');
  await page.waitForFunction(() => /Haitian Revolution/.test(document.querySelector('.story-card.is-on .story-title')?.textContent || ''), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const h0 = await page.evaluate(() => ({ shown: document.querySelector('.mod-year-value').textContent, pin: document.querySelector('.story-pin-label').textContent, us: document.querySelectorAll('.story-overlay[data-beat="us-independence"]').length }));
  check(tag, 'Haiti card at 1791, pin on the Northern Plain, US overlay kept', h0.shown === '1791' && /Northern Plain/.test(h0.pin) && h0.us === 1, JSON.stringify(h0));
  await shot('6-haiti-reading');
  await page.click('.story-continue');
  await page.waitForTimeout(2600);
  const h1 = +(await page.textContent('.mod-year-value'));
  check(tag, 'Haiti change: counter between 1791 and 1804', h1 > 1791 && h1 < 1804, h1);
  await page.waitForTimeout(3400);
  const h2 = await page.evaluate(() => ({ shown: document.querySelector('.mod-year-value').textContent, pin: document.querySelector('.story-pin-label').textContent, fill: document.querySelector('.story-overlay[data-beat="haitian-revolution"] .story-fill')?.getAttribute('fill') }));
  check(tag, 'Haiti change ends at 1804, pin moves to Gonaïves, shape drawn independent', h2.shown === '1804' && /Gonaïves/.test(h2.pin) && !!h2.fill && !h2.fill.startsWith('url('), JSON.stringify(h2));
  await shot('7-haiti-after');

  // Spanish America: several republics change in turn, each with a name tag; Spain keeps Cuba and Puerto Rico.
  await page.click('.story-continue');
  await page.waitForFunction(() => /Spanish American/.test(document.querySelector('.story-card.is-on .story-title')?.textContent || ''), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const sa0 = await page.evaluate(() => ({ shown: document.querySelector('.mod-year-value').textContent, units: document.querySelectorAll('.story-overlay[data-beat="spanish-america"]').length, tags: document.querySelectorAll('.story-tag').length }));
  check(tag, 'Spanish America card at 1810, eight republics and the kept islands prepared, no tags yet', sa0.shown === '1810' && sa0.units === 9 && sa0.tags === 0, JSON.stringify(sa0));
  await shot('9-spanish-reading');
  await page.click('.story-continue');
  await page.waitForTimeout(6000);
  const sa1 = await page.evaluate(() => ({ shown: +document.querySelector('.mod-year-value').textContent, tags: [...document.querySelectorAll('.story-tag')].map(n => n.textContent) }));
  check(tag, 'Spanish America mid-change: some republics tagged, not all', sa1.shown > 1811 && sa1.shown < 1826 && sa1.tags.length >= 1 && sa1.tags.length < 8, JSON.stringify(sa1));
  await shot('10-spanish-changing');
  // The counter shows 1826 a little before the change ends (eased); the end pin marks the end.
  await page.waitForFunction(() => /Ayacucho/.test(document.querySelector('.story-pin-label').textContent), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const sa2 = await page.evaluate(() => ({ tags: document.querySelectorAll('.story-tag:not(.is-keep)').length, keep: document.querySelector('.story-tag.is-keep')?.textContent, pin: document.querySelector('.story-pin-label').textContent, outline: getComputedStyle(document.querySelector('.story-keep')).opacity }));
  check(tag, 'Spanish America ends at 1826: eight tags, Cuba and Puerto Rico outlined, pin at Ayacucho', sa2.tags === 8 && /Cuba/.test(sa2.keep) && /Ayacucho/.test(sa2.pin) && +sa2.outline > 0.9, JSON.stringify(sa2));
  await shot('11-spanish-after');

  await page.waitForFunction(() => !document.querySelector('.mod-app').classList.contains('is-story'), null, { timeout: 25000 });
  await page.waitForTimeout(900);
  const end = await page.evaluate(() => ({
    year: window.__mod.state.year, shown: document.querySelector('.mod-year-value').textContent,
    overlays: document.querySelectorAll('.story-overlay').length, masks: document.querySelectorAll('.story-mask').length,
    inert: window.__mod.el.stage.inert, k: window.__mod.transform.k,
  }));
  check(tag, 'story ends at 1826: unlocked, world view, overlays removed',
    end.year === 1826 && end.shown === '1826' && !end.overlays && !end.masks && !end.inert && Math.abs(end.k - 1) < 0.01, JSON.stringify(end));
  await shot('12-end');

  await page.evaluate(() => window.__mod.setYear(1763));
  await page.waitForTimeout(1500);
  await page.click('.mod-play');
  await page.waitForTimeout(700);
  await page.keyboard.press('Escape');
  // (the opening's own Skip is checked below on a fresh load)
  await page.waitForFunction(() => !document.querySelector('.mod-app').classList.contains('is-story'), null, { timeout: 20000 });
  const skip = await page.evaluate(() => ({ year: window.__mod.state.year, overlays: document.querySelectorAll('.story-overlay').length, inert: window.__mod.el.stage.inert }));
  check(tag, 'Escape skips to 1826 and unlocks', skip.year === 1826 && !skip.overlays && !skip.inert, JSON.stringify(skip));

  await page.evaluate(() => window.__mod.setYear(1923));
  await page.waitForTimeout(1200);
  await page.click('.mod-play');
  await page.waitForTimeout(500);
  check(tag, 'Play on a keyframe without a segment (1923 → 1945) is plain playback', !(await isStory(page)) && await page.evaluate(() => window.__mod.state.playing));
  await page.waitForFunction(() => window.__mod.state.year === 1945 && !window.__mod.state.playing, null, { timeout: 30000 }).catch(() => {});
  const held = await page.evaluate(() => ({ year: window.__mod.state.year, playing: window.__mod.state.playing, story: document.querySelector('.mod-app').classList.contains('is-story') }));
  check(tag, 'plain playback stops at the next keyframe (1945) and hands the map back', held.year === 1945 && !held.playing && !held.story, JSON.stringify(held));

  // Later segments: Play on the keyframe before each; every card shows, Continue moves on, the
  // real keyframe comes in, and playback goes on by itself (no stop year after 1826).
  const segments = [
    [1826, 1914, ['The Scramble for Africa', 'Berlin Conference']],
    [1914, 1923, ['Mandate of Palestine']],
    [1945, 1950, ['Martinique']],
    [1950, 1960, ['Congo Independence']],
    [1960, 1975, ['Algerian War', 'Guinea-Bissau']],
    [1975, 1991, ['Ukrainian Independence']],
  ];
  for (const [from, to, titles] of segments) {
    await page.evaluate(y => { window.__mod.stop(); window.__mod.setYear(y); }, from);
    await page.waitForFunction(() => window.__mod.frameReady(), null, { timeout: 15000 });
    await page.waitForTimeout(600);
    await page.click('.mod-play');
    if (from === 1826) {
      await page.waitForSelector('.story-era.is-on', { timeout: 8000 });
      await page.waitForTimeout(2200);
      const era = await page.evaluate(() => document.querySelector('.story-era-year').textContent);
      check(tag, 'transition 1826 → 1914 opens with its era card', era === '1826 – 1914', era);
      await shot('seg-1826-0-era');
    }
    const seen = [];
    for (const title of titles) {
      await page.waitForFunction(t => (document.querySelector('.story-card.is-on .story-title')?.textContent || '').includes(t), title, { timeout: 20000 });
      await page.waitForTimeout(1300);
      seen.push(await page.evaluate(() => ({ title: document.querySelector('.story-card .story-title').textContent, k: +window.__mod.transform.k.toFixed(2), pin: document.querySelector('.story-pin-label').textContent })));
      await shot(`seg-${from}-${seen.length}`);
      await page.click('.story-card .story-continue');
      if (from === 1826) { await page.waitForTimeout(8000); await shot(`seg-1826-${seen.length}-mid`); }
      // The change, then the short hold (Continue skips the hold once the button is back).
      await page.waitForFunction(() => !document.querySelector('.story-card .story-continue').hidden || !document.querySelector('.story-card.is-on'), null, { timeout: 40000 });
      await page.waitForTimeout(1200);
      if (title === titles[titles.length - 1]) await shot(`seg-${from}-${seen.length}-after`);
      if (await page.evaluate(() => !!document.querySelector('.story-card.is-on'))) await page.click('.story-card .story-continue');
    }
    await page.waitForFunction(() => !document.querySelector('.mod-app').classList.contains('is-story'), null, { timeout: 25000 });
    await page.waitForTimeout(900);
    const end = await page.evaluate(() => ({ year: window.__mod.state.year, playing: window.__mod.state.playing, overlays: document.querySelectorAll('.story-overlay').length }));
    check(tag, `segment ${from} → ${to}: ${titles.join(', ')} shown zoomed in, ends at ${to} and hands the map back`,
      seen.length === titles.length && seen.every(x => x.k > 1.2 && x.pin) && end.year === to && !end.playing && !end.overlays, JSON.stringify({ seen, end }));
  }
  await page.evaluate(() => window.__mod.stop());
  // A fresh plain load: Escape skips the opening and leaves the map at 1763, unlocked.
  await page.goto(`${base}/proto.html?theme=plate`);
  await page.waitForSelector('.story-era.is-on', { timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const sk = await page.evaluate(() => ({ year: window.__mod.state.year, story: document.querySelector('.mod-app').classList.contains('is-story'), era: document.querySelector('.story-era').classList.contains('is-on') }));
  check(tag, 'Escape skips the opening: 1763, unlocked', sk.year === 1763 && !sk.story && !sk.era, JSON.stringify(sk));
  await page.goto(`${base}/proto.html?theme=plate&year=1763`);
  await page.waitForTimeout(1500);
  check(tag, 'a link with a year skips the opening', !(await page.evaluate(() => document.querySelector('.story-era').classList.contains('is-on') || document.querySelector('.mod-app').classList.contains('is-story'))));
  check(tag, 'no page errors', !errors.length, errors.join(' | '));
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} check(s) failed` : 'all story checks passed');
process.exit(failed ? 1 : 0);
