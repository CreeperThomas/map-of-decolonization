// ─────────────────────────────────────────────────────────────────────────────
// Style 3 · Theatre View
// A quiet, desaturated steel world; one decisive dolly into the clicked region;
// detail (outline, fine grid, labels, numbered markers) resolves only after landing.
// Camera:  theme.camera + onFlyStart/onFlyEnd (targeting frame, vignette, staged reveal)
// Card:    renderCard + onCardPosition + .mod-card CSS (HUD panel, corner brackets, elbow)
// Map:     palette/fill + defs + decorate + recolor() (muted at world, vivid on landing)
// ─────────────────────────────────────────────────────────────────────────────
const d3 = window.d3;
const topojson = window.topojson;

// ── colour system ────────────────────────────────────────────────────────────
const STEEL = '#48545f';          // what world-scale colours are pulled toward
const MUTE = 0.5;                 // how far (0..1) colours are muted at world scale
const RAMP = d3.interpolateRgbBasis(['#4e8c9a', '#2d7891', '#5fb0ae', '#d9c46a', '#f08a3c', '#ff5a36']);
const PALETTE = {
  admin: { A: '#e0714f', B: '#4d93dc', C: '#4fb38c', D: '#e2ae3a', E: '#a585e0' },
  home: { A: '#c45a3b', B: '#3a7bc2', C: '#3c9774', D: '#c5952a', E: '#8a6cc6' },
  other: '#76828d',
  independent: '#c3cdd5',
  trade: t => RAMP(Math.max(0, Math.min(1, t))),
  zero: '#a39d90',          // neutral warm grey: "none", not an extreme
  nodata: 'url(#th-nodata)',
  na: '#1b2229',
};
const muteFn = d3.interpolateRgb;

function vividFor(st, act) {
  const P = PALETTE;
  if (act === 1) {
    if (st.kind === 'home') return P.home[st.power];
    if (st.kind === 'colony') return P.admin[st.power];
    if (st.kind === 'other') return P.other;
    return P.independent;
  }
  if (st.kind === 'share') return P.trade(st.value);
  if (st.kind === 'zero') return P.zero;
  if (st.kind === 'nodata') return P.nodata;
  return P.na;
}
function mutedFor(st, act) {
  const v = vividFor(st, act);
  if (v.startsWith('url') || (act === 2 && st.kind === 'na')) return v;
  // keep the light/dark relationship (independent stays light) but pull hue to steel
  const amt = (act === 1 && st.kind === 'independent') ? 0.48 : (st.kind === 'zero' ? 0.3 : MUTE);
  return muteFn(v, STEEL)(amt);
}

const KIND_GROUP = {
  independence: 'star', revolution: 'star',
  negotiation: 'square', conference: 'square', council: 'square', debate: 'square', resolution: 'square', vote: 'square',
  protest: 'tri', conflict: 'tri', partition: 'tri', dissolution: 'tri',
  settler: 'hex',
};
const GLYPH = {
  // crisp original geometric glyphs, centred on 0,0, ~10px radius
  star: 'M0,-8 L8,0 L0,8 L-8,0 Z',
  square: 'M-6,-6 H6 V6 H-6 Z',
  tri: 'M0,-8 L7.5,6 H-7.5 Z',
  hex: 'M-4,-7 H4 L8,0 L4,7 H-4 L-8,0 Z',
};
const KIND_NAME = { star: 'Independence / revolution', square: 'Negotiation / vote', tri: 'Protest / conflict', hex: 'Settler-colonial' };

// screen-px nudges for world-scale region labels so they never sit on an event dot
const REGION_NUDGE = {
  'west-africa': [28, -14], caribbean: [-72, 22], oceania: [0, 20], 'north-america': [0, 18], europe: [34, -6],
  'east-africa': [70, 20], 'central-southern-africa': [-20, 34], 'south-asia': [0, 18],
  'southeast-asia': [0, -18], 'north-africa-west-asia': [0, 6], 'south-america': [6, 34],
};

const fmtLat = v => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'N' : 'S'}`;
const fmtLon = v => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'E' : 'W'}`;
const pad2 = n => String(n).padStart(2, '0');

// ── module state (one app per page) ─────────────────────────────────────────
let lastPtr = null;           // last pointerdown on the stage (screen px)
let landedRegion = null;      // region whose landing reveal has run
let ui = {};                  // extra DOM nodes
let regionIndex = new Map();  // event id → { i, n }
let arriveTimer = null;       // starts the reveal during the last third of the dolly

function regionFrame(app) {
  const ins = app.insets('regionInsets');
  return { x: ins.left, y: ins.top, w: app.width - ins.left - ins.right, h: app.height - ins.top - ins.bottom };
}

