// Act I story mode, 1763 → 1945: interruptions and odd input never lock the map or leave
// anything behind. usage: node tests/story-robust.mjs [--base URL] [--only NAME]
// Each case ends on a keyframe and checks the same end state: unlocked, year / counter /
// playhead / legend agree, camera on the world, no overlay, mask, tag, card, era card or veil
// left, not playing, no page errors.
//   esc-*        Escape at each phase of the three story segments (lead, flight, reading,
//                change, after, tail, era card, Africa fill, the Palestine switch)
//   play-spam    Play pressed many times (script clicks and pointer) runs one story
//   region-play  Play in a region view: back to the world, then the story
//   resize       window resized during a flight, a change and the opening tour: camera, overlays,
//                pin and tags follow the new map
//   continue-spam  Continue pressed every 120 ms to the end of 1763 → 1826
//   plain-1923   1923 → 1945 is plain playback and stops at 1945
//   reduced      prefers-reduced-motion: opening, three segments and 1923 → 1945 to the end
import { chromium } from 'playwright';

const args = process.argv.slice(2);
let base = 'http://127.0.0.1:5173', only = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--base') base = args[++i];
  else if (args[i] === '--only') only = args[++i];
}
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};

const browser = await chromium.launch({ channel: 'chrome' });

async function open(query = 'intro=0', { reduced = false, viewport = { width: 1440, height: 900 } } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(`${base}/proto.html?theme=plate${query ? `&${query}` : ''}`);
  await page.waitForFunction(() => window.__mod?.history?.frame && window.__mod.history.isSettled(), null, { timeout: 30000 });
  return page;
}

