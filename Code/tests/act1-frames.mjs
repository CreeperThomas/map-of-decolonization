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
    // The source credit moved to the corner note (2026-12-10): "Map: CShapes 2.1 (GW) · CC BY-NC-SA 4.0".
    credit: document.querySelector('.mod-scene-note')?.textContent || '',
    sourceLabel: frame?.source?.label || '',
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
  // story=0: these checks drive plain frame switches (story mode has tests/story.mjs).
  await page.goto(`${base}${url}${url.includes('?') ? '&' : '?'}story=0`);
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

      // An uncovered part of the land mask remains useful for navigation.
      const gap = await page.evaluate(() => {
        const app = window.__mod;
        const rect = app.el.svgNode.getBoundingClientRect();
        const points = [[16, 16], [22, 2], [18, -16], [11, 16], [12, 7]];
        for (const coord of points) {
          const [x, y] = app.transform.apply(app.projection(coord));
          const hit = document.elementFromPoint(rect.x + x, rect.y + y);
          if (hit?.matches('.layer-land .country')) return { x: rect.x + x, y: rect.y + y, region: hit.__data__.historyRegion };
        }
        return null;
      });
      check(tag, '1763 base land has a directly selectable gap', gap, JSON.stringify(gap));
      if (gap) {
        await tap(gap.x, gap.y);
        const state = await page.evaluate(() => ({ region: window.__mod.state.regionId, card: !window.__mod.history.details.hidden }));
        check(tag, 'clicking base land navigates without displaying a territory record', state.region === gap.region && !state.card, JSON.stringify(state));
      }
      const regionNav = page.getByLabel('Focus map on region');
      await regionNav.selectOption('africa');
      await page.waitForFunction(() => window.__mod.state.regionId === 'africa' && !window.__mod.state.flying);
      const allAfrica = await page.evaluate(() => {
        const app = window.__mod, within = ([x, y]) => x >= 0 && x <= app.width && y >= 0 && y <= app.height;
        return [[-17, 15], [31, -34], [35, 31]].every(coord => within(app.transform.apply(app.projection(coord))))
          && !window.d3.geoContains(app.theme.merged.get('africa'), [-8, 39.5]);
      });
      check(tag, 'All Africa frames the continent', allAfrica);
      await page.screenshot({ path: path.join(output, `act1-${tag}-all-africa.png`) });
      await regionNav.selectOption('central-africa');
      await page.waitForFunction(() => window.__mod.state.regionId === 'central-africa' && !window.__mod.state.flying);
      check(tag, 'region selector can drill into Central Africa', await regionNav.inputValue() === 'central-africa');
      await regionNav.selectOption('');
      await page.waitForFunction(() => window.__mod.state.view === 'world' && !window.__mod.state.flying);

      // 1. Every keyframe loads (ready or pending) with its snapshot date in the credit.
      const usFlags = [];
      const reviewedFlagIds = ['gw-255', 'gw-325', 'gw-365', 'gw-640'];
      const expectedReviewedFlags = {
        1763: [], 1826: ['gw-365'], 1914: ['gw-255', 'gw-325', 'gw-365', 'gw-640'],
        1923: ['gw-325', 'gw-365'], 1945: ['gw-365'], 1950: ['gw-325', 'gw-365'],
        1960: ['gw-365'], 1975: ['gw-365'], 1991: [], 2025: [],
      };
      const expectedFlagFiles = {
        1763: ['gw-220', 'fr-bourbon-1763.svg'],
        1826: ['gw-365', 'ru-merchant.svg'],
        1914: ['gw-640', 'ottoman-late-five-point.svg'],
        1923: ['gw-365', 'ussr-1923-november-decree-schematic.svg'],
        1945: ['gw-365', 'ussr-1936.svg'],
      };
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
        const visibleFlags = await page.locator('.history-frame:not(.is-outgoing) .history-flag[data-power]')
          .evaluateAll(nodes => nodes.map(node => node.dataset.power));
        const reviewedFlags = reviewedFlagIds.filter(id => visibleFlags.includes(id));
        check(tag, `${year} flags match the four-power colonial review`,
          JSON.stringify(reviewedFlags) === JSON.stringify(expectedReviewedFlags[year]), JSON.stringify(reviewedFlags));
        const paint = await page.evaluate(() => {
          const app = window.__mod, history = app.history;
          const frame = document.querySelector('.history-frame:not(.is-outgoing)');
          const stamps = [...frame.querySelectorAll('.history-flag')];
          const territoryPaths = [...frame.querySelectorAll('.history-territory')];
          const colonial = territoryPaths.filter(node => {
            const p = node.__data__.properties;
            return ['colony', 'protectorate', 'mandate', 'dependency'].includes(p.status) && p.administeringPower;
          });
          return {
            paintedHomes: territoryPaths.filter(n => history.paintsHomeland(history.homeOf(n.__data__.properties)))
              .map(n => history.homeOf(n.__data__.properties)),
            mismatchedColonies: colonial.filter(n => n.getAttribute('fill') !== history.display(n.__data__.properties.administeringPower).color)
              .map(n => n.dataset.id),
            missingFlags: [...history.colonialAdministrators].filter(id => history.registry.get(id)?.core
              && history.homeFeatures(id).length && !stamps.some(flag => flag.dataset.power === id)),
            stampedNonHomes: stamps.flatMap(flag => {
              const paths = history.homeFeatures(flag.dataset.power).filter(f => history.isColouredHome(f.properties))
                .flatMap(f => f.geometry.type === 'MultiPolygon'
                  ? f.geometry.coordinates.map(coordinates => app.path({ type: 'Polygon', coordinates }))
                  : [history.pathFor(f).d]).filter(Boolean);
              return [...flag.querySelectorAll(':scope > path')].filter(n => !paths.includes(n.getAttribute('d')))
                .map(() => flag.dataset.power);
            }),
            russianAmerica: colonial.find(n => n.dataset.id === 'clio-russian-america-outposts')
              ?.__data__.properties.administeringPower || null,
          };
        });
        check(tag, `${year} mapped colonies use the administrator tone without a watermark and mapped administrators have period art`,
          !paint.mismatchedColonies.length && !paint.stampedNonHomes.length && !paint.missingFlags.length, JSON.stringify(paint));
        if (year < 1914) {
          const expected = ['gw-200', 'gw-210', 'gw-220', 'gw-230', 'gw-235', 'gw-390',
            ...(year === 1826 ? ['gw-365', 'gw-698'] : [])].sort().join();
          check(tag, `${year} only known overseas administrators get homeland paint and a watermark`,
            [...new Set(paint.paintedHomes)].sort().join() === expected
              && visibleFlags.toSorted().join() === expected
              && paint.russianAmerica === (year === 1826 ? 'gw-365' : null),
            JSON.stringify({ ...paint, visibleFlags }));
        }
        if (year === 1945) {
          const centered = await page.evaluate(() => {
            const app = window.__mod;
            const canada = app.history.frame.features.find(f => f.properties.name === 'Canada');
            if (!canada) return false;
            const center = app.history.landCenter(canada);
            return !!center && canada.labelPoint === center && window.d3.geoContains(canada, app.projection.invert(center));
          });
          check(tag, '1945 Canada uses the centre of its own land for the label', centered);
        }
        if (expectedFlagFiles[year]) {
          const [power, expectedFile] = expectedFlagFiles[year];
          const artwork = page.locator(`.history-frame:not(.is-outgoing) pattern[data-power="${power}"] image`);
          const urls = await artwork.evaluateAll(images => images.map(image => image.getAttribute('href')));
          const response = urls.length === 1 && await page.request.get(urls[0]);
          check(tag, `${year} loads ${expectedFile}`, response && response.ok()
            && urls[0].split('/').at(-1) === expectedFile && /image\/svg/.test(response.headers()['content-type']), urls.join());
        }
        if ([1914, 1945].includes(year)) {
          const art = await page.evaluate(() => {
            const frame = document.querySelector('.history-frame:not(.is-outgoing)');
            const pattern = frame.querySelector('pattern[data-power="gw-2"]');
            const flag = frame.querySelector('.history-flag[data-power="gw-2"]');
            return {
              src: pattern?.querySelector('image')?.getAttribute('href')?.split('/').at(-1),
              fillsBounds: pattern?.getAttribute('patternUnits') === 'objectBoundingBox'
                && pattern?.getAttribute('width') === '1' && pattern?.getAttribute('height') === '1'
                && pattern?.getAttribute('preserveAspectRatio') === 'none',
              painted: !!pattern && flag?.getAttribute('fill') === `url(#${pattern.id})`
                && [...flag.querySelectorAll('path')].some(p => p.getBBox().width > 0 && p.getBBox().height > 0),
            };
          });
          usFlags.push({ year, ...art });
        }
        if (s.history === 'ready') {
          // A frame may carry a snapshotLabel (Present: "… release 2022 · no as-of date") instead of a bare date.
          const when = s.snapshotLabel || s.snapshot;
          check(tag, `${year} ready: snapshot date on the year plate, source in the corner credit`, s.credit.startsWith(`Map: ${s.sourceLabel}`) && s.date.includes(when), `${s.credit.slice(0, 60)} | ${s.date}`);
          check(tag, `${year} picker lists every territory`, s.picker === s.features + 1, `${s.picker - 1}/${s.features}`);
          check(tag, `${year} one clean frame`, clean(s, year), JSON.stringify({ ...s, legend: undefined, credit: undefined }));
          check(tag, `${year} legend is source legend, not demo`, !/Demo data|Power A/.test(s.legend) && /Who administers the territory/.test(s.legend), s.legend.slice(0, 80));
          // Legend explains itself in one line (2026-12-10): one swatch per power, one row per shown state.
          const key = await page.evaluate(() => {
            const head = document.querySelector('.history-key-note');
            const rows = [...document.querySelectorAll('.history-row-power')];
            const frame = window.__mod.history.frame;
            const statuses = new Set(frame.features.filter(f => !window.__mod.history.homeOf(f.properties)).map(f => f.properties.status));
            return {
              head: head?.innerText || '', rows: rows.length,
              singles: rows.filter(r => r.querySelectorAll('svg rect').length === 1).length,
              occupiedRow: !!document.querySelector('.history-row-occupied'), occupied: statuses.has('occupied'),
              occupiedPaths: document.querySelectorAll('.history-frame:not(.is-outgoing) .history-occupied').length,
              occupiedUnits: frame.features.filter(f => f.properties.status === 'occupied').length,
              footnote: /Deeper band/.test(document.querySelector('.history-credit')?.textContent || ''),
            };
          });
          check(tag, `${year} legend: one swatch per core power, keyed by one line`, /homeland dark.*territories pale/.test(key.head) && key.rows > 0 && key.singles === key.rows && !key.footnote, JSON.stringify(key));
          check(tag, `${year} occupied units hatched, with an "Occupied (hatched)" row`, key.occupiedRow === key.occupied && key.occupiedPaths === key.occupiedUnits, JSON.stringify(key));
        } else {
          check(tag, `${year} pending state is explicit`, s.history === 'pending' && /Source pending/.test(s.legend + s.badge), s.history);
        }
        if (tag === 'desktop') table.push({ year, history: s.history, snapshot: s.snapshot, features: s.features, source: s.credit.split(' · ')[1] || '' });
        await page.screenshot({ path: path.join(output, `act1-${tag}-${year === 2025 ? 'present' : year}.png`) });
      }
      check(tag, 'US period SVGs fill the homeland silhouettes in 1914 and 1945',
        usFlags.map(f => f.src).join() === 'us-48.svg,us-48.svg' && usFlags.every(f => f.fillsBounds && f.painted),
        JSON.stringify(usFlags));

      // Legend preview separates the mapped extent and recorded relationship types.
      const go = async year => {
        await page.evaluate(y => window.__mod.setYear(y), year);
        await settled(page);
      };
      const preview = page.getByRole('region', { name: 'Power territories' });
      const opening = page.locator('.mod-legend-toggle');
      if (phone && await opening.getAttribute('aria-expanded') !== 'true') await opening.tap();
      const powerKey = id => page.locator(`.history-power-key[data-power="${id}"]`);
      // Hover has a short intent delay while another list is open: wait until this one shows.
      const inspectPower = async id => {
        await (phone ? powerKey(id).tap() : powerKey(id).hover());
        await page.waitForFunction(id => window.__mod.history.shownPowerKey?.dataset.power === id, id, { timeout: 3000 });
      };
      const outlines = () => page.locator('.history-power-overlay g[data-id]').evaluateAll(nodes => nodes.map(n => n.dataset.id));
      await go(1763);
      // Only powers that hold territories in the snapshot are keyed (author, 2026-12-10).
      const keyed1763 = await page.evaluate(() => {
        const h = window.__mod.history;
        return [...document.querySelectorAll('.history-row-power')].map(r => ({ id: r.dataset.power, held: h.keysPower(r.dataset.power) }));
      });
      check(tag, '1763 key lists only powers with territories (no Sardinia, Ottoman, Japan)',
        keyed1763.length > 0 && keyed1763.every(k => k.held) && !keyed1763.some(k => ['gw-325', 'gw-640', 'gw-740'].includes(k.id)), JSON.stringify(keyed1763));
      await inspectPower('gw-200');
      check(tag, '1763 UK key lists its territories, no "No separately administered" line',
        await preview.getByRole('heading', { level: 2 }).innerText() === 'United Kingdom'
          && (await outlines()).length > 1 && !/No separately administered/.test(await preview.innerText()));
      const groups = () => preview.locator('dt').allInnerTexts();
      const pressed = id => powerKey(id).getAttribute('aria-pressed');
      // A pinned list follows the year: same power, the new snapshot's list and outlines.
      if (!phone) await powerKey('gw-200').click();          // phone: the tap above already pinned it
      if (!phone) await page.mouse.move(viewport.width / 2, 24);
      await go(1914);
      check(tag, 'pinned UK list follows 1763 → 1914 with that frame\'s outlines',
        await pressed('gw-200') === 'true' && await preview.isVisible()
          && await preview.getByRole('heading', { level: 2 }).innerText() === 'United Kingdom'
          && (await outlines()).length > 0 && !(await outlines()).some(id => id.startsWith('clio-')),
        JSON.stringify(await outlines()));
      check(tag, '1914 Ottoman Empire keyed for its administration entries', await powerKey('gw-640').count() === 1);
      const ottomanLabel = await page.evaluate(() => {
        const label = [...document.querySelectorAll('.history-label:not(.is-outgoing)')].find(n => n.__data__.properties.id === 'gw-640');
        const text = label?.querySelector('text');
        return { cls: label?.getAttribute('class'), display: text && getComputedStyle(text).display, text: text?.textContent };
      });
      // (phone world view keeps it a homeland dot; the name is written in the West Asia view)
      if (!phone) check(tag, '1914 world view writes "Ottoman Empire" on the map', ottomanLabel.text === 'Ottoman Empire' && ottomanLabel.display !== 'none' && !/is-dot|is-offscreen/.test(ottomanLabel.cls), JSON.stringify(ottomanLabel));
      if (phone) await powerKey('gw-200').tap(); else await powerKey('gw-200').click();
      check(tag, 'a second click on the pinned key closes the list', !(await preview.isVisible()) && !(await outlines()).length);
      if (!phone) {
        // The pointer still rests on the key: a small move must not reopen the list.
        const kb = await powerKey('gw-200').boundingBox();
        await page.mouse.move(kb.x + kb.width / 2 + 4, kb.y + kb.height / 2, { steps: 2 });
        await sleep(300);
        check(tag, 'after closing a pinned key, a resting pointer does not reopen it', !(await preview.isVisible()));
      }
      if (!phone) await page.mouse.move(viewport.width / 2, 24);
      const camera0 = await page.evaluate(() => String(window.__mod.transform));
      await inspectPower('gw-200');
      const ukOutline = await outlines();
      const ukExpected = await page.evaluate(() => {
        const h = window.__mod.history;
        return h.frame.features.filter(f => h.homeOf(f.properties) === 'gw-200' ||
          f.properties.administeringPower === 'gw-200' && ['colony', 'protectorate', 'mandate', 'dependency', 'occupied'].includes(f.properties.status)).map(f => f.properties.id);
      });
      const ukIndia = await page.evaluate(ids => {
        const f = window.__mod.history.frame.features.find(d => /India/.test(d.properties.name) && d.properties.administeringPower === 'gw-200');
        return !!f && ids.includes(f.properties.id);
      }, ukOutline);
      const ukGroups = await groups();
      check(tag, '1914 UK key outlines its homeland and source-coded territories, India included',
        JSON.stringify(ukOutline) === JSON.stringify(ukExpected) && ukIndia, JSON.stringify({ n: ukOutline.length, ukIndia }));
      check(tag, '1914 UK list: Homeland, Colony, Protectorate and Occupation as separate groups',
        ['Homeland', 'Colony', 'Protectorate', 'Occupation'].every(g => ukGroups.includes(g)), ukGroups.join());
      check(tag, 'legend preview keeps the camera', camera0 === await page.evaluate(() => String(window.__mod.transform)));
      check(tag, 'territory list opens scrolled to the top', await preview.evaluate(n => n.scrollTop) === 0);
      await page.screenshot({ path: path.join(output, `act1-${tag}-uk-key.png`) });
      if (!phone) {
        // Pin, scroll the list, change year: the UK 1923 list (with its mandates) replaces it.
        await powerKey('gw-200').click();
        await preview.evaluate(n => { n.scrollTop = 60; });
        await page.mouse.move(viewport.width / 2, 24);
        await go(1923);
        const g1923 = await groups();
        check(tag, 'pinned UK list follows 1914 → 1923, Mandate group included, scrolled to top',
          await pressed('gw-200') === 'true' && await preview.getByRole('heading', { level: 2 }).innerText() === 'United Kingdom'
            && g1923.includes('Mandate') && (await outlines()).length > 0 && await preview.evaluate(n => n.scrollTop) === 0, g1923.join());
        // Escape clears a pinned list even when focus is no longer on the key.
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press('Escape');
        check(tag, 'Escape anywhere clears a pinned list', !(await preview.isVisible()) && !(await outlines()).length && await pressed('gw-200') === 'false');
        // A resting pointer over a rebuilt legend does not switch the list to another power.
        await powerKey('gw-200').hover();
        await go(1914);
        check(tag, 'hovered UK list survives a year change under a resting pointer',
          await preview.getByRole('heading', { level: 2 }).innerText() === 'United Kingdom', await preview.getByRole('heading', { level: 2 }).innerText());
        await page.mouse.move(viewport.width / 2, 24);
      } else {
        // The legend folds under the finger once a list opens: the list has its own close control.
        await page.getByRole('button', { name: 'Close territory list' }).tap();
        check(tag, 'phone list close control clears the list and unpins the key', !(await preview.isVisible()) && await pressed('gw-200') === 'false');
        await go(1914);
      }
      await preview.waitFor({ state: 'hidden' });
      check(tag, 'UK preview clears after pointer exit or a second tap', !(await preview.isVisible()) && !(await outlines()).length);
      await go(1945);
      await inspectPower('gw-365');
      const soviet = await preview.innerText();
      const sovietGroups = await groups();
      check(tag, '1945 Soviet key: Union territory (as mapped) plus a separate Occupation group, no Colony',
        sovietGroups.includes('Union territory (as mapped)') && sovietGroups.includes('Occupation') && !sovietGroups.includes('Colony'), soviet);
      await page.screenshot({ path: path.join(output, `act1-${tag}-ussr-1945-key.png`) });
      const sovietSr = await page.locator('.history-power-key[data-power="gw-365"] .history-sr').textContent();
      check(tag, '1945 Soviet legend row: screen-reader text names the union territory as mapped', /union territory as mapped/.test(sovietSr), sovietSr);
      if (phone) await powerKey('gw-365').tap(); else await page.mouse.move(viewport.width / 2, 24);
      await go(1960);
      const changes = page.getByRole('button', { name: 'Show changes' });
      await changes.click();
      check(tag, 'Show changes pins outlines for the previous same-source snapshot',
        (await changes.getAttribute('aria-pressed')) === 'true' &&
        await page.locator('.history-change.is-static').count() > 10);
      await page.screenshot({ path: path.join(output, `act1-${tag}-show-changes-1960.png`) });
      await changes.click();
      check(tag, 'toggling Show changes removes its outlines', !await page.locator('.history-change').count());
      if (!phone) {
        // Pressing the timeline (even a drag that stays on 1960) drops the pinned outlines.
        await changes.click();
        const thumb = await page.locator('.mod-thumb').boundingBox();
        await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2);
        await page.mouse.down();
        await page.mouse.move(thumb.x + thumb.width / 2 + 3, thumb.y + thumb.height / 2, { steps: 2 });
        await page.mouse.up();
        check(tag, 'a drag that stays on 1960 clears pinned Show changes outlines',
          await page.evaluate(() => window.__mod.state.year) === 1960 && (await changes.getAttribute('aria-pressed')) === 'false'
            && !await page.locator('.history-change').count());
      }

      // Region view: consecutive real clicks open cards without moving the camera.
      await regionNav.selectOption('africa');
      await page.waitForFunction(() => window.__mod.state.regionId === 'africa' && !window.__mod.state.flying);
      await settled(page);
      const camera1 = await page.evaluate(() => String(window.__mod.transform));
      const africaTarget = skip => page.evaluate(skip => {
        const app = window.__mod, stage = app.el.stage.getBoundingClientRect();
        const card = app.history.details.hidden ? null : app.history.details.getBoundingClientRect();
        const inAfrica = f => { const [lon, lat] = app.history.d3.geoCentroid(f); return lon > -20 && lon < 52 && lat > -36 && lat < 38; };
        const big = app.history.frame.features.filter(f => !f.properties.small && !skip.includes(f.properties.id) && inAfrica(f)).sort((a, b) => b.area - a.area);
        for (const f of big) {
          const [cx, cy] = app.transform.apply(app.path.centroid(f));
          for (const [dx, dy] of [[0, 0], [-18, 0], [18, 0], [0, -18], [0, 18]]) {
            const x = stage.left + cx + dx, y = stage.top + cy + dy;
            if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
            if (card && x > card.left - 8 && x < card.right + 8 && y > card.top - 8 && y < card.bottom + 8) continue;
            const hit = document.elementFromPoint(x, y);
            if (hit?.__data__ === f && hit.matches('.history-territory')) return { x, y, id: f.properties.id, name: f.properties.name };
          }
        }
        return null;
      }, skip);
      const clicked = [];
      for (let i = 0; i < 3; i++) {
        const t = await africaTarget(clicked);
        if (!t) break;
        await tap(t.x, t.y);
        await page.waitForTimeout(250);
        const st = await page.evaluate(() => ({
          camera: String(window.__mod.transform), region: window.__mod.state.regionId, flying: window.__mod.state.flying,
          card: !window.__mod.history.details.hidden, heading: window.__mod.history.details.querySelector('h2').textContent,
          selected: [...document.querySelectorAll('.history-frame:not(.is-outgoing) .history-territory.is-selected')].map(n => n.dataset.id),
          veil: getComputedStyle(document.querySelector('.pl-light')).visibility,
        }));
        st.overlay = await page.locator('.history-select-overlay g').count();
        check(tag, `Africa click ${i + 1} (${t.name}): card opens, camera still, one blue-grey outline, no veil`,
          st.camera === camera1 && st.region === 'africa' && !st.flying && st.card && st.selected.length === 1 && st.selected[0] === t.id && st.veil === 'hidden' && st.overlay === 1,
          JSON.stringify(st));
        clicked.push(t.id);
      }
      check(tag, 'at least two consecutive Africa territories were clicked', clicked.length >= 2, clicked.join());
      await page.screenshot({ path: path.join(output, `act1-${tag}-africa-consecutive-card.png`) });
      await page.getByRole('button', { name: 'Close territory details' }).click();
      check(tag, 'closing the card clears the selected outline', !await page.locator('.history-territory.is-selected').count()
        && !await page.locator('.history-select-overlay g').count()
        && camera1 === await page.evaluate(() => String(window.__mod.transform)));
      // Land with no record in this source, clicked inside the Africa view: the camera stays.
      await go(1763);
      await page.evaluate(() => window.__mod.flyToRegion('africa', null, { instant: true }));
      await settled(page);
      const cameraBare = await page.evaluate(() => String(window.__mod.transform));
      const bare = await page.evaluate(() => {
        for (let x = 40; x < innerWidth - 40; x += 10) for (let y = 120; y < innerHeight - 160; y += 10) {
          const hit = document.elementFromPoint(x, y);
          if (hit?.classList.contains('country') && hit.__data__?.historyRegion) return { x, y, region: hit.__data__.historyRegion };
        }
        return null;
      });
      if (bare) {
        await tap(bare.x, bare.y);
        await sleep(600);
      }
      check(tag, '1763 Africa view: a click on no-record land keeps the camera and region', bare
        && cameraBare === await page.evaluate(() => String(window.__mod.transform)) && await page.evaluate(() => window.__mod.state.regionId) === 'africa', JSON.stringify(bare));
      // Disputed unit selected (Present, Western Sahara): the selection outline wins over the dashed edge.
      await go(2025);
      await page.evaluate(() => window.__mod.flyToRegion('west-africa', null, { instant: true }));
      await settled(page);
      const cameraWs = await page.evaluate(() => String(window.__mod.transform));
      await page.evaluate(() => { const sel = document.querySelector('.history-picker select'); sel.value = 'ne-SAH'; sel.dispatchEvent(new Event('change')); });
      const ws = await page.evaluate(() => {
        const o = document.querySelector('.history-select-outline');
        return { overlay: o?.getAttribute('d')?.length > 0, stroke: o && getComputedStyle(o).stroke,
          path: getComputedStyle(document.querySelector('.history-frame:not(.is-outgoing) .history-territory[data-id="ne-SAH"]')).strokeWidth };
      });
      check(tag, 'Present: selected disputed Western Sahara gets the blue-grey outline, camera kept',
        ws.overlay && ws.stroke === 'rgb(41, 77, 91)' && ws.path === '1.6px' && cameraWs === await page.evaluate(() => String(window.__mod.transform)), JSON.stringify(ws));
      // The picker flies to a territory off screen (Japan from West Africa) so its outline shows.
      await page.evaluate(() => { const sel = document.querySelector('.history-picker select'); sel.value = 'gw-740'; sel.dispatchEvent(new Event('change')); });
      await page.waitForFunction(() => window.__mod.state.regionId === 'east-asia' && !window.__mod.state.flying, null, { timeout: 8000 }).catch(() => {});
      check(tag, 'picker selection off screen flies to its region', await page.evaluate(() => window.__mod.state.regionId === 'east-asia'
        && window.__mod.history.details.querySelector('h2').textContent === 'Japan'));
      await page.getByRole('button', { name: 'Close territory details' }).click();
      await regionNav.selectOption('');
      await page.waitForFunction(() => window.__mod.state.view === 'world' && !window.__mod.state.flying);
      if (phone) await opening.tap();

      // 2. A real click on a territory opens details with its date, display name and standing.
      await page.evaluate(() => window.__mod.setYear(1914));
      await settled(page);
      const target = await page.evaluate(() => {
        const app = window.__mod, stage = app.el.stage.getBoundingClientRect();
        const big = app.history.frame.features.filter(f => !f.properties.small).sort((a, b) => b.area - a.area);
        for (const f of big) {
          const [cx, cy] = app.transform.apply(app.path.centroid(f));
          for (const [dx, dy] of [[0, 0], [-16, 0], [16, 0], [0, -16], [0, 16]]) {
            const x = stage.left + cx + dx, y = stage.top + cy + dy;
            const hit = document.elementFromPoint(x, y);
            if (hit?.__data__ === f && hit.matches('.history-territory')) return { x, y, name: app.history.nameOf(f), record: f.properties.sourceRecord };
          }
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
        // Simplified card (2026-12-10): map date, name and standing; no source or record lines.
        check(tag, 'details show date, name and standing, no source lines', /Map date · 31 December 1914/i.test(text) && text.includes(target.name) && /Colony|Protectorate|Mandate|Colonial power|Independent|Homeland|Occupied/.test(text) && !/CShapes|Record ·|for review/.test(text), text.replace(/\s+/g, ' ').slice(0, 160));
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
        // The key has a gw-365 row only while it holds territories (author, 2026-12-10: 1914, 1945).
        const keyed = await page.evaluate(() => window.__mod.history.keysPower('gw-365'));
        const all = [names.aria, names.title, names.label, names.dotTitle, names.option, ...(keyed ? [names.legend] : []), card.h2, terr?.name];
        check(tag, `${year} gw-365 is "${expected}" in label, title, aria, picker, legend (when keyed), card and event`, all.every(n => n === expected) && (keyed || names.legend === undefined), JSON.stringify({ names, card, terr }));
        const homeLine = await details.locator('.history-status').innerText();
        const homeWant = expected === 'Soviet Union' ? /^Union territory \(as mapped\)$/ : /^(Colonial power|Homeland|Independent)$/;
        check(tag, `${year} card standing matches the legend wording`, homeWant.test(homeLine), homeLine);
        check(tag, `${year} event keeps the source name "Russia (Soviet Union)"; the card shows the display name only`, !card.source && terr?.sourceName === 'Russia (Soviet Union)', card.source);
        if (year === 1991) await page.screenshot({ path: path.join(output, `act1-${tag}-1991-russia-card.png`) });
        await page.getByRole('button', { name: 'Close territory details' }).click();
      }

      // 2c. Settler-colonial hatch: only the four states named in PROJECT_PLAN, only where independent.
      for (const [year, ids] of [[1763, []], [1826, ['clio-united-states-of-america']], [1960, ['gw-2', 'gw-20', 'gw-615', 'gw-900', 'gw-920']]]) {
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
          // and the off-centre tap point below reaches this dot only (no chooser)
          const tx = x + r * 0.6, ty = y - r * 0.4;
          const only = app.history.dotCandidates({ clientX: tx, clientY: ty }).length === 1;
          if (free(x, y) && alone && only) out.push({ name: f.displayName || f.properties.name, x, y, r, area: f.area });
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
      check(tag, 'Senegal 1960 card: independent, no change line (simplified card, 2026-12-10)', /Senegal/.test(card) && /Independent/.test(card) && !/Changed between/.test(card), card.replace(/\s+/g, ' ').slice(0, 200));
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
      check(tag, '1945 card: occupied western part, occupying power named', /Germany \(occupied, western part\)/.test(card) && /Occupied territory/.test(card) && /Occupied by · United States/.test(card), card.replace(/\s+/g, ' ').slice(0, 160));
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
        de91.fill === '#3d3c3a' && !de91.outlines && !de91.gdr && /Map date · 31 December 1991/i.test(card), JSON.stringify({ de91, card: card.replace(/\s+/g, ' ').slice(0, 120) }));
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
      const labMarks = await marks();
      const camera2 = await page.evaluate(() => String(window.__mod.transform));
      await page.screenshot({ path: path.join(output, `act1-${tag}-lab-africa-mid.png`) });
      await page.getByRole('button', { name: /Stop West Africa 1950 ⇄ 1960/ }).click();
      check(tag, 'Lab "Preview West Africa 1950 ⇄ 1960": in West Africa, camera still, outlines shown', labMarks.change.length > 0 && camera === camera2, JSON.stringify({ n: labMarks.change.length, camera, camera2 }));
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
      check(tag, 'back to Act I: resumes at the Act I year that was left, source frame restored', clean(s, 1950) && s.history === 'ready' && s.credit.startsWith(`Map: ${s.sourceLabel}`) && s.date.includes(s.snapshot), JSON.stringify({ year: s.year, snapshot: s.snapshot, history: s.history, credit: s.credit }));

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
        // Free-mode story entries (a1-…) may show; the engine's demo events never do in Act I.
        markers: [...document.querySelectorAll('.layer-markers .marker')].every(m => m.dataset.id.startsWith('a1-')) ? 'none' : 'demo',
        markerIds: [...document.querySelectorAll('.layer-markers .marker')].map(m => m.dataset.id).join(),
      }));
      check(tag, 'pending year: badge, note and legend say Source pending', state.history === 'pending' && state.badge === 'Source pending' && /Source pending/.test(state.legend) && /Test reason/.test(state.legend) && state.date === 'Source pending', JSON.stringify(state));
      check(tag, 'pending year: land is one neutral colour, no demo markers', state.fills.length === 1 && state.markers === 'none', `${state.fills.join(',')} | ${state.markerIds}`);
      await p.page.screenshot({ path: path.join(output, `act1-${tag}-pending.png`) });
      await p.page.evaluate(() => window.__mod.setYear(1914));
      await settled(p.page);
      check(tag, 'unregistered year is pending too', await p.page.evaluate(() => window.__mod.root.dataset.history) === 'pending');
      await p.page.evaluate(() => window.__mod.setYear(1960));
      await settled(p.page);
      check(tag, 'registered year after pending is ready', await p.page.evaluate(() => window.__mod.root.dataset.history) === 'ready');
      check(tag, 'pending flow: no errors', !p.errors.length, p.errors.join(' | '));
      await pending.close();

      // 13. Regression checks (2026-12-09 fix round).
      const reg = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone });
      const centre = (pg, name) => pg.evaluate(n => {
        const node = document.querySelector(`.history-frame:not(.is-outgoing) .history-territory[aria-label="${n}"]`);
        const r = node.getBoundingClientRect();
        for (let y = r.top + 2; y < r.bottom; y += 4) for (let x = r.left + 2; x < r.right; x += 4) if (document.elementFromPoint(x, y) === node) return [x, y];
        return null;
      }, name);
      const rtap = async (pg, xy) => phone ? pg.touchscreen.tap(...xy) : pg.mouse.click(...xy);
      {
        // A pointer-opened card, then two arrow presses: both step the year (no roving focus).
        const { page: q, errors: qe } = await openPage(reg, '/proto.html?theme=plate&year=1914&region=west-africa');
        await q.waitForFunction(() => !window.__mod.state.flying);
        await rtap(q, await centre(q, 'Mali'));
        await q.locator('.history-details:not([hidden])').waitFor();
        if (!phone) {
          await q.keyboard.press('ArrowRight'); await settled(q);
          await q.keyboard.press('ArrowRight'); await settled(q);
          const st = await q.evaluate(() => ({ year: window.__mod.state.year, active: document.activeElement.tagName }));
          check(tag, 'pointer-opened card: arrow keys keep stepping years', st.year === 1945 && st.active === 'BODY', JSON.stringify(st));
          // Keyboard roving in region view stays on screen (fresh page: the first Tab enters the map).
          await q.goto(`${base}/proto.html?theme=plate&year=1914&region=north-africa`);
          await settled(q); await q.waitForFunction(() => !window.__mod.state.flying);
          await q.keyboard.press('Tab');
          const roving = [];
          for (let i = 0; i < 6; i++) {
            roving.push(await q.evaluate(() => {
              const a = document.activeElement, r = a.getBoundingClientRect();
              return a.classList.contains('history-territory') ? r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight : null;
            }));
            await q.keyboard.press('ArrowRight');
          }
          check(tag, 'region view: Tab and arrows rove only on-screen territories', roving.every(v => v === true), JSON.stringify(roving));
        }
        check(tag, 'regression page 1: no errors', !qe.length, qe.join(' | '));
        await q.close();
      }
      {
        // A click mid-flight on another region's territory retargets the camera.
        const { page: q } = await openPage(reg, '/proto.html?theme=plate&year=1914');
        await rtap(q, await centre(q, 'Algeria'));
        await sleep(250);
        await rtap(q, await centre(q, 'India'));
        await q.waitForFunction(() => !window.__mod.state.flying);
        // (the camera is moving, so the second tap may land on India's neighbour: check that the
        // camera follows whatever territory the card shows)
        const st = await q.evaluate(() => {
          const r = document.querySelector('.history-select-overlay path').getBoundingClientRect();
          return { region: window.__mod.state.regionId, card: document.querySelector('.history-details h2').textContent,
            onScreen: r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight };
        });
        check(tag, 'click mid-flight retargets the flight to the clicked territory', st.region !== 'north-africa' && st.card !== 'Algeria' && st.onScreen, JSON.stringify(st));
        await q.close();
      }
      {
        // Pinned territory list: a tab stop, stays up through a year step, names split by " · ".
        const { page: q } = await openPage(reg, '/proto.html?theme=plate&year=1945');
        if (phone) await q.locator('.mod-legend-toggle').click();
        await q.locator('.history-power-key').filter({ hasText: 'Soviet Union' }).first().click();
        if (!phone) await q.mouse.move(800, 60);
        const list = await q.evaluate(() => ({ tab: document.querySelector('.history-power-preview').tabIndex, text: document.querySelector('.history-power-preview').innerText }));
        check(tag, 'pinned list is a tab stop and separates names with " · "', list.tab === 0 && /Germany \(occupied, eastern part\) · Korea, People's Republic of/.test(list.text), JSON.stringify(list));
        // The Soviet Union holds no territory in 1950, so it leaves the key (author, 2026-12-10):
        // the year-step check pins the United Kingdom, keyed in both snapshots.
        await q.evaluate(() => window.__mod.history.clearPowerPreview());
        // (tap-to-pin is checked above; here the row is activated directly, as the phone legend
        // folds after the first list)
        await q.evaluate(() => document.querySelector('.history-power-key[data-power="gw-200"]').click());
        await q.waitForFunction(() => window.__mod.history.pinnedPowerKey?.dataset.power === 'gw-200');
        if (!phone) await q.mouse.move(800, 60);
        const gaps = await q.evaluate(async () => {
          window.__mod.step(1);
          let hidden = 0; const t0 = performance.now();
          while (performance.now() - t0 < 900) { await new Promise(r => requestAnimationFrame(r)); if (document.querySelector('.history-power-preview').hidden) hidden++; }
          return { hidden, year: window.__mod.state.year, h2: document.querySelector('.history-power-preview h2')?.textContent };
        });
        check(tag, 'pinned list stays shown through a year step', gaps.hidden === 0 && gaps.year === 1950 && gaps.h2 === 'United Kingdom', JSON.stringify(gaps));
        await settled(q);
        await q.waitForFunction(() => !document.querySelector('.history-changes-button').disabled);
        await q.locator('.history-changes-button').click();
        await q.waitForFunction(() => document.querySelector('.history-changes-button').getAttribute('aria-pressed') === 'true');
        const ch = await q.evaluate(() => ({ list: !document.querySelector('.history-power-preview').hidden, vis: getComputedStyle(document.querySelector('.history-marks')).visibility, n: document.querySelectorAll('.history-marks .history-change').length }));
        check(tag, 'Show changes closes the territory list so its outlines are seen', !ch.list && ch.vis === 'visible' && ch.n > 0, JSON.stringify(ch));
        await q.close();
      }
      if (!phone) {
        // A focused legend key keeps focus across a keyboard year step.
        const { page: q } = await openPage(reg, '/proto.html?theme=plate&year=1763');
        await q.locator('.history-power-key').filter({ hasText: 'France' }).first().focus();
        await q.keyboard.press('ArrowRight');
        await settled(q); await sleep(100);
        const st = await q.evaluate(() => ({ year: window.__mod.state.year, power: document.activeElement.dataset?.power, h2: document.querySelector('.history-power-preview:not([hidden]) h2')?.textContent }));
        check(tag, 'focused legend key keeps focus (and its list) across a year step', st.year === 1826 && st.power === 'gw-220' && st.h2 === 'France', JSON.stringify(st));
        // Bottom-right territory: the card rises so the selection is not hidden.
        await q.goto(`${base}/proto.html?theme=plate&year=1960&region=southeast-asia`);
        await settled(q); await q.waitForFunction(() => !window.__mod.state.flying);
        await rtap(q, await centre(q, 'Papua New Guinea'));
        await q.locator('.history-details:not([hidden])').waitFor();
        check(tag, 'card moves off a bottom-right selection (Papua New Guinea)', await q.evaluate(() => document.querySelector('.history-details').classList.contains('is-high')));
        const hi = await q.evaluate(() => {
          const c = document.querySelector('.history-details').getBoundingClientRect(), a = document.querySelector('.mod-acts').getBoundingClientRect();
          return { cardTop: c.top, actsBottom: a.bottom, hit: document.elementFromPoint(a.right - 40, a.bottom - 3)?.closest('.mod-acts') ? 'acts' : 'covered' };
        });
        check(tag, 'raised card stays below the act switch (its subtitles stay clickable)', hi.cardTop >= hi.actsBottom && hi.hit === 'acts', JSON.stringify(hi));
        // Keyboard focus in a pinned list: ← / → step the year and focus returns to the new list.
        await q.goto(`${base}/proto.html?theme=plate&year=1923`);
        await settled(q);
        await q.locator('.history-power-key').filter({ hasText: 'United Kingdom' }).first().focus();
        await q.keyboard.press('Enter');
        await q.locator('.history-power-preview:not([hidden])').waitFor();
        await q.evaluate(() => document.querySelector('.history-power-preview').focus());
        await q.keyboard.press('ArrowRight');
        await q.waitForFunction(() => window.__mod.state.year === 1945); await settled(q); await sleep(150);
        const pf = await q.evaluate(() => ({ year: window.__mod.state.year, active: document.activeElement.className, h2: document.querySelector('.history-power-preview:not([hidden]) h2')?.textContent }));
        check(tag, 'focus in a pinned list returns to the list after a keyboard year step', pf.year === 1945 && pf.active === 'history-power-preview' && pf.h2 === 'United Kingdom', JSON.stringify(pf));
        await q.close();
      }
      {
        // Act round trip: an Act I region carried into Act II keeps the camera on a click inside it;
        // a combined Act II region named in the menu; Act II from the finale opens at 1960.
        const { page: q } = await openPage(reg, '/proto.html?theme=plate&year=1960&region=north-africa');
        await q.waitForFunction(() => !window.__mod.state.flying);
        await q.evaluate(() => window.__mod.setAct(2));
        await sleep(400);
        const xy = await q.evaluate(() => {
          const node = [...document.querySelectorAll('.layer-land path.country')].find(n => n.__data__?.name === 'Algeria');
          const r = node.getBoundingClientRect();
          for (let y = r.top + 2; y < r.bottom; y += 4) for (let x = r.left + 2; x < r.right; x += 4) if (document.elementFromPoint(x, y) === node) return [x, y];
          return null;
        });
        await rtap(q, xy);
        await sleep(1500);
        check(tag, 'Act II click inside a carried-over Act I region keeps the region', await q.evaluate(() => window.__mod.state.regionId) === 'north-africa');
        if (phone) check(tag, 'phone: legend folded in an Act II region', !await q.evaluate(() => window.__mod.root.classList.contains('is-legend-open')));
        await q.goto(`${base}/proto.html?theme=plate&year=1960&region=central-southern-africa`);
        await q.locator('.mod-app.is-ready').waitFor();
        check(tag, 'region menu names a combined region', await q.evaluate(() => document.querySelector('.mod-region-nav').selectedOptions[0].text) === 'Central & Southern Africa');
        // Act II in an Act I-only region: the combined region's events inside it are local.
        // Demo events (trade=0): the author's Act II entries have none in Central Africa.
        await q.goto(`${base}/proto.html?theme=plate&act=2&region=central-africa&trade=0`);
        await q.locator('.mod-app.is-ready').waitFor(); await q.waitForFunction(() => !window.__mod.state.flying); await sleep(600);
        const ca = await q.evaluate(() => ({ local: [...document.querySelectorAll('.marker.is-local')].map(m => `${m.dataset.id}:${m.getAttribute('tabindex')}`),
          hint: document.querySelector('.mod-region-hint')?.textContent || '' }));
        check(tag, 'Act II Central Africa: combined-region markers inside it are local tab stops', ca.local.join() === 'cs-riverside:0,cs-harbour:0' && !/No demo events/.test(ca.hint), JSON.stringify(ca));
        const mxy = await q.evaluate(() => { const m = document.querySelector('.marker[data-id="cs-riverside"]'); const r = m.querySelector('.marker-hit').getBoundingClientRect();
          for (let dx = -12; dx <= 12; dx += 3) for (let dy = -12; dy <= 12; dy += 3) { const x = r.x + r.width / 2 + dx, y = r.y + r.height / 2 + dy; if (document.elementFromPoint(x, y)?.closest('.marker') === m) return [x, y]; } return null; });
        if (mxy) await rtap(q, mxy);
        await sleep(900);
        const caCard = await q.evaluate(() => ({ card: window.__mod.state.cardId, region: window.__mod.state.regionId }));
        check(tag, 'Act II Central Africa: one click on a marker opens its card in place', caCard.card === 'cs-riverside' && caCard.region === 'central-africa', JSON.stringify({ mxy, ...caCard }));
        if (phone) {
          // Phone: a zoom made before a card opened is kept when the card closes.
          await q.goto(`${base}/proto.html?theme=plate&act=2&year=1975&region=west-africa`);
          await q.locator('.mod-app.is-ready').waitFor(); await q.waitForFunction(() => !window.__mod.state.flying); await sleep(800);
          const cdp = await q.context().newCDPSession(q);
          await cdp.send('Input.synthesizePinchGesture', { x: 195, y: 450, scaleFactor: 1.5, relativeSpeed: 400, gestureSourceType: 'touch' });
          await sleep(800);
          const k0 = await q.evaluate(() => { const t = window.__mod.transform; return [t.k, t.x, t.y]; });
          const pxy = await q.evaluate(() => { for (const m of document.querySelectorAll('.marker.is-local')) { const r = m.querySelector('.marker-hit').getBoundingClientRect();
            for (let dx = -12; dx <= 12; dx += 3) for (let dy = -12; dy <= 12; dy += 3) { const x = r.x + r.width / 2 + dx, y = r.y + r.height / 2 + dy; if (y < 700 && document.elementFromPoint(x, y)?.closest('.marker') === m) return [x, y]; } } return null; });
          if (pxy) await rtap(q, pxy);
          await q.locator('.mod-card [data-close]').waitFor({ timeout: 3000 }).catch(() => {});
          await sleep(900);
          const cb = await q.locator('.mod-card [data-close]').boundingBox();
          if (cb) await rtap(q, [cb.x + cb.width / 2, cb.y + cb.height / 2]);
          await sleep(900);
          const k1 = await q.evaluate(() => { const t = window.__mod.transform; return [t.k, t.x, t.y, window.__mod.state.cardId]; });
          check(tag, 'phone: closing a card keeps a zoom made before it opened', !!cb && k0[0] > 9 && Math.abs(k1[0] - k0[0]) < 0.05 && Math.abs(k1[1] - k0[1]) < 2 && Math.abs(k1[2] - k0[2]) < 2 && !k1[3], JSON.stringify({ k0, k1 }));
        }
        await q.goto(`${base}/proto.html?theme=plate&year=2025`);
        await q.locator('.mod-app.is-ready').waitFor(); await settled(q);
        await q.evaluate(() => window.__mod.play());
        await q.waitForFunction(() => window.__mod.root.classList.contains('is-finale'), null, { timeout: 20000 });
        await q.evaluate(() => window.__mod.setAct(2));
        const fin = await q.evaluate(() => ({ act: window.__mod.state.act, year: window.__mod.state.year, playing: window.__mod.state.playing }));
        check(tag, 'Act II pressed during the finale opens Act II at 1960, still playing', fin.act === 2 && fin.year === 1960 && fin.playing, JSON.stringify(fin));
        await q.evaluate(() => window.__mod.stop());
        await q.close();
      }
      {
        // 14. Residual fixes (wf5). R1: a card opened by a click or tap on a territory's map
        // label (non-focusable text) shows no focus ring; a keyboard-opened card keeps it.
        const ringOf = pg => pg.evaluate(() => {
          const a = document.activeElement;
          return { cls: a?.getAttribute('class') || a?.tagName, ring: !!a && a.matches(':focus-visible') && getComputedStyle(a).outlineStyle !== 'none' };
        });
        const { page: q, errors: qe } = await openPage(reg, '/proto.html?theme=plate&year=1914&region=north-africa');
        await q.waitForFunction(() => !window.__mod.state.flying); await sleep(500);
        const lxy = await q.evaluate(() => {
          for (const t of document.querySelectorAll('.history-labels .history-label:not(.is-outgoing) text')) {
            const b = t.getBoundingClientRect();
            if (b.width < 10 || b.top < 150 || b.bottom > innerHeight - 200 || b.left < 10 || b.right > innerWidth - 10) continue;
            const x = b.x + b.width / 2, y = b.y + b.height / 2;
            if (document.elementFromPoint(x, y) === t) return [x, y];
          }
          return null;
        });
        if (lxy) await rtap(q, lxy);
        await q.locator('.history-details:not([hidden])').waitFor({ timeout: 4000 }).catch(() => {});
        await sleep(300);
        const lr = await ringOf(q);
        check(tag, 'R1: a card opened from a map label shows no focus ring', !!lxy && /history-close/.test(lr.cls) && !lr.ring, JSON.stringify({ lxy, ...lr }));
        await q.keyboard.press('Escape'); await sleep(300);
        if (!phone) {
          // Keyboard: Tab to the map, Enter opens the card, its close button is ringed.
          await q.evaluate(() => document.querySelector('.history-frame:not(.is-outgoing) .history-territory[tabindex="0"]').focus());
          await q.keyboard.press('Enter');
          await q.locator('.history-details:not([hidden])').waitFor({ timeout: 4000 }).catch(() => {});
          const kr = await ringOf(q);
          check(tag, 'R1: a keyboard-opened card keeps the focus ring', /history-close/.test(kr.cls) && kr.ring, JSON.stringify(kr));
          await q.keyboard.press('Escape'); await sleep(200);
          // A legend key clicked with the mouse and then a year step: no ring on the refocused key.
          await q.goto(`${base}/proto.html?theme=plate&year=1914`);
          await q.locator('.mod-app.is-ready').waitFor(); await settled(q);
          const key = () => q.locator('.history-power-key[data-power="gw-200"]');
          const legendState = () => q.evaluate(() => ({ year: window.__mod.state.year, hidden: document.querySelector('.history-power-preview').hidden,
            pinned: window.__mod.history.pinnedPowerKey?.dataset.power || null, outlines: document.querySelectorAll('.history-power-overlay g path').length + (document.querySelector('.history-spotlight.is-on') ? 1 : 0),
            active: document.activeElement?.dataset?.power || document.activeElement?.className || '',
            ring: document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none' }));
          // R2: a list closed with the mouse stays closed after a keyboard year step.
          await key().click(); await sleep(250); await key().click(); await sleep(250);
          await q.mouse.move(900, 450); await sleep(500);
          await q.keyboard.press('ArrowRight'); await q.waitForFunction(() => window.__mod.state.year === 1923); await settled(q); await sleep(700);
          const r2 = await legendState();
          check(tag, 'R2: a list closed with the mouse stays closed after a year step', r2.hidden && !r2.pinned && r2.outlines === 0 && r2.active === 'gw-200' && !r2.ring, JSON.stringify(r2));
          // A list pinned with the mouse stays pinned across the step.
          await key().click(); await sleep(250); await q.mouse.move(900, 450); await sleep(400);
          await q.keyboard.press('ArrowRight'); await q.waitForFunction(() => window.__mod.state.year === 1945); await settled(q); await sleep(700);
          const r2p = await legendState();
          check(tag, 'R2: a pinned list stays pinned after a year step', !r2p.hidden && r2p.pinned === 'gw-200' && r2p.outlines > 0 && !r2p.ring, JSON.stringify(r2p));
          await q.keyboard.press('Escape'); await sleep(300);
          // A key with keyboard focus whose list was dismissed (Escape) keeps focus and its ring, list closed.
          await q.evaluate(() => document.activeElement?.blur());
          await q.evaluate(() => document.querySelector('.history-power-key[data-power="gw-200"]').focus());
          await q.keyboard.press('Escape'); await sleep(200);
          await q.keyboard.press('ArrowLeft'); await q.waitForFunction(() => window.__mod.state.year === 1923); await settled(q); await sleep(700);
          const r2k = await legendState();
          check(tag, 'R2: a keyboard-focused key keeps focus without reopening a dismissed list', r2k.hidden && r2k.outlines === 0 && r2k.active === 'gw-200', JSON.stringify(r2k));
          // R3: one Escape inside a focused pinned list closes it fully.
          await q.keyboard.press('Enter'); await sleep(300);
          await q.evaluate(() => document.querySelector('.history-power-preview').focus());
          await q.keyboard.press('Escape'); await sleep(400);
          const r3 = await legendState();
          check(tag, 'R3: one Escape in a pinned list closes it and clears its outlines', r3.hidden && !r3.pinned && r3.outlines === 0 && r3.active === 'gw-200' && r3.ring, JSON.stringify(r3));
        }
        // R5: the region menu shows the full region name (wraps instead of cutting it off).
        for (const id of ['east-africa', 'caribbean']) {
          await q.goto(`${base}/proto.html?theme=plate&year=1960&region=${id}`);
          await q.locator('.mod-app.is-ready').waitFor(); await q.waitForFunction(() => !window.__mod.state.flying); await sleep(300);
          const nav = await q.evaluate(() => {
            const t = document.querySelector('.mod-region-nav-text'), box = document.querySelector('.mod-region-nav-box').getBoundingClientRect();
            const s = document.querySelector('.mod-region-nav').getBoundingClientRect();
            const year = document.querySelector('.mod-year').getBoundingClientRect();
            return { text: t.textContent, option: document.querySelector('.mod-region-nav').selectedOptions[0].text, fits: t.scrollWidth <= t.clientWidth + 1 && t.getBoundingClientRect().right <= box.right,
              covers: Math.abs(s.width - box.width) < 3 && Math.abs(s.height - box.height) < 3, clearOfYear: box.right <= year.left || box.top >= year.bottom || box.bottom <= year.top, inScreen: box.right <= innerWidth };
          });
          check(tag, `R5: region menu shows the full name (${id})`, nav.text === nav.option && nav.fits && nav.covers && nav.clearOfYear && nav.inScreen, JSON.stringify(nav));
        }
        if (phone) await q.screenshot({ path: path.join(output, 'r5-phone-region-menu.png') });
        // R4: Act II in an Act I-only region names its countries; the All Africa overview's hint matches its marks.
        for (const [id, want] of [['north-africa', ['Algeria', 'Egypt']], ['central-africa', ['Chad', 'Angola']]]) {
          await q.goto(`${base}/proto.html?theme=plate&act=2&region=${id}`);
          await q.locator('.mod-app.is-ready').waitFor(); await q.waitForFunction(() => !window.__mod.state.flying); await sleep(900);
          // The name only: with the author's data a former colony's label also holds a chip whose <title> names the power.
          const names = await q.evaluate(() => [...document.querySelectorAll('.label-country')].filter(n => +getComputedStyle(n).opacity > 0.5).map(n => (n.querySelector('text') || n).textContent));
          check(tag, `R4: Act II ${id} shows its country names`, want.every(n => names.includes(n)), JSON.stringify(names));
        }
        await q.goto(`${base}/proto.html?theme=plate&act=2&region=africa`);
        await q.locator('.mod-app.is-ready').waitFor(); await q.waitForFunction(() => !window.__mod.state.flying); await sleep(600);
        const ov = await q.evaluate(() => ({ hint: document.querySelector('.mod-region-hint').textContent,
          marks: [...document.querySelectorAll('.marker')].filter(m => m.getAttribute('tabindex') === '0').map(m => m.dataset.id) }));
        check(tag, 'R4: All Africa overview hint matches its marks', !/No demo events/.test(ov.hint) && ov.hint && ov.marks.length > 0, JSON.stringify(ov));
        check(tag, 'no page errors in the residual-fix checks', qe.length === 0, qe.join(' | '));
        await q.close();
      }
      // 14. Ottoman Administration layer (data/act1-ottoman.json, shared/ottoman-admin.js).
      // Interface checks only: the catalog's classes and outlines are a draft for the author.
      {
        const { page: q, errors: qe } = await openPage(reg, '/proto.html?theme=plate&year=1914');
        const otto = () => q.evaluate(() => {
          const panel = document.querySelector('.history-power-preview');
          const sec = panel.hidden ? null : panel.querySelector('.history-ottoman');
          return {
            shown: !!sec, panel: !panel.hidden, h2: panel.hidden ? null : panel.querySelector('h2')?.textContent,
            text: sec?.innerText || '', aria: sec?.getAttribute('aria-label') || '',
            entries: sec ? [...sec.querySelectorAll('.history-ottoman-entry')].map(n => n.dataset.entry) : [],
            layer: document.querySelectorAll('.history-ottoman-admin > *').length,
            units: [...document.querySelectorAll('.history-ottoman-unit')].map(n => `${n.dataset.id}:${n.dataset.line}`),
            dashed: [...document.querySelectorAll('.history-ottoman-unit.is-dashed .history-ottoman-line')].filter(n => getComputedStyle(n).strokeDasharray !== 'none').map(n => n.parentNode.dataset.id),
            solid: [...document.querySelectorAll('.history-ottoman-unit.is-solid .history-ottoman-line')].filter(n => getComputedStyle(n).strokeDasharray === 'none').map(n => n.parentNode.dataset.id),
            dots: [...document.querySelectorAll('.history-ottoman-locator')].map(n => n.textContent),
          };
        });
        const otKey = () => q.locator('.history-power-key[data-power="gw-640"]');
        const legendOpen = async () => {
          if (phone && await q.locator('.mod-legend-toggle').getAttribute('aria-expanded') !== 'true') await q.locator('.mod-legend-toggle').tap();
        };
        const away = async () => { if (!phone) await q.mouse.move(viewport.width / 2, 24); };
        const showKey = async (id = 'gw-640') => {
          await legendOpen();
          const k = q.locator(`.history-power-key[data-power="${id}"]`);
          if (phone) await k.tap(); else await k.hover();
          await q.waitForFunction(id => window.__mod.history.shownPowerKey?.dataset.power === id, id, { timeout: 3000 });
          await sleep(150);
        };
        const hide = async () => {
          await q.keyboard.press('Escape');
          await away();
          await q.waitForFunction(() => document.querySelector('.history-power-preview').hidden, null, { timeout: 3000 }).catch(() => {});
          await sleep(250);
        };
        const goq = async year => { await q.evaluate(y => window.__mod.setYear(y), year); await settled(q); await sleep(200); };
        // Catalog loads; every featureId exists in its frame. Only the Sana'a point is approved.
        const cat = await q.evaluate(async () => {
          const h = window.__mod.history;
          await h.ottoman.ready;
          const c = h.ottoman.catalog, bad = [], dates = [];
          for (const [year, block] of Object.entries(c.frames)) {
            const frame = await h.load(h.entryFor(Number(year)).file);
            if (String(frame.snapshotDate) !== String(block.snapshotDate)) dates.push(year);
            const ids = new Set(frame.features.map(f => f.properties.id));
            for (const e of block.entries) {
              for (const id of e.featureIds) if (!ids.has(id)) bad.push(`${year}:${id}`);
              if (e.approved !== (e.id === 'yemen-vilayet-direct') || !e.citations?.length || !e.sourceShort || e.snapshotDate !== block.snapshotDate) bad.push(`${year}:${e.id}:fields`);
            }
          }
          return { years: Object.keys(c.frames), bad, dates, title: c.meta.title };
        });
        check(tag, 'Ottoman catalog loads and every featureId exists in its frame', cat.title === 'Ottoman Administration' && cat.years.join() === '1763,1826,1914' && !cat.bad.length && !cat.dates.length, JSON.stringify(cat));
        await showKey();
        let o = await otto();
        const prodSr = await q.locator('.history-power-key[data-power="gw-640"] .history-sr').textContent();
        check(tag, '1914 production shows only the approved Ottoman reference point',
          o.panel && o.shown && o.entries.join() === 'yemen-vilayet-direct' && o.units.length === 0
          && o.dots.length === 1 && /Sana'a/.test(o.dots[0])
          && /Ottoman Administration/.test(prodSr) && !/Pending author review/.test(o.text),
          JSON.stringify({ ...o, prodSr }));
        await hide();
        await showKey('gw-300');
        const habsburg = await otto();
        const bounds = await q.evaluate(() => {
          const h = window.__mod.history;
          const entries = h.ottoman.habsburgCatalog.frames['1914'].entries;
          const outline = entries.find(e => e.id === 'habsburg-bosnia-1914').geometry.outline;
          const draw = document.querySelector('[data-entry="habsburg-bosnia-1914"] .history-ottoman-line');
          const dot = document.querySelector('[data-entry="habsburg-tianjin-1914"] .history-ottoman-dot');
          const homeland = document.querySelector('.history-frame:not(.is-outgoing) .history-territory[data-id="gw-300"]');
          const flag = document.querySelector('.history-frame:not(.is-outgoing) .history-flag[data-power="gw-300"]');
          const flagImage = document.querySelector('pattern[data-power="gw-300"] image');
          const mask = flag?.querySelector('mask');
          const keys = document.querySelectorAll('.history-power-key[data-power="gw-300"]');
          const paint = homeland?.getAttribute('fill');
          return { homelandPaint: paint, officialTone: h.display('gw-300').home, neutral: h.app.theme.palette.independent,
            legendPaint: keys[0]?.querySelector('rect')?.getAttribute('fill'), legendRows: keys.length,
            legendEdge: keys[0]?.querySelector('svg')?.style.getPropertyValue('--history-home-edge') || null,
            sarajevo: window.d3.geoContains(outline, [18.413, 43.856]), vienna: window.d3.geoContains(outline, [16.37, 48.208]),
            border: getComputedStyle(homeland).stroke, outlineColor: draw && getComputedStyle(draw).stroke,
            dotColor: dot && getComputedStyle(dot).fill, homelandColor: d3.color(paint).formatRgb(),
            flagAsset: flagImage?.getAttribute('href'),
            hasPath: !!draw?.getAttribute('d'),
            bosniaMasked: !!mask && flag.getAttribute('mask') === `url(#${mask.id})`
              && mask.querySelector('path[fill="#000"]')?.getAttribute('d') === draw?.getAttribute('d') };
        });
        check(tag, '1914 Austria-Hungary has its own homeland paint and one matching legend key',
          bounds.legendRows === 1 && bounds.homelandPaint === bounds.officialTone
            && (bounds.legendPaint === bounds.officialTone || bounds.legendEdge === bounds.officialTone) && bounds.homelandPaint !== bounds.neutral
            && bounds.border === 'rgb(37, 33, 30)',
          JSON.stringify(bounds));
        check(tag, '1914 Austria-Hungary uses the civil ensign as a homeland watermark excluding Bosnia',
          bounds.flagAsset?.endsWith('/austria-hungary-civil-1869.svg') && bounds.bosniaMasked,
          JSON.stringify(bounds));
        check(tag, '1914 Austria-Hungary shows the sourced Bosnia outline and only a Tianjin concession dot',
          habsburg.h2 === 'Austria-Hungary'
          && habsburg.entries.join() === 'habsburg-bosnia-1914,habsburg-tianjin-1914'
          && habsburg.units.join() === 'habsburg-bosnia-1914:solid'
          && habsburg.dots.length === 1 && /Tianjin/.test(habsburg.dots[0])
          && /Annexed territory · Joint administration/.test(habsburg.text)
          && bounds.sarajevo && !bounds.vienna && bounds.hasPath
          && bounds.outlineColor === bounds.homelandColor && bounds.dotColor === bounds.homelandColor,
          JSON.stringify({ ...habsburg, bounds }));
        await q.screenshot({ path: path.join(output, `act1-${tag}-austro-hungarian-administration.png`) });
        await goq(1923);
        o = await otto();
        check(tag, '1923 clears the Austria-Hungary legend entry and overlays',
          !o.shown && o.layer === 0 && await q.locator('.history-power-key[data-power="gw-300"], .history-flag[data-power="gw-300"]').count() === 0,
          JSON.stringify(o));
        await hide();
        await goq(1763);
        o = await otto();
        // Production 1763: the Ottoman drafts are pending and it holds no territory, so it has no
        // key row at all (author, 2026-12-10) and nothing is drawn.
        check(tag, '1763 production hides the pending Ottoman drafts (no Ottoman key row)', await otKey().count() === 0 && !o.shown && o.layer === 0, JSON.stringify(o));
        // The trigger and section checks run in the Lab, where the drafts show.
        await q.goto(`${base}/proto.html?theme=plate&year=1914&lab=1`);
        await q.locator('.mod-app.is-ready').waitFor(); await settled(q);
        await q.evaluate(() => window.__mod.history.ottoman.ready);
        await showKey();
        o = await otto();
        check(tag, `1914 Ottoman key (${phone ? 'tap' : 'hover'}) shows the Ottoman Administration section with Yemen entries`,
          o.shown && o.h2 === 'Ottoman Empire' && ['yemen-vilayet-direct', 'yemen-daan-highlands', 'aden-settlement'].every(id => o.entries.includes(id))
            && /Direct administration/.test(o.text) && /Autonomy/.test(o.text) && /Snapshot 1914-12-31/.test(o.text) && /Source: Kühn 2003/.test(o.text)
            && /Pending author review/.test(o.text) && /Boundary under review — no outline drawn/.test(o.text) && /1914-12-31/.test(o.aria), JSON.stringify({ ...o, text: o.text.slice(0, 200) }));
        check(tag, 'Lab 1914: the Aden Protectorate entry is not shown; Aden is a British reference point', !o.entries.includes('aden-protectorate') && /reference point, not Ottoman/.test(o.text), JSON.stringify(o.entries));
        check(tag, 'Lab 1914 draws no Ottoman Administration outline', o.units.length === 0, JSON.stringify(o.units));
        const sr = await q.locator('.history-power-key[data-power="gw-640"] .history-sr').textContent();
        check(tag, 'Ottoman key screen-reader text names the layer, snapshot date, line types and source', /Ottoman Administration preview for the 1914-12-31 snapshot/.test(sr) && /dashed line autonomy or suzerainty/.test(sr) && /source Research draft/.test(sr), sr);
        if (phone) {
          const fit = await q.evaluate(() => {
            const p = document.querySelector('.history-power-preview').getBoundingClientRect(), t = document.querySelector('.mod-timeline').getBoundingClientRect();
            const sheet = document.querySelector('.history-details');
            return { top: p.top, bottom: p.bottom, timelineTop: t.top, right: p.right, w: innerWidth, h: p.height, max: innerHeight * 0.23 + 1, sheet: !sheet.hidden };
          });
          check(tag, 'phone: the Ottoman list keeps the panel limits, clear of the timeline, no card sheet', fit.bottom <= fit.timelineTop && fit.right <= fit.w && fit.h <= fit.max && !fit.sheet, JSON.stringify(fit));
          const first = await q.evaluate(() => {
            const p = document.querySelector('.history-power-preview'), e = p.querySelector('.history-ottoman-entry');
            p.scrollTop = 0;
            const r = p.getBoundingClientRect(), n = e?.querySelector('.history-ottoman-name')?.getBoundingClientRect(), w = e?.querySelector('.history-ottoman-when')?.getBoundingClientRect();
            return { panelBottom: r.bottom, nameBottom: n?.bottom, whenBottom: w?.bottom };
          });
          check(tag, 'phone: the first Ottoman entry (name, type, snapshot, source) is in the first view of the list', first.whenBottom != null && first.whenBottom <= first.panelBottom, JSON.stringify(first));
          // A tap elsewhere (open sea) clears the section and layer.
          const sea = await q.evaluate(() => { const a = window.__mod, r = a.el.svgNode.getBoundingClientRect(); const [x, y] = a.transform.apply(a.projection([-28, -38])); return [r.x + x, r.y + y]; });
          await q.touchscreen.tap(...sea); await sleep(300);
          o = await otto();
          check(tag, 'phone: a tap elsewhere clears the Ottoman preview without residue', !o.shown && !o.panel && o.layer === 0, JSON.stringify(o));
        } else {
          await hide();
          // Keyboard focus shows it too.
          await otKey().focus(); await sleep(200);
          o = await otto();
          check(tag, '1914 keyboard focus on the Ottoman key shows the section', o.shown && o.entries.includes('yemen-vilayet-direct'), JSON.stringify(o.entries));
          await q.keyboard.press('Escape'); await sleep(250);
          o = await otto();
          check(tag, 'Escape on the focused Ottoman key clears section and layer', !o.shown && o.layer === 0, JSON.stringify(o));
          await q.evaluate(() => document.activeElement?.blur());
          // Pointer leave clears it.
          await showKey(); await away(); await sleep(500);
          o = await otto();
          check(tag, 'pointer leaving the Ottoman key clears section and layer', !o.shown && o.layer === 0, JSON.stringify(o));
        }
        // Non-Ottoman keys never show the layer.
        await showKey('gw-200');
        o = await otto();
        check(tag, '1914 UK key shows no Ottoman section or layer', o.panel && !o.shown && o.layer === 0, JSON.stringify(o));
        await hide();
        // Pinned in 1914, then 1923 (no Ottoman key): nothing left behind.
        await legendOpen();
        if (phone) await otKey().tap(); else await otKey().click();
        await away();
        await goq(1923);
        o = await otto();
        check(tag, 'year change 1914 → 1923 leaves no Ottoman section or layer', !o.shown && o.layer === 0, JSON.stringify(o));
        await hide();
        await goq(1763);
        await showKey();
        o = await otto();
        check(tag, 'Lab 1763: Ottoman section listed', o.shown && o.entries.includes('algiers-1763') && /Snapshot 1763/.test(o.text), JSON.stringify(o.entries));
        await hide();
        // Lab: candidate outlines (dashed for the autonomous / tributary units, solid for the empire) and locators.
        await q.goto(`${base}/proto.html?theme=plate&year=1763&lab=1`);
        await q.locator('.mod-app.is-ready').waitFor(); await settled(q);
        await q.evaluate(() => window.__mod.history.ottoman.ready);
        const five = ['clio-regency-of-algiers', 'clio-beylik-of-tunis', 'clio-karamanli-dynasty', 'clio-principality-of-moldavia', 'clio-principality-of-wallachia'];
        for (const year of [1763, 1826]) {
          if (year !== 1763) await goq(year);
          await showKey();
          o = await otto();
          check(tag, `Lab ${year}: dashed outlines for Algiers, Tunis, Tripoli, Moldavia, Wallachia; solid for the empire`,
            five.every(id => o.dashed.includes(id)) && o.solid.includes('clio-ottoman-empire') && !o.dashed.includes('clio-ottoman-empire')
              && /Lab candidate · pending author review/.test(o.text) && !o.units.some(u => /serbia|qasimids|imamate/.test(u)), JSON.stringify(o.units));
          {
            const na = await q.evaluate(y => ({
              rel: ['algiers', 'tunis', 'tripoli'].map(id => document.querySelector(`.history-ottoman-entry[data-entry="${id}-${y}"] .history-ottoman-rel`)?.textContent || ''),
              pending: [...document.querySelectorAll('.history-ottoman-pending')].map(n => `${n.dataset.entry}:${n.textContent}`),
            }), year);
            check(tag, `Lab ${year}: Algiers, Tunis, Tripoli read 'Local self-government · Nominal Ottoman suzerainty'; Tripoli's Saharan extent is tagged pending review`,
              na.rel.every(t => /^Local self-government · Nominal Ottoman suzerainty/.test(t)) && na.pending.length === 1 && na.pending[0].startsWith(`tripoli-${year}:`) && /pending review/.test(na.pending[0]), JSON.stringify(na));
          }
          const labList = await q.locator('.history-lab-ottoman-list li').count();
          if (!phone) check(tag, `Lab ${year}: the Lab lists the frame's Ottoman entries`, labList === o.entries.length && labList > 5, labList);
          await q.screenshot({ path: path.join(output, `act1-${tag}-ottoman-lab-${year}.png`) });
          if (year === 1763) {
            // Pinned 1763 list carried to 1826: only the new frame's outlines remain.
            if (phone) { /* the tap above pinned it */ } else await otKey().click();
            await away();
            await goq(1826);
            o = await otto();
            check(tag, 'Lab: pinned list carried 1763 → 1826 redraws only 1826 units', o.shown && o.entries.includes('egypt-1826') && o.units.includes('clio-muhammad-ali-dynasty:dashed') && !o.units.includes('clio-crimean-khanate:dashed'), JSON.stringify(o.units));
            await hide();
            await goq(1763);
            continue;
          }
          await hide();
          o = await otto();
          check(tag, `Lab ${year}: Escape leaves zero residue`, !o.shown && o.layer === 0, JSON.stringify(o));
        }
        await goq(1914);
        await showKey();
        o = await otto();
        check(tag, 'Lab 1914: Sana\'a and Aden location dots, no outlines, no-boundary note',
          o.units.length === 0 && o.dots.length === 2 && o.dots.some(t => /Sana'a/.test(t)) && o.dots.some(t => /Aden/.test(t)) && o.dots.some(t => /Administrative centre/.test(t)) && o.dots.some(t => /not a boundary/.test(t)) && o.dots.some(t => /Aden \(British\)/.test(t))
            && /No contemporaneous Yemen Vilayet boundary is available/.test(o.text), JSON.stringify(o.dots));
        await q.screenshot({ path: path.join(output, `act1-${tag}-ottoman-lab-1914.png`) });
        {
          // Dot labels stay on the map, clear of the Lab, the list and the legend.
          const clash = await q.evaluate(() => {
            const boxes = [...document.querySelectorAll('.history-lab, .history-power-preview, .mod-legend')].filter(n => !n.closest('[hidden]')).map(n => n.getBoundingClientRect());
            const svg = document.querySelector('.mod-map').getBoundingClientRect();
            return [...document.querySelectorAll('.history-ottoman-locator text')].map(t => t.getBoundingClientRect())
              .filter(r => r.left < svg.left || r.right > svg.right || boxes.some(b => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top)).length;
          });
          check(tag, 'Lab 1914: location dot labels clear of the Lab, the list and the legend', clash === 0, clash);
        }
        if (phone) {
          // A tap on the map closes the list without the same tap pressing a Lab button that the
          // closing unfolds (ghost click): the year stays and no Lab preview starts.
          const spot = await q.evaluate(() => {
            const lab = document.querySelector('.history-lab').getBoundingClientRect(), list = document.querySelector('.history-power-preview').getBoundingClientRect();
            const legend = document.querySelector('.mod-legend').getBoundingClientRect();
            for (let y = list.bottom + 4; y < legend.top - 4; y += 6) for (const x of [40, 80, 140, 200, 260, 300, 350]) {
              const e = document.elementFromPoint(x, y);
              if (e && e.matches('.mod-sphere, .mod-graticule') && !(y >= lab.top - 8 && y <= lab.bottom + 8) && y > 340) return [x, y];   // open sea, where the unfolded Lab will be
            }
            return null;
          });
          if (spot) await q.touchscreen.tap(...spot);
          await sleep(600);
          const g = await q.evaluate(() => ({ year: window.__mod.state.year, hidden: document.querySelector('.history-power-preview').hidden, on: document.querySelectorAll('.history-lab-buttons button.is-on').length, layer: document.querySelectorAll('.history-ottoman-admin > *').length }));
          check(tag, 'phone Lab: a map tap closes the Ottoman list without a ghost click on the Lab', !!spot && g.year === 1914 && g.hidden && g.on === 0 && g.layer === 0, JSON.stringify({ spot, ...g }));
          await showKey();
        }
        await goq(1945);
        o = await otto();
        check(tag, 'Lab: year change away from 1914 leaves zero residue', !o.shown && o.layer === 0, JSON.stringify(o));
        await goq(1763);
        await showKey('gw-220');
        o = await otto();
        check(tag, 'Lab 1763: France key shows no Ottoman section or layer', o.panel && !o.shown && o.layer === 0, JSON.stringify(o));
        await hide();
        // Act change clears it.
        await showKey();
        await q.evaluate(() => window.__mod.setAct(2)); await sleep(400);
        o = await otto();
        check(tag, 'Lab: act change leaves zero Ottoman residue', !o.shown && o.layer === 0, JSON.stringify(o));
        check(tag, 'no page errors in the Ottoman Administration checks', qe.length === 0, qe.join(' | '));
        await q.close();
      }
      await reg.close();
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