function recolor(ctx) {
  const app = ctx.app; const s = app.state;
  const focus = s.view === 'region' && landedRegion === s.regionId ? s.regionId : null;
  app.landSel.each(function (d) {
    const st = d.status; if (!st) return;
    const vivid = focus && d.region === focus;
    const f = vivid ? vividFor(st, s.act) : mutedFor(st, s.act);
    if (this.style.fill !== f) this.style.fill = f;
  });
  app.settlerSel.classed('is-vivid', d => !!focus && d.region === focus);
  tintLegend(app, !!focus);
}

// Legend swatches show the tones you actually see: muted at world scale, full in focus.
function tintLegend(app, focused) {
  const L = app.el.legend; if (!L) return;
  const act = app.state.act;
  const tone = st => (focused ? vividFor(st, act) : mutedFor(st, act));
  L.dataset.thTone = focused ? 'focus' : 'world';
  L.querySelectorAll('.lg-row').forEach(li => {
    if (li.classList.contains('lg-settler') || li.classList.contains('lg-nodata')) return;
    let st;
    if (act === 1) st = li.dataset.power ? { kind: 'colony', power: li.dataset.power } : li.classList.contains('lg-independent') ? { kind: 'independent' } : { kind: 'other' };
    else st = li.classList.contains('lg-zero') ? { kind: 'zero' } : { kind: 'na' };
    const r = li.querySelector('svg rect'); if (r) r.style.fill = tone(st);
  });
  const bar = L.querySelector('.lg-ramp-bar');
  if (bar) bar.style.background = `linear-gradient(90deg,${d3.range(0, 1.0001, 0.1).map(t => `${tone({ kind: 'share', value: t })} ${Math.round(t * 100)}%`).join(',')})`;
  L.querySelectorAll('pattern[id^="pat-settler-legend"]').forEach(p => p.setAttribute('patternTransform', 'scale(1.3)'));
}

// Settler hatch stays the same on-screen density at every zoom (stepped in half-octaves).
let settlerQ = 0;
function settlerScale(app, k) {
  const q = Math.pow(2, Math.round(Math.log2(Math.max(1, k)) * 2) / 2);
  if (q === settlerQ) return;
  settlerQ = q;
  const pat = app.defs.select('#pat-settler');
  if (!pat.empty()) pat.attr('patternTransform', `scale(${(1 / q).toFixed(4)})`);
}

// Marker labels live in their own layer under all glyphs, so a plate never covers a glyph.
function syncLabels(app) {
  if (!ui.labelSel) return;
  const s = app.state;
  ui.labelSel.classed('is-local', d => !!s.regionId && d.regionId === s.regionId)
    .classed('is-active', d => d.id === s.cardId);
  if (ui.list) ui.list.querySelectorAll('.th-chip').forEach(b => b.classList.toggle('is-active', b.dataset.id === s.cardId));
}