// Waits until the story is over and the frame settled, then checks the end state.
async function settledAt(page, name, year) {
  await page.waitForFunction(() => !document.querySelector('.mod-app').classList.contains('is-story')
    && window.__mod.history.isSettled() && !window.__mod.state.flying, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(700);   // overlay fade (500 ms) and legend
  const s = await page.evaluate(() => {
    const app = window.__mod, root = app.root;
    const f = app.frames();
    const i = f.findIndex(k => k.year === app.state.year);
    const on = sel => [...document.querySelectorAll(sel)].filter(n => n.classList.contains('is-on')).map(n => n.className.split(' ')[0]);
    const legend = app.el.legend;
    return {
      story: root.classList.contains('is-story'), beat: root.classList.contains('is-story-beat'), intro: root.classList.contains('is-intro'),
      inert: [app.el.stage, app.el.timeline, app.el.legend].some(n => n.inert),
      year: app.state.year, shown: app.el.year.textContent.trim(), thumb: parseFloat(app.el.thumb.style.left), want: 100 * i / (f.length - 1),
      playing: app.state.playing, k: app.transform?.k ?? 1, view: app.state.view,
      overlays: document.querySelectorAll('.story-overlay, .story-tour, .story-rims > path').length,
      masks: document.querySelectorAll('mask.story-mask').length, tags: document.querySelectorAll('.story-tag').length,
      up: on('.story-card, .story-era, .story-veil, .story-overview, .story-caption, .story-pin'),
      history: root.dataset.history, settled: app.history.isSettled(), frameYear: app.history.frame?.snapshotDate?.slice(0, 4),
      legendLoading: !!legend.querySelector('.history-legend-loading'), legendRows: legend.querySelectorAll('.lg-row').length,
      playText: app.el.play.querySelector('.mod-play-text').textContent,
    };
  });
  const frameOk = s.frameYear === String(year);
  const ok = !s.story && !s.beat && !s.intro && !s.inert && s.year === year && s.shown === String(year)
    && Math.abs(s.thumb - s.want) < 0.6 && !s.playing && Math.abs(s.k - 1) < 1e-3 && s.view === 'world'
    && !s.overlays && !s.masks && !s.tags && !s.up.length && s.history === 'ready' && s.settled && frameOk
    && !s.legendLoading && s.legendRows > 3 && s.playText === 'Play' && !page.errors.length;
  check(`${name}: ends at ${year}, consistent`, ok, { ...s, errors: page.errors.slice(0, 3) });
  return s;
}

const esc = page => page.keyboard.press('Escape');
const play = page => page.evaluate(() => window.__mod.el.play.click());
const cont = page => page.evaluate(() => [...document.querySelectorAll('.story-continue')].find(b => b.offsetParent && !b.hidden && b.closest('.is-on'))?.click());
const waitCard = (page, re) => page.waitForFunction(r => new RegExp(r).test(document.querySelector('.story-card.is-on .story-title')?.textContent || '') && !window.__mod.state.flying, re, { timeout: 30000 });
const waitPhase = (page, re) => page.waitForFunction(r => new RegExp(r).test(document.querySelector('.story-card .story-phase').textContent), re, { timeout: 30000 });
const run = async (name, fn) => {
  if (only && !name.startsWith(only)) return;
  const t0 = Date.now();
  try { await fn(); } catch (error) { check(`${name}: ran`, false, String(error).split('\n')[0]); }
  if (process.env.VERBOSE) console.log(`  (${name} ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
};

// ── Escape at every phase ──────────────────────────────────────────────────
const phases1763 = [
  ['lead', async p => { await play(p); await p.waitForTimeout(600); }],
  ['flight', async p => { await play(p); await p.waitForFunction(() => window.__mod.state.flying, null, { timeout: 15000 }); await p.waitForTimeout(500); }],
  ['reading', async p => { await play(p); await waitCard(p, 'US Declare'); await p.waitForTimeout(400); }],
  ['change', async p => { await play(p); await waitCard(p, 'US Declare'); await cont(p); await p.waitForTimeout(1800); }],
  ['after', async p => { await play(p); await waitCard(p, 'US Declare'); await cont(p); await waitPhase(p, '^$'); await p.waitForTimeout(300); }],
  ['spanish-change', async p => { await play(p); for (const re of ['US Declare', 'Haitian']) { await waitCard(p, re); await cont(p); await waitPhase(p, '^$'); await cont(p); } await waitCard(p, 'Spanish'); await cont(p); await p.waitForTimeout(4000); }],
  ['tail', async p => { await play(p); for (const re of ['US Declare', 'Haitian', 'Spanish']) { await waitCard(p, re); await cont(p); await waitPhase(p, '^$'); await cont(p); } await p.waitForTimeout(1600); }],
];
for (const [phase, go] of phases1763) {
  await run(`esc-1763-${phase}`, async () => {
    const page = await open();
    await go(page);
    await esc(page);
    await settledAt(page, `Escape during 1763 → 1826 ${phase}`, 1826);
    await page.context().close();
  });
}
const phases1826 = [
  ['era-card', async p => { await play(p); await p.waitForSelector('.story-era.is-on', { timeout: 8000 }); await p.waitForTimeout(1200); }],
  ['africa-fill', async p => { await play(p); await waitCard(p, 'Scramble'); await cont(p); await p.waitForTimeout(5000); }],
  ['berlin-fill', async p => { await play(p); await waitCard(p, 'Scramble'); await cont(p); await waitPhase(p, '^$'); await cont(p); await waitCard(p, 'Berlin'); await cont(p); await p.waitForTimeout(6000); }],
];
for (const [phase, go] of phases1826) {
  await run(`esc-1826-${phase}`, async () => {
    const page = await open('intro=0&year=1826');
    await go(page);
    await esc(page);
    const s = await settledAt(page, `Escape during 1826 → 1914 ${phase}`, 1914);
    // The layer comes back for the next story without the era card or veil of the skipped one.
    if (phase === 'era-card') {
      await page.waitForTimeout(3400);
      await play(page);
      await page.waitForFunction(() => document.querySelector('.mod-app').classList.contains('is-story'), null, { timeout: 8000 });
      await page.waitForTimeout(300);
      const up = await page.evaluate(() => ['.story-era', '.story-veil'].filter(s => document.querySelector(s).classList.contains('is-on')));
      check('after an era-card skip, the next story starts without the old era card / veil', !up.length, up);
      await esc(page);
      await settledAt(page, 'Escape at the start of 1914 → 1923', 1923);
    }
    await page.context().close();
  });
}
await run('esc-1914-switch', async () => {
  const page = await open('intro=0&year=1914');
  await play(page);
  await waitCard(page, 'Palestine');
  await cont(page);
  await page.waitForTimeout(500);
  await esc(page);
  await settledAt(page, 'Escape during the Palestine switch', 1923);
  await page.context().close();
});

// ── Play pressed many times ───────────────────────────────────────────────
await run('play-spam', async () => {
  const page = await open();
  // (Pointer on purpose: keyboard starts are the space-* cases.)
  await page.evaluate(() => { for (let i = 0; i < 6; i++) window.__mod.el.play.click(); });
  for (let i = 0; i < 3; i++) { await page.mouse.click(...await page.evaluate(() => { const r = window.__mod.el.play.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })); await page.waitForTimeout(150); }
  await waitCard(page, 'US Declare');
  await page.evaluate(() => window.__mod.el.play.click());
  const s = await page.evaluate(() => ({ cards: document.querySelectorAll('.story-card.is-on').length, overlays: document.querySelectorAll('.story-overlay').length, year: window.__mod.state.year, token: window.__mod.story.token }));
  check('Play ×10 (script and pointer) runs one story', s.cards === 1 && s.overlays <= 1 && s.year === 1763 && s.token === 1, s);
  await cont(page);
  await page.waitForTimeout(800);
  check('one US overlay while it changes', await page.evaluate(() => document.querySelectorAll('.story-overlay[data-beat="us-independence"]').length) === 1);
  await esc(page);
  await settledAt(page, 'Play spam then Escape', 1826);
  await page.context().close();
});

// ── Space / Enter while the story runs (focus rests on the story layer, not on Skip) ──
const focusOn = page => page.evaluate(() => {
  const a = document.activeElement, st = window.__mod.story;
  return { on: a === st.layer ? 'layer' : a === document.body ? 'body' : a === window.__mod.el.play ? 'play' : a?.className,
    story: window.__mod.root.classList.contains('is-story'), intro: window.__mod.root.classList.contains('is-intro'),
    token: st.token, year: window.__mod.state.year };
});
for (const reduced of [false, true]) {
  const tag = reduced ? ' (reduced motion)' : '';
  await run(`space-story${reduced ? '-reduced' : ''}`, async () => {
    const page = await open('intro=0', { reduced });
    await page.focus('.mod-play');
    await page.keyboard.press('Space');                       // Play from the keyboard
    for (let i = 0; i < 4; i++) await page.keyboard.press('Space');
    await page.keyboard.down('Enter'); await page.keyboard.down('Enter'); await page.keyboard.up('Enter');   // held: repeat
    await page.waitForTimeout(300);
    let f = await focusOn(page);
    check(`Space / Enter right after a keyboard start do not skip${tag}`, f.story && f.token === 1 && f.on === 'layer', f);
    await waitCard(page, 'US Declare');
    await page.keyboard.press('Space');
    f = await focusOn(page);
    check(`Space during the first card does not skip${tag}`, f.story && f.token === 1, f);
    await esc(page);
    await settledAt(page, `Keyboard story then Escape${tag}`, 1826);
    f = await focusOn(page);
    check(`after a keyboard story, focus is back on Play${tag}`, f.on === 'play', f);
    await page.context().close();
  });
}
await run('space-intro', async () => {
  const page = await open('');
  await page.waitForSelector('.story-era.is-on', { timeout: 8000 });
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  const f = await focusOn(page);
  check('Space on the self-starting opening does not skip it', f.intro && f.story && f.on === 'layer', f);
  await page.context().close();
});
await run('focus-no-input', async () => {
  const page = await open('');
  await page.waitForSelector('.story-era.is-on', { timeout: 8000 });
  await page.evaluate(() => window.__mod.story.skip());          // ends with no user input at all
  await settledAt(page, 'Opening skipped by script', 1763);
  const f = await focusOn(page);
  check('no input: focus is not moved to Play (no ring on it)', f.on === 'body', f);
  await page.context().close();
});

// ── Play in a region view ─────────────────────────────────────────────────
await run('region-play', async () => {
  const page = await open();
  await page.evaluate(() => window.__mod.flyToRegion(window.__mod.regions[0].id));
  await page.waitForFunction(() => window.__mod.state.view === 'region' && !window.__mod.state.flying, null, { timeout: 10000 });
  await page.waitForTimeout(400);
  await play(page);
  await waitCard(page, 'US Declare');
  const s = await page.evaluate(() => ({ view: window.__mod.state.view, story: window.__mod.root.classList.contains('is-story') }));
  check('Play in a region view: back to the world, story runs', s.view === 'world' && s.story, s);
  await esc(page);
  await settledAt(page, 'Region Play then Escape', 1826);
  await page.context().close();
});

// ── Resize mid-animation ──────────────────────────────────────────────────
const aligned = page => page.evaluate(() => {
  const app = window.__mod, story = app.story;
  const out = { camera: !story.cameraBox || story.sameTransform(app.transform, story.boxTransform(story.cameraBox)) };
  // A beat overlay's mask disc sits on the beat origin of the current projection.
  const disc = document.querySelector('mask.story-mask circle');
  const beat = story.segment?.beats.find(b => b.id === document.querySelector('.story-overlay')?.dataset.beat);
  if (disc && beat?.origin) {
    const p = app.projection(beat.origin);
    out.disc = Math.hypot(+disc.getAttribute('cx') - p[0], +disc.getAttribute('cy') - p[1]) < 1;
  }
  // The pin is on its map point.
  if (story.pinAt) {
    const p = app.projection(story.pinAt), t = app.transform;
    const stage = app.el.stage.getBoundingClientRect(), root = app.root.getBoundingClientRect();
    out.pin = Math.abs(parseFloat(story.el.pin.style.left) - (stage.left - root.left + t.applyX(p[0]))) < 1
      && Math.abs(parseFloat(story.el.pin.style.top) - (stage.top - root.top + t.applyY(p[1]))) < 1;
  }
  // Every tag on its map point.
  const tags = [...document.querySelectorAll('.story-tag')];
  out.tags = tags.every(n => {
    const p = app.projection(n.__lonlat), t = app.transform;
    const stage = app.el.stage.getBoundingClientRect(), root = app.root.getBoundingClientRect();
    return Math.abs(parseFloat(n.style.left) - (stage.left - root.left + t.applyX(p[0]))) < 1;
  });
  out.tagCount = tags.length;
  return out;
});
await run('resize', async () => {
  const page = await open();
  await play(page);
  await page.waitForFunction(() => window.__mod.state.flying, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  await page.setViewportSize({ width: 1200, height: 780 });
  await waitCard(page, 'US Declare');
  await page.waitForTimeout(300);
  let a = await aligned(page);
  check('resize during the flight: camera lands on the beat box, pin on its point', a.camera && a.pin !== false, a);
  await cont(page);
  await page.waitForTimeout(1500);
  await page.setViewportSize({ width: 1500, height: 940 });
  await page.waitForTimeout(400);
  a = await aligned(page);
  check('resize during the change: camera, spreading disc and pin follow', a.camera && a.disc !== false && a.pin !== false, a);
  await waitPhase(page, '^$');
  await cont(page);
  await waitCard(page, 'Haitian'); await cont(page); await waitPhase(page, '^$'); await cont(page);
  await waitCard(page, 'Spanish'); await cont(page);
  await page.waitForTimeout(6000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  a = await aligned(page);
  check('resize during Spanish America: tags follow', a.camera && a.tags && a.tagCount > 0, a);
  await waitPhase(page, '^$');
  await cont(page);
  await settledAt(page, 'Story with three resizes', 1826);
  await page.context().close();
});
await run('resize-tour', async () => {
  const page = await open('');
  await page.waitForSelector('.story-overview.is-on', { timeout: 15000 });
  await cont(page);
  await page.waitForSelector('.story-tour', { timeout: 10000 });
  await page.waitForTimeout(1800);
  await page.setViewportSize({ width: 1180, height: 760 });
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => {
    const app = window.__mod;
    const veil = document.querySelector('.story-tour-veil').getAttribute('d');
    return { veil: veil === app.path({ type: 'Sphere' }), tags: [...document.querySelectorAll('.story-tag')].every(n => { const p = app.projection(n.__lonlat); const st = app.el.stage.getBoundingClientRect(), r = app.root.getBoundingClientRect(); return Math.abs(parseFloat(n.style.left) - (st.left - r.left + p[0])) < 1; }) };
  });
  check('resize during the empire tour: veil and tags redrawn for the new map', t.veil && t.tags, t);
  await esc(page);
  await settledAt(page, 'Tour resize then Escape', 1763);
  await page.context().close();
});

// ── Continue pressed fast ─────────────────────────────────────────────────
await run('continue-spam', async () => {
  const page = await open();
  await play(page);
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    if (!(await page.evaluate(() => document.querySelector('.mod-app').classList.contains('is-story')))) break;
    await cont(page);
    await page.waitForTimeout(120);
  }
  await settledAt(page, 'Continue every 120 ms through 1763 → 1826', 1826);
  await page.context().close();
});

// ── 1923 → 1945 is plain playback ─────────────────────────────────────────
await run('plain-1923', async () => {
  const page = await open('intro=0&year=1923');
  await play(page);
  await page.evaluate(() => window.__mod.el.play.click());   // a second press pauses
  await page.waitForTimeout(300);
  check('a second Play press pauses plain playback', !(await page.evaluate(() => window.__mod.state.playing)));
  await play(page);
  check('no story between 1923 and 1945', !(await page.evaluate(() => document.querySelector('.mod-app').classList.contains('is-story'))));
  await page.waitForFunction(() => window.__mod.state.year === 1945 && !window.__mod.state.playing, null, { timeout: 30000 });
  await settledAt(page, 'Plain playback 1923 → 1945', 1945);
  await page.context().close();
});

// ── Reduced motion, opening to 1945 ───────────────────────────────────────
await run('reduced', async () => {
  const page = await open('', { reduced: true });
  const drive = async (end, ms = 120000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const s = await page.evaluate(() => ({ story: document.querySelector('.mod-app').classList.contains('is-story'), year: window.__mod.state.year }));
      if (!s.story && s.year === end) break;
      await cont(page);
      await page.waitForTimeout(250);
    }
  };
  await page.waitForSelector('.story-era.is-on', { timeout: 8000 });
  await drive(1763);
  await settledAt(page, 'Reduced motion: opening', 1763);
  for (const end of [1826, 1914, 1923]) {
    await play(page);
    await page.waitForFunction(() => document.querySelector('.mod-app').classList.contains('is-story'), null, { timeout: 8000 });
    await drive(end);
    await settledAt(page, `Reduced motion: story to ${end}`, end);
  }
  await play(page);
  await page.waitForFunction(() => window.__mod.state.year === 1945 && !window.__mod.state.playing, null, { timeout: 40000 });
  await settledAt(page, 'Reduced motion: plain playback to 1945', 1945);
  await page.context().close();
});

await browser.close();
console.log(failed ? `${failed} story robustness check(s) failed` : 'all story robustness checks passed');
process.exit(failed ? 1 : 0);
