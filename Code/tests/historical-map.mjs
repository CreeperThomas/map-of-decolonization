// The fixtures exercise the browser loader without adding any historical claims.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const base = option('--base', 'http://127.0.0.1:5173');
const output = option('--out', 'tests/out');
const source = { label: 'Synthetic geometry for interface testing' };

function rectangle(id, name, status, administeringPower, west, south, east, north, properties = {}) {
  return {
    type: 'Feature',
    properties: { id, name, status, administeringPower, ...properties },
    geometry: { type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] },
  };
}

const territories1960 = [
  rectangle('demo-a', 'Test Coast', 'colony', 'example', -15, 3, -5, 15, {
    label: [-10, 9], regionId: 'west-africa', source: { label: 'Synthetic territory note' },
  }),
  rectangle('demo-b', 'Test Interior', 'independent', null, -5, 3, 15, 15),
  rectangle('demo-c', 'Test Islands', 'unknown', null, -28, 12, -27.6, 12.4),
];
const territories1975 = [rectangle('demo-b', 'Test Interior', 'independent', null, -10, 3, 15, 15)];
const frame = (year, features) => ({ type: 'FeatureCollection', snapshotDate: `${year}-12-31`, source, features });
// Phone folds the legend (and its "Find a territory" picker) by default: one tap opens it.
async function openLegend(page) {
  const toggle = page.locator('.mod-legend-toggle');
  if (await toggle.isVisible() && (await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: process.env.CHROME_ARGS?.split('|') || [] });
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const tag = viewport.width < 640 ? 'phone' : 'desktop';
    const context = await browser.newContext({ viewport, hasTouch: tag === 'phone', isMobile: tag === 'phone' });
    try {
      const review = await context.newPage();
      await review.goto(`${base}/proto.html?theme=plate&year=1960`);
      await review.locator('.mod-app[data-history="ready"]').waitFor();
      assert.equal(await review.locator('.history-territory').count(), 164);
      assert.equal(await review.locator('.history-picker option').count(), 165);
      // No "Source preview" stamp (author, 2026-12-10); the corner note credits source and licence.
      assert.equal(await review.getByText('Source preview', { exact: true }).isVisible(), false);
      assert.match(await review.locator('.mod-scene-note').textContent(), /^Map: CShapes 2.1.*CC BY-NC-SA 4.0/s);
      assert.match(await review.locator('.history-date').textContent(), /31 December 1960/);
      await review.waitForFunction(() => document.querySelector('.history-frame').style.opacity === '1');
      await review.screenshot({ path: path.join(output, `plate-${tag}-1960-review.png`) });
      if (tag === 'desktop') {
        const egypt = review.locator('.history-territory[aria-label="Egypt"]');
        const previewCard = review.getByRole('region', { name: 'Territory details' });
        await review.keyboard.press('Tab');
        await egypt.focus();
        await review.keyboard.press('Enter');
        await previewCard.waitFor();
        await review.waitForFunction(() => window.__mod.state.view === 'region' && !window.__mod.state.flying);
        await review.keyboard.press('Escape');
        assert.equal(await previewCard.isVisible(), false);
        const focus = await egypt.evaluate(node => {
          const style = getComputedStyle(node);
          return {
            active: document.activeElement === node,
            visible: node.matches(':focus-visible'),
            outline: style.outlineStyle,
            stroke: Number.parseFloat(style.strokeWidth),
            vectorEffect: style.vectorEffect,
          };
        });
        assert.equal(focus.active, true);
        assert.equal(focus.visible, true);
        assert.equal(focus.outline, 'none', 'Keyboard focus must not draw a rectangular SVG bounding box');
        assert.ok(focus.stroke >= 2, 'Keyboard focus must highlight the territory boundary');
        assert.equal(focus.vectorEffect, 'non-scaling-stroke');
        await review.screenshot({ path: path.join(output, 'plate-desktop-1960-egypt-focus.png') });
        await review.getByRole('button', { name: 'Back to world' }).click();
        await review.waitForFunction(() => window.__mod.state.view === 'world' && !window.__mod.state.flying);
      }
      await openLegend(review);
      await review.getByLabel('Find a territory').selectOption({ label: 'Algeria' });
      const previewDetails = review.getByRole('region', { name: 'Territory details' });
      // Simplified card (2026-12-10): date, name, standing, colonial power, settler note.
      assert.match(await previewDetails.innerText(), /Algeria.*Colony.*Colonial power · France.*Settler colony/s);
      assert.doesNotMatch(await previewDetails.innerText(), /CShapes|for review|not yet checked/);
      await review.waitForFunction(() => !!window.__mod.state.regionId && !window.__mod.state.flying);
      await review.screenshot({ path: path.join(output, `plate-${tag}-1960-territory.png`) });
      await review.close();

      await context.route('**/data/act1-frames.json', route => route.fulfill({ json: {
        powers: [{ id: 'example', name: 'Test Administration', core: true, color: '#b97b65', home: '#8a4f3c' }],
        frames: { 1960: 'test-1960.geojson', 1975: 'test-1975.geojson', 1991: 'test-broken.geojson' },
      } }));
      await context.route('**/data/test-1960.geojson', route => route.fulfill({ json: frame(1960, territories1960) }));
      await context.route('**/data/test-1975.geojson', route => route.fulfill({ json: frame(1975, territories1975) }));
      await context.route('**/data/test-broken.geojson', route => route.fulfill({ status: 404 }));
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error)));
      await page.goto(`${base}/proto.html?theme=plate&year=1960`);
      await page.locator('.mod-app[data-history="ready"]').waitFor();
      const select = page.getByLabel('Find a territory');
      assert.equal(await select.locator('option').count(), 4);
      assert.equal(await page.locator('.history-territory[data-id="demo-a"]').getAttribute('fill'), '#b97b65');
      // The modern land mask stays as a neutral "no record" base under the source frame
      // (so source gaps never read as sea); it must not carry demo colours or clicks.
      const landBase = await page.evaluate(() => {
        const node = document.querySelector('.layer-land .country[data-id="KEN"]');
        const style = getComputedStyle(node);
        return { fill: style.fill, events: getComputedStyle(node.parentNode).pointerEvents };
      });
      assert.equal(landBase.fill, 'rgb(220, 215, 201)', 'Base land must be the neutral no-record colour, not demo data');
      assert.equal(landBase.events, 'none');
      assert.match(await page.locator('.mod-scene-note').textContent(), /Map: Synthetic geometry/);
      // One plain square per core power that holds territories (author, 2026-12-10): its pale colour.
      const key = await page.evaluate(() => {
        const svg = document.querySelector('.history-row-power[data-power="example"] svg');
        return {
          note: document.querySelector('.history-key-note')?.textContent || '',
          row: document.querySelector('.history-row-power[data-power="example"]')?.textContent || '',
          fills: [...svg.querySelectorAll('rect')].map(r => r.getAttribute('fill')),
          square: svg.classList.contains('is-square') && svg.getAttribute('preserveAspectRatio') === 'none',
        };
      });
      assert.match(key.note, /homeland dark.*territories pale/);
      assert.match(key.row, /Test Administration/);
      assert.deepEqual(key.fills, ['#b97b65']);
      assert.equal(key.square, true);
      // Contract C1: 'history-frame' once per settled year, for the current year only.
      await page.evaluate(() => {
        window.__hf = [];
        window.__mod.listeners.push(e => { if (e.type === 'history-frame') window.__hf.push({ year: e.year, state: e.state, now: window.__mod.state.year }); });
      });
      assert.equal(await page.evaluate(() => window.__mod.history.isSettled()), true);
      await page.screenshot({ path: path.join(output, `plate-${tag}-history-world.png`) });

      const details = page.getByRole('region', { name: 'Territory details' });
      await openLegend(page);
      await select.selectOption('demo-c');
      assert.match(await details.innerText(), /Test Islands.*Status unclear in the source/s);
      await page.getByRole('button', { name: 'Close territory details' }).click();
      const location = await page.evaluate(() => {
        const app = window.__mod;
        const [x, y] = app.transform.apply(app.projection([-11, 10]));
        const box = app.el.stage.getBoundingClientRect();
        return [x + box.left, y + box.top];
      });
      if (tag === 'phone') await page.touchscreen.tap(...location);
      else await page.mouse.click(...location);
      await details.waitFor();
      await page.waitForFunction(() => window.__mod.state.regionId === 'west-africa' && !window.__mod.state.flying);
      assert.match(await details.innerText(), /Map date · 31 December 1960.*Test Coast.*Colony.*Colonial power · Test Administration/si);
      await page.screenshot({ path: path.join(output, `plate-${tag}-history-details.png`) });
      await page.getByRole('button', { name: 'Close territory details' }).click();
      assert.equal(await details.isVisible(), false);
      assert.equal(await page.evaluate(() => window.__mod.state.regionId), 'west-africa');
      await page.getByRole('button', { name: 'Back to world' }).click();
      await page.waitForFunction(() => window.__mod.state.view === 'world' && !window.__mod.state.flying);

      await page.evaluate(() => window.__mod.setYear(1975));
      await page.waitForFunction(() => document.querySelector('.history-date')?.textContent.includes('1975-12-31'));
      await page.waitForFunction(() => document.querySelectorAll('.history-shapes .history-frame').length === 1);
      assert.equal(await page.locator('.history-territory').count(), 1);
      await page.waitForFunction(() => window.__mod.history.isSettled());
      await page.evaluate(() => window.__mod.setYear(1991));
      await page.locator('.mod-app[data-history="unavailable"]').waitFor();
      await page.waitForTimeout(80);
      assert.deepEqual(await page.evaluate(() => window.__hf), [
        { year: 1975, state: 'ready', now: 1975 }, { year: 1991, state: 'unavailable', now: 1991 },
      ]);
      assert.match(await page.locator('.mod-legend').innerText(), /Historical map unavailable for 1991/);
      await page.getByRole('button', { name: /Trade Dependence/ }).click();
      assert.equal(await page.locator('.mod-app').getAttribute('data-history'), null);
      assert.equal(await page.locator('.layer-land').isVisible(), true);
      assert.match(await page.locator('.mod-legend').innerText(), /No data/i);
      assert.deepEqual(errors, []);
      console.log(`Historical map [${tag}] PASS`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