// Greedy label placement for local markers (screen space, max a handful).
function placeLabels(ctx) {
  const app = ctx.app; const s = app.state;
  if (!s.regionId) return;
  const t = app.transform || d3.zoomIdentity;
  syncLabels(app);
  const local = ui.labelSel.filter(d => d.regionId === s.regionId);
  const items = [];
  local.each(function (d) { if (d.xy) items.push({ d, node: this, x: t.applyX(d.xy[0]), y: t.applyY(d.xy[1]) }); });
  const W = app.width, H = app.height;
  const placed = items.map(it => ({ x0: it.x - 13, y0: it.y - 13, x1: it.x + 13, y1: it.y + 13 }));
  const overlap = (r) => placed.reduce((acc, p) => acc + Math.max(0, Math.min(r.x1, p.x1) - Math.max(r.x0, p.x0)) * Math.max(0, Math.min(r.y1, p.y1) - Math.max(r.y0, p.y0)), 0);
  const narrow = app.root.classList.contains('is-narrow');
  const LH = narrow ? 22 : 30;
  // country labels in view act as soft obstacles; any still covered get hidden
  const clabs = [];
  app.labelSel.filter(d => d.kind === 'country').each(function (d) {
    const on = this.classList.contains('in-region') && this.classList.contains('is-big-enough') && d.xy;
    if (!on) { this.classList.remove('th-covered'); return; }
    if (!d._bb) { try { const b = this.querySelector('text').getBBox(); if (b.width) d._bb = { x: b.x, y: b.y, w: b.width, h: b.height }; } catch (_) { /* */ } }
    const b = d._bb || { x: -d.text.length * 4, y: -9, w: d.text.length * 8, h: 12 };
    const x = t.applyX(d.xy[0]), y = t.applyY(d.xy[1]);
    clabs.push({ node: this, x0: x + b.x, y0: y + b.y, x1: x + b.x + b.w, y1: y + b.y + b.h });
  });
  const ov = (a, p) => Math.max(0, Math.min(a.x1, p.x1) - Math.max(a.x0, p.x0)) * Math.max(0, Math.min(a.y1, p.y1) - Math.max(a.y0, p.y0));
  const softCost = r => clabs.reduce((acc, c) => acc + ov(r, c), 0) * 0.35;
  const plates = [];
  for (const it of items) {
    const w = (narrow ? 30 : it.d._lw) || 140;
    const cands = [
      [18, -LH / 2], [-18 - w, -LH / 2], [12, -LH - 14], [12, 14], [-12 - w, -LH - 14], [-12 - w, 14],
      [-w / 2, -LH - 20], [-w / 2, 20], [18, -LH - 34], [18, 34], [-18 - w, -LH - 34], [-18 - w, 34],
    ];
    let best = null;
    for (const [dx, dy] of cands) {
      const r = { x0: it.x + dx, y0: it.y + dy, x1: it.x + dx + w, y1: it.y + dy + LH };
      const out = Math.max(0, 6 - r.x0) + Math.max(0, r.x1 - (W - 6)) + Math.max(0, 6 - r.y0) + Math.max(0, r.y1 - (H - 6));
      const cost = overlap(r) + softCost(r) + out * 400;
      if (!best || cost < best[3]) best = [dx, dy, r, cost];
      if (cost === 0) break;
    }
    d3.select(it.node).selectAll('.th-mk-plate').attr('width', w);
    const [dx, dy, r] = best;
    placed.push(r); plates.push(r);
    const g = d3.select(it.node).attr('transform', `translate(${it.x},${it.y})`);
    g.select('.th-mk-label').attr('transform', `translate(${dx},${dy})`);
    // leader: from glyph edge to nearest point of the plate
    const nx = Math.max(dx, Math.min(dx + w, 0)), ny = Math.max(dy, Math.min(dy + LH, 0));
    const len = Math.hypot(nx, ny) || 1;
    const sx = nx / len * 11, sy = ny / len * 11;
    g.select('.th-mk-leader').attr('x1', sx).attr('y1', sy).attr('x2', nx).attr('y2', ny)
      .style('display', len < 14 ? 'none' : null);
  }
  clabs.forEach(c => c.node.classList.toggle('th-covered', plates.some(p => ov(p, c) > 4)));
}

// Coordinate ticks along the landed frame (screen space), desktop only.
function drawTicks(ctx) {
  const app = ctx.app; const s = app.state;
  const g = app.layers.overlayCustom.select('.th-ticks');
  if (s.view !== 'region' || app.root.classList.contains('is-narrow')) { g.selectAll('*').remove(); return; }
  const t = app.transform || d3.zoomIdentity;
  const F = regionFrame(app);
  const inv = (x, y) => app.projection.invert([t.invertX(x), t.invertY(y)]);
  const tl = inv(F.x, F.y), br = inv(F.x + F.w, F.y + F.h);
  if (!tl || !br) return;
  const span = Math.max(Math.abs(br[0] - tl[0]), 1);
  const step = span > 60 ? 10 : span > 25 ? 5 : 2;
  const lons = d3.range(Math.ceil(tl[0] / step) * step, br[0], step);
  const lats = d3.range(Math.ceil(br[1] / step) * step, tl[1], step);
  const midLat = (tl[1] + br[1]) / 2, midLon = (tl[0] + br[0]) / 2;
  const lonPts = lons.map(lon => { const p = app.projection([lon, midLat]); return { v: lon, x: t.applyX(p[0]) }; })
    .filter(p => p.x > F.x + 30 && p.x < F.x + F.w - 30);
  const latPts = lats.map(lat => { const p = app.projection([midLon, lat]); return { v: lat, y: t.applyY(p[1]) }; })
    .filter(p => p.y > F.y + 20 && p.y < F.y + F.h - 20);
  g.selectAll('g.th-tick-lon').data(lonPts, d => d.v).join(en => {
    const e = en.append('g').attr('class', 'th-tick th-tick-lon');
    e.append('line').attr('y1', 0).attr('y2', 6);
    e.append('text').attr('y', -5);
    return e;
  }).attr('transform', d => `translate(${d.x},${F.y})`).select('text').text(d => fmtLon(d.v).replace('.0', ''));
  g.selectAll('g.th-tick-lat').data(latPts, d => d.v).join(en => {
    const e = en.append('g').attr('class', 'th-tick th-tick-lat');
    e.append('line').attr('x1', -6).attr('x2', 0);
    e.append('text').attr('x', 6);
    return e;
  }).attr('transform', d => `translate(${F.x + F.w},${d.y})`).select('text').text(d => fmtLat(d.v).replace('.0', ''));
}

function setFrame(el, r) {
  el.style.left = `${r.x}px`; el.style.top = `${r.y}px`; el.style.width = `${r.w}px`; el.style.height = `${r.h}px`;
}

function land(ctx) {
  const app = ctx.app; const s = app.state;
  landedRegion = s.regionId;
  recolor(ctx);
  placeLabels(ctx);
  drawTicks(ctx);
  // frame settles on the region frame, brackets stay as quiet viewfinder
  const F = regionFrame(app);
  ui.frame.getAnimations().forEach(a => a.cancel());
  setFrame(ui.frame, F);
  ui.frame.classList.remove('is-flying-in', 'is-flying-out');
  ui.frame.classList.add('is-landed');
  const r = app.regionById.get(s.regionId);
  const n = r ? app.events.filter(e => e.regionId === r.id).length : 0;
  ui.count.textContent = n ? `${n} event${n > 1 ? 's' : ''} in view` : '';
  ui.readout.querySelector('.th-ro-name').textContent = r ? r.name : '';
  fillList(app);
}

// Phone: compact numbered list under the banner (plates there are index-only)
function fillList(app) {
  if (!ui.list) return;
  const s = app.state;
  const evs = s.view === 'region' ? app.events.filter(e => e.regionId === s.regionId) : [];
  if (ui.list.dataset.region === (s.regionId || '') && ui.list.childElementCount === evs.length) return;
  ui.list.dataset.region = s.regionId || '';
  ui.list.innerHTML = evs.map(e => `<button type="button" class="th-chip" data-id="${e.id}"><b>${pad2(regionIndex.get(e.id)?.i || 1)}</b><span>${e.short.replace(/[<>&]/g, '')}</span></button>`).join('');
}

export default {
  id: 'theatre',
  name: 'Theatre View',
  tagline: 'Clean open world, decisive push-in, detail that only resolves after landing.',

  palette: PALETTE,
  fill: (c, st, act) => mutedFor(st, act),

  worldInsets: (w, h, narrow) => narrow ? { top: 120, right: -34, bottom: 200, left: -34 } : { top: 70, right: 24, bottom: 120, left: 24 },
  regionInsets: (w, h, narrow) => narrow ? { top: 226, right: 18, bottom: 168, left: 18 } : { top: 156, right: 70, bottom: 138, left: 70 },
  cardInsets: (w, h, narrow) => narrow ? { top: 60, right: 8, bottom: 8, left: 8 } : { top: 150, right: 20, bottom: 132, left: 20 },

  camera: {
    duration: 1050,
    backDuration: 880,
    ease: d3.easePolyInOut.exponent(3),
    rho: 0.55,          // straighter dolly: little pull-back, mostly a push straight in
    maxScale: 9,
    clickBias: 0.3,
    cardPanDuration: 420,
  },
  card: { connector: 'elbow', gap: 46, sides: ['right', 'left', 'bottom', 'top'], sheetMaxRatio: 0.5 },
  labels: { countries: true, regions: true, minArea: 5 },
  text: {
    worldHint: 'Select a region or an event point to push in',
    regionHint: 'Select a numbered marker to open its event',
    emptyRegionHint: 'No demo events in this region',
    back: 'Back to world',
    sceneNote: 'Demo data · every year shows the same 1960 demo layer',
    finale: 'Is it over?',
  },

  defs(defs) {
    defs.select('#pat-settler').remove();
    defs.select('#pat-nodata').remove();
    defs.append('pattern').attr('id', 'pat-settler').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 3).attr('height', 3).attr('patternTransform', 'rotate(0)')
      .html('<rect class="th-settler-bg" width="3" height="3" fill="transparent"></rect><rect class="pat-settler-line" x="0" y="0" width="3" height="0.8"></rect><rect class="pat-settler-dot" x="0" y="1.5" width="0.8" height="0.8"></rect>');
    defs.append('pattern').attr('id', 'th-nodata').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 3).attr('height', 3).attr('patternTransform', 'rotate(45)')
      .html('<rect width="3" height="3" class="pat-nodata-bg"></rect><rect width="0.9" height="3" class="pat-nodata-line"></rect>');
    // keep the engine's legend copy logic working (it looks for #pat-nodata)
    defs.append('pattern').attr('id', 'pat-nodata').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 5).attr('height', 5).attr('patternTransform', 'rotate(45)')
      .html('<rect width="5" height="5" class="pat-nodata-bg"></rect><rect width="1.5" height="5" class="pat-nodata-line"></rect>');
    const g = defs.append('radialGradient').attr('id', 'th-ocean').attr('cx', '50%').attr('cy', '46%').attr('r', '62%');
    g.append('stop').attr('offset', '0%').attr('stop-color', '#1a2630');
    g.append('stop').attr('offset', '100%').attr('stop-color', '#0f171e');
  },

  decorate(ctx) {
    const { app, layers, path, topo } = ctx;
    // fine coordinate grid that fades in after landing
    layers.custom.append('path').attr('class', 'th-finegrid')
      .attr('d', path(d3.geoGraticule().step([2.5, 2.5]).extentMajor([[-180, -80], [180, 80]])()));
    // dissolved region outlines (traced on landing)
    const ids = new Map(app.regions.map(r => [r.id, new Set(r.countries.map(c => c.id))]));
    const geoms = topo.objects.countries.geometries;
    const merged = new Map(app.regions.map(r => [r.id, path(topojson.merge(topo, geoms.filter(g => ids.get(r.id).has(g.properties.id))))]));
    layers.custom.selectAll('path.th-outline-case').data(app.regions).join('path')
      .attr('class', 'th-outline th-outline-case').attr('data-region', r => r.id).attr('pathLength', 1)
      .attr('d', r => merged.get(r.id));
    layers.custom.selectAll('path.th-outline-line').data(app.regions).join('path')
      .attr('class', 'th-outline th-outline-line').attr('data-region', r => r.id).attr('pathLength', 1)
      .attr('d', r => merged.get(r.id));
  },

  mount(ctx) {
    const { app, root } = ctx;
    // per-region hover rules (outline + label wake up on hover at world)
    const css = app.regions.map(r => `.mod-app[data-view="world"][data-hover="${r.id}"] .th-outline[data-region="${r.id}"]{opacity:.55;stroke-dashoffset:0}` +
      `.mod-app[data-view="world"][data-hover="${r.id}"] .label-region[data-region="${r.id}"] text{fill:#fff}` + `.mod-app[data-view="world"][data-hover="${r.id}"] .label-region[data-region="${r.id}"] .th-rtag{stroke:#8fe6f2;fill:rgba(12,30,38,.9)}` +
      `.mod-app[data-region="${r.id}"] .th-outline[data-region="${r.id}"]{opacity:.9}` +
      `.mod-app:is(.is-landed, .th-arriving)[data-region="${r.id}"] .th-outline[data-region="${r.id}"]{stroke-dashoffset:0;transition:stroke-dashoffset 1.1s cubic-bezier(.4,0,.2,1),opacity .3s}`).join('\n');
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    // motion layers
    const stage = app.el.stage;
    ui.vignette = Object.assign(document.createElement('div'), { className: 'th-vignette' });
    ui.frame = Object.assign(document.createElement('div'), { className: 'th-frame' });
    ui.frame.innerHTML = '<i class="th-br tl"></i><i class="th-br tr"></i><i class="th-br bl"></i><i class="th-br br"></i><i class="th-cross"></i>';
    ui.readout = Object.assign(document.createElement('div'), { className: 'th-readout' });
    ui.readout.innerHTML = '<span class="th-ro-tag">Target</span><span class="th-ro-name"></span><span class="th-ro-pos"></span><span class="th-ro-k">×1.0</span>';
    ui.frame.appendChild(ui.readout);
    stage.insertAdjacentHTML('beforeend', '<div class="th-scrim th-scrim-top"></div><div class="th-scrim th-scrim-bottom"></div>');
    stage.appendChild(ui.vignette);
    stage.appendChild(ui.frame);
    // event count line in the region banner
    ui.count = Object.assign(document.createElement('div'), { className: 'th-count' });
    app.el.banner.appendChild(ui.count);
    ui.list = Object.assign(document.createElement('div'), { className: 'th-list' });
    app.el.banner.appendChild(ui.list);
    ui.list.addEventListener('click', e => {
      const b = e.target.closest('.th-chip'); if (!b) return;
      e.stopPropagation(); app.onMarkerClick(app.eventById.get(b.dataset.id));
    });
    // marker end of the connector
    const c = app.el.connector;
    c.querySelector('.mod-connector-path').setAttribute('pathLength', 100);
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    ring.setAttribute('class', 'th-conn-ring'); ring.setAttribute('width', 26); ring.setAttribute('height', 26);
    c.appendChild(ring); ui.ring = ring;
    // ticks group
    app.layers.overlayCustom.append('g').attr('class', 'th-ticks');
    // brand mark
    const brand = document.createElement('div'); brand.className = 'th-brand';
    brand.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 6l4 4-4 4-4-4z" fill="currentColor"/></svg>';
    root.querySelector('.mod-header').prepend(brand);
    root.querySelector('.mod-back-icon').innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 5v6M5 8h6" stroke="currentColor" stroke-width="1.5" transform="rotate(45 8 8)"/></svg>';
    root.querySelector('.mod-finale').insertAdjacentHTML('afterbegin', '<div class="th-fin-frame"><i class="th-br tl"></i><i class="th-br tr"></i><i class="th-br bl"></i><i class="th-br br"></i></div><div class="th-fin-kicker">End of Act I · Formal Independence</div>');
    root.querySelector('.mod-finale').insertAdjacentHTML('beforeend', '<div class="th-fin-sub">Rewinding to 1960 · Act II · Trade Dependence</div>');

    root.addEventListener('pointerdown', e => {
      const r = stage.getBoundingClientRect();
      lastPtr = { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() };
    }, true);
    app.labelSel.filter(d => d.kind === 'region' && REGION_NUDGE[d.id]).select('text')
      .attr('dx', d => REGION_NUDGE[d.id][0]).attr('dy', d => REGION_NUDGE[d.id][1]);
    // region labels sit on small dark tags: legible over light land, sea or settler hatch
    const tagLabels = () => app.labelSel.filter(d => d.kind === 'region').each(function () {
      const g = d3.select(this); const tx = g.select('text');
      let b; try { b = tx.node().getBBox(); } catch (_) { return; }
      if (!b || !b.width) return;
      const r = g.select('rect.th-rtag').empty() ? g.insert('rect', 'text').attr('class', 'th-rtag') : g.select('rect.th-rtag');
      r.attr('x', b.x - 6).attr('y', b.y - 2).attr('width', b.width + 12).attr('height', b.height + 4);
    });
    tagLabels(); requestAnimationFrame(tagLabels);
    recolor(ctx);
    settlerScale(app, 1);
  },

  renderMarker(sel, ctx) {
    // event index within its region (01 / 03 …)
    regionIndex = new Map();
    const byRegion = d3.group(ctx.events, e => e.regionId);
    byRegion.forEach(evs => evs.forEach((e, i) => regionIndex.set(e.id, { i: i + 1, n: evs.length, next: evs[(i + 1) % evs.length].id })));
    sel.attr('data-glyph', d => KIND_GROUP[d.kind] || 'square');
    sel.append('circle').attr('class', 'marker-hit').attr('r', 22);
    // world glyph: tiny, quiet
    sel.append('path').attr('class', 'th-mk-world').attr('d', 'M0,-3.6 L3.6,0 L0,3.6 L-3.6,0 Z');
    // local glyph: staged reveal after landing
    const loc = sel.append('g').attr('class', 'th-mk-local');
    loc.append('rect').attr('class', 'th-mk-pulse').attr('x', -13).attr('y', -13).attr('width', 26).attr('height', 26);
    loc.append('path').attr('class', 'th-mk-bracket').attr('d', 'M-13,-6V-13H-6M6,-13H13V-6M13,6V13H6M-6,13H-13V6');
    loc.append('path').attr('class', 'th-mk-glyph').attr('d', d => GLYPH[KIND_GROUP[d.kind] || 'square']);
    loc.append('circle').attr('class', 'th-mk-core').attr('r', 1.8);
    // labels: separate layer inserted under the markers (same data, clickable)
    const app = ctx.app;
    const layer = d3.select(app.layers.markers.node().parentNode).insert('g', '.layer-markers').attr('class', 'layer th-mlabels');
    ui.labelSel = layer.selectAll('g.th-mlabel').data(ctx.events, d => d.id).join('g')
      .attr('class', 'th-mlabel').attr('data-id', d => d.id).attr('data-region', d => d.regionId)
      .on('click', (e, d) => { e.stopPropagation(); app.onMarkerClick(d); })
      .on('pointerenter', (e, d) => app.layers.markers.select(`.marker[data-id="${d.id}"]`).classed('is-hover', true))
      .on('pointerleave', (e, d) => app.layers.markers.select(`.marker[data-id="${d.id}"]`).classed('is-hover', false));
    const lab = ui.labelSel.append('g').attr('class', 'th-mk-labelwrap');
    lab.append('line').attr('class', 'th-mk-leader');
    const plate = lab.append('g').attr('class', 'th-mk-label');
    plate.append('rect').attr('class', 'th-mk-plate').attr('height', 30);
    plate.append('rect').attr('class', 'th-mk-plate-bar').attr('width', 2).attr('height', 30);
    plate.append('text').attr('class', 'th-mk-idx').attr('x', 10).attr('y', 19).text(d => pad2(regionIndex.get(d.id)?.i || 1));
    plate.append('text').attr('class', 'th-mk-name').attr('x', 32).attr('y', 13).text(d => d.short);
    plate.append('text').attr('class', 'th-mk-date').attr('x', 32).attr('y', 25).text(d => `${d.date} · ${d.place}`);
    // stagger index for CSS
    [sel, ui.labelSel].forEach(S => S.each(function (d) {
      const idx = regionIndex.get(d.id) || { i: 1 };
      this.style.setProperty('--i', idx.i - 1);
    }));
    // measure plates (fonts are loaded before the engine is constructed)
    const measure = () => ui.labelSel.each(function (d) {
      const g = d3.select(this);
      let w = 0;
      g.selectAll('.th-mk-name, .th-mk-date').each(function () { try { w = Math.max(w, this.getComputedTextLength()); } catch (_) { /* */ } });
      if (!w) w = Math.max(d.short.length * 8.2, (d.date.length + d.place.length + 3) * 5.6);
      d._lw = Math.ceil(w + 44);
      let ws = 0; try { ws = g.select('.th-mk-name').node().getComputedTextLength(); } catch (_) { /* */ }
      d._lws = Math.ceil((ws || d.short.length * 8.2) + 42);
      g.select('.th-mk-plate').attr('width', d._lw);
    });
    measure();
    requestAnimationFrame(measure);
  },

  renderCard(ev, region, ctx) {
    const idx = regionIndex.get(ev.id) || { i: 1, n: 1, next: ev.id };
    const grp = KIND_GROUP[ev.kind] || 'square';
    const nextEv = ctx.app.eventById.get(idx.next);
    const el = document.createElement('div');
    el.className = 'th-card';
    el.innerHTML = `
      <i class="th-br tl"></i><i class="th-br tr"></i><i class="th-br bl"></i><i class="th-br br"></i>
      <header class="th-card-head">
        <span class="th-card-idx"><b>${pad2(idx.i)}</b>/${pad2(idx.n)}</span>
        <span class="th-card-kind"><svg viewBox="-10 -10 20 20" aria-hidden="true"><path d="${GLYPH[grp]}"/></svg>${ctx.esc(ev.kind)}</span>
        <span class="th-card-region">${ctx.esc(region ? region.name : '')}</span>
        <button type="button" class="th-card-close" data-close aria-label="Close card">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.6"/></svg>
        </button>
      </header>
      <h2 class="th-card-title">${ctx.esc(ev.title)}</h2>
      <dl class="th-card-meta">
        <div><dt>Date</dt><dd>${ctx.esc(ev.date)}</dd></div>
        <div><dt>Place</dt><dd>${ctx.esc(ev.place)}</dd></div>
        <div><dt>Position</dt><dd class="th-mono">${fmtLat(ev.lat)} ${fmtLon(ev.lon)}</dd></div>
      </dl>
      <div class="th-card-body">${ev.body.map(p => `<p>${ctx.esc(p)}</p>`).join('')}</div>
      <footer class="th-card-foot">
        <span class="th-card-source">${ctx.esc(ev.source)}</span>
        <span class="th-card-demo">Demo data</span>
      </footer>
      ${idx.n > 1 && nextEv ? `<button type="button" class="th-card-next" data-next="${nextEv.id}">
        <span>Next in region</span><b>${pad2(regionIndex.get(nextEv.id).i)} · ${ctx.esc(nextEv.short)}</b>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>` : ''}`;
    const nb = el.querySelector('.th-card-next');
    if (nb) nb.addEventListener('click', e => { e.stopPropagation(); ctx.openCard(nb.dataset.next); });
    return el;
  },

  onCardPosition(info) {
    const [mx, my] = info.marker;
    ui.ring.setAttribute('x', mx - 13); ui.ring.setAttribute('y', my - 13);
  },

  onZoom(t, ctx) {
    const app = ctx.app; const s = app.state;
    settlerScale(app, t.k);
    if (s.flying) {
      ui.readout.querySelector('.th-ro-k').textContent = `×${t.k.toFixed(1)}`;
      if (app.root.classList.contains('th-arriving')) placeLabels(ctx);
      return;
    }
    if (s.view === 'region') {
      if (landedRegion !== s.regionId) land(ctx);     // e.g. instant restore from URL / resize
      else { placeLabels(ctx); drawTicks(ctx); }
    }
  },

  onFlyStart(info, ctx) {
    const app = ctx.app; const s = app.state;
    landedRegion = null;
    clearTimeout(arriveTimer);
    app.root.classList.remove('th-arriving');
    recolor(ctx);
    app.layers.overlayCustom.select('.th-ticks').selectAll('*').remove();
    if (!info.isBack) {
      const rid = s.regionId;
      arriveTimer = setTimeout(() => {
        if (!app.state.flying || app.state.view !== 'region' || app.state.regionId !== rid) return;
        app.root.classList.add('th-arriving');
        landedRegion = rid; recolor(ctx); placeLabels(ctx);
      }, info.duration * 0.68);
    }
    const fr = ui.frame;
    fr.getAnimations().forEach(a => a.cancel());
    fr.classList.remove('is-landed', 'is-flying-in', 'is-flying-out');
    const F = regionFrame(app);
    const ease = 'cubic-bezier(.75,0,.25,1)';
    const ms = info.duration;
    if (!info.isBack) {
      const now = performance.now();
      let p = lastPtr && now - lastPtr.t < 600 ? [lastPtr.x, lastPtr.y] : null;
      if (!p) { // programmatic fly: start from the target's current screen position
        const r = app.regionById.get(s.regionId);
        const ll = app.lastFocus || r.label; const q = app.projection(ll);
        p = [info.from.applyX(q[0]), info.from.applyY(q[1])];
      }
      const r = app.regionById.get(s.regionId);
      const ll = app.lastFocus || r.label;
      ui.readout.querySelector('.th-ro-name').textContent = r.name;
      ui.readout.querySelector('.th-ro-pos').textContent = `${fmtLat(ll[1])} ${fmtLon(ll[0])}`;
      const start = { x: p[0] - 22, y: p[1] - 22, w: 44, h: 44 };
      setFrame(fr, F);
      fr.classList.add('is-flying-in');
      fr.animate([
        { left: `${start.x}px`, top: `${start.y}px`, width: `${start.w}px`, height: `${start.h}px`, opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { left: `${F.x}px`, top: `${F.y}px`, width: `${F.w}px`, height: `${F.h}px`, opacity: 1 },
      ], { duration: ms, easing: ease, fill: 'none' });
    } else {
      setFrame(fr, F);
      fr.classList.add('is-flying-out');
      fr.animate([
        { left: `${F.x}px`, top: `${F.y}px`, width: `${F.w}px`, height: `${F.h}px`, opacity: 0.7 },
        { left: `${-40}px`, top: `${-40}px`, width: `${app.width + 80}px`, height: `${app.height + 80}px`, opacity: 0 },
      ], { duration: ms * 0.8, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' });
    }
    // vignette pulse matched to the flight
    ui.vignette.getAnimations().forEach(a => a.cancel());
    ui.vignette.animate([{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { duration: ms, easing: 'ease-in-out' });
  },

  onFlyEnd(info, ctx) {
    const app = ctx.app;
    clearTimeout(arriveTimer);
    app.root.classList.remove('th-arriving');
    if (info.isBack || app.state.view !== 'region') {
      ui.frame.classList.remove('is-flying-in', 'is-flying-out', 'is-landed');
      ui.frame.getAnimations().forEach(a => a.cancel());
      return;
    }
    land(ctx);
  },

  onState(evt, ctx) {
    if (evt.type === 'world') {
      landedRegion = null;
      clearTimeout(arriveTimer);
      ctx.app.root.classList.remove('th-arriving');
      recolor(ctx);
      ctx.app.layers.overlayCustom.select('.th-ticks').selectAll('*').remove();
      ui.frame && ui.frame.classList.remove('is-landed');
      fillList(ctx.app);
    }
    if (evt.type === 'act') { recolor(ctx); settlerQ = 0; settlerScale(ctx.app, (ctx.app.transform || d3.zoomIdentity).k); }
    if (evt.type === 'card-open' && ctx.app.isSheet()) {
      // phone: keep the marker in the clear band between the banner and the sheet
      const app = ctx.app;
      requestAnimationFrame(() => {
        if (!app.state.cardId || !app.cardSize) return;
        app.svg.interrupt('nudge');
        const sr = app.el.stage.getBoundingClientRect();
        const br = app.el.banner.getBoundingClientRect();
        const top = br.bottom - sr.top + 34, bot = app.height - app.cardSize[1] - 34;
        const [mx, my] = app.markerScreen(app.state.cardId);
        const want = [Math.max(40, Math.min(app.width - 40, mx)), my < top || my > bot ? (top + bot) / 2 : my];
        if (bot <= top || (want[0] === mx && want[1] === my)) return;
        const t = app.transform;
        const T = d3.zoomIdentity.translate(t.x + want[0] - mx, t.y + want[1] - my).scale(t.k);
        app.svg.transition('nudge').duration(app.cfg.camera.cardPanDuration).ease(d3.easeCubicOut).call(app.zoom.transform, T);
      });
    }
    if (evt.type === 'card-close') {
      const app = ctx.app; const s = app.state;
      // phone: the camera was panned to make room for the sheet; settle back on the region frame
      if (app.isSheet() && s.view === 'region' && !s.flying && s.regionId) {
        const T = app.regionTransform(s.regionId, app.lastFocus);
        app.svg.interrupt('nudge');
        app.svg.transition('nudge').duration(520).ease(d3.easeCubicInOut).call(app.zoom.transform, T);
      }
    }
    syncLabels(ctx.app);
  },
};
