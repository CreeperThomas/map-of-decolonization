// ─────────────────────────────────────────────────────────────────────────────
// Act I historical layer (AI-assisted). Loads one GeoJSON source frame per keyframe
// from data/act1-frames.json and draws exactly what that source says: geometry,
// names, statuses and administering powers. Colours come from the power registry
// in the catalog, so a power keeps one wash in every frame. Nothing here adds or
// corrects historical content; missing years show "Source pending".
//
// Frame switches (camera never moves):
//   · same id + same geometry (geomKey or geometry hash) → the element is kept and
//     its fill is tweened inside the existing outline;
//   · split / merge / reshaped / removed units → old shapes fade out locally, new
//     shapes fade in (old first);
//   · different source families or no correspondence → snapshot crossfade.
//   · local switches spread rather than fade (2026-12-02): up to SPREAD.max changed units are
//     revealed by a growing soft-edged mask, from the unit's old outline when its geometry
//     changed (the border pushes outward), else from its label point; a kept outline whose
//     wash changes gets the new colour spreading from the label point. The rest fade as before.
// Scrubbing the timeline switches instantly (latest year wins); reduced motion too.
//
// Contracts (2026-12-02, history-a):
//   · app.emit('history-frame', { year, state, snapshotDate, mode }) fires exactly once per
//     settled year: when the frame for app.state.year is fully drawn and its switch has
//     finished (state 'ready'), or when the year has no layer (state 'pending' |
//     'unavailable'). Never for a year that is no longer current. NB: the extra field `state`
//     replaces the engine's state copy in this event's payload; read app.state instead.
//     app.history.isSettled() answers the same question synchronously.
//   · One switch takes cfg.timing.transition ms (default 1000) × Lab slow factor; MOTION holds
//     the share of that total for each phase. Reduced motion and scrubbing are instant.
//   · Every visible territory name goes through displayName(p) (map label, dot title,
//     aria-label, picker, chooser, card title, 'territory' event). Rules come from the
//     catalog: displayNames[featureId] = [{ name, from?, to?, review }], then a core power's
//     period displayName for its homeland units (powers[].periods[].displayName, falling
//     back to powers[].displayName). The source's own name stays in the card as
//     "Source name · …". powerName(id) is the period name of a power (legend, card).
//   · Overlays drawn above the washes, inside each frame group, datum = feature:
//     path.history-overlay.history-settler (url(#pat-settler); catalog "settler" rules, only
//     on units with status independent) and path.history-overlay.history-occupied
//     (url(#history-occupied); status occupied).
//   · addTransitionHook(fn): fn(ctx) runs at the start of every animated switch with
//     { previous, frame, mode, M, oldGroup, group, kept, startFill, changed } and may return
//     extra ms to hold the transition open.
//
// Change marks (2026-12-02, history-b). Only between two snapshots of the same source family
// (never on a source crossfade such as 1826 → 1914 or 1991 → Present):
//   · g.history-marks (map space, above the washes) holds path.history-mark.history-change
//     [data-id]: a glowing outline (deeper tone of the new wash, filter #history-glow; carmine
//     before 2026-12-02) on every unit of the new frame whose status, administering
//     power, display name, wash or geometry differs from the previous snapshot (or that is new).
//     It rises with the incoming shapes and fades out by ≈1.8 × cfg.timing.transition.
//   · path.history-mark.history-ghost[data-id]: the previous snapshot's outline of a unit
//     whose id persists with different geometry (expansion, contraction, split such as
//     gw-365 1975 → 1991), dashed ink, fading out by ≈1.5 × transition.
//   · Marks never delay 'history-frame' (the switch itself stays ≈1 s) and are removed at once
//     by the next switch, a scrub, an act change, an empty frame or a resize. Pausing lets them
//     fade normally. Reduced motion (not scrubbing): change outlines are drawn static
//     (.is-static, no ghost) and stay until the next switch. Scrubbing: no marks.
//   · this.changeInfo = { from, to, count } while the shown frame came with marks: the legend
//     row .history-row-changed and the world hint name both snapshot dates, never one year.
//   · Card: p.history-delta compares the unit with the previous keyframe of the same family
//     ("Changed between the A and B snapshots: …"); .history-when adds "<status> from <date>
//     (<source> record start)" when the unit's source record began between the two snapshots
//     (catalog recordLabels[id] may name that start, e.g. gw-260 "unified").
//   · Catalog powers[].outlineHomes = [{ id, from?, to? }]: units drawn with an outline in the
//     power's homeland colour instead of a fill (FRG / GDR for Germany), as
//     path.history-overlay.history-outline[data-power][data-id] inside the frame group.
//
// Flag watermarks (history-flags.js; every flag entry review: true). Inside each frame group, above
// washes and overlays, below labels and marks: g.history-flags (pointer-events none) holds, per core
// power with a coloured homeland, a faint blurred glow in the homeland colour and its flag (clipped to
// the homeland units, opacity .3, multiply, radial-gradient feather). It fades with the frame's own
// transition and is redrawn on resize. ?flags=0 turns it off.
// ─────────────────────────────────────────────────────────────────────────────
import { drawFlagLayer } from './history-flags.js';

const POWER_COLORS = [
  '#c98270', '#84a7bd', '#d5af61', '#92a876', '#ae91b4', '#78aaa3',
  '#cc91a4', '#a79d84', '#8f9ac4', '#bf9a72', '#b7af7b', '#89a188',
];
const UNKNOWN = '#c4c1b5';
const OTHER_WASH = '#ddd0b1';     // Atlas Plate buff: "Other administrator"
// Status unverified gets a fine engraved hatch over the grey, so it never reads as "no record".
const UNVERIFIED = 'url(#history-unverified)';
const isPaint = v => typeof v === 'string' && v.startsWith('url(');
const SVG = 'http://www.w3.org/2000/svg';
const DATA = new URL('../data/', import.meta.url);
const OCCUPIED = 'url(#history-occupied)';
// Phases of one frame switch as shares of cfg.timing.transition (≈1 s in total):
// fill tween inside kept outlines, local fade-out, local fade-in, whole-snapshot crossfade.
// The incoming shapes start at 60 % of the outgoing fade, so there is no near-empty middle.
const MOTION = { fill: 1, out: 0.5, inDelay: 0.3, in: 0.7, snapshot: 1 };
const DEFAULT_TRANSITION = 1000;
// All ten Act I frames stay cached once loaded (≈66 MB heap with six); a smaller cache made the
// ±2 prefetch evict frames that were just shown, so the return trip re-downloaded 4 MB files.
const CACHE_FRAMES = 10;
const OTHER_STATUSES = new Set(['disputed', 'indeterminate']);
// Change marks as shares of cfg.timing.transition: the outline rises with the incoming shapes,
// holds past the end of the switch and fades during the frame's hold; the ghost of an old outline
// is visible from the start and gone by 1.5 ×.
const MARKS = { changeIn: 0.3, changeRise: 0.25, changeHold: 0.55, changeFade: 0.7, ghostHold: 0.6, ghostFade: 0.9 };
const RECORD_START = /(\d{4}-\d{2}-\d{2})→/;
// Spreading washes in a local switch: at most `max` units get a growing mask (the rest fade as
// before); `soft` is the blur (map units) of the mask's edge.
const SPREAD = { max: 80, soft: 6 };

// FNV-1a over rounded coordinates: identical source geometry → identical signature.
function geometrySignature(g) {
  let h = 0x811c9dc5;
  let n = 0;
  const mix = v => { h ^= v; h = Math.imul(h, 0x01000193) >>> 0; };
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) {
    mix(poly.length);
    for (const ring of poly) {
      mix(ring.length);
      for (const [x, y] of ring) { mix(Math.round(x * 1e6) | 0); mix(Math.round(y * 1e6) | 0); n++; }
    }
  }
  return `${g.type[0]}${n}:${h.toString(36)}`;
}

function parseFrame(data, d3) {
  if (data?.type !== 'FeatureCollection' || !data.features?.length || !data.snapshotDate || !data.source?.label) {
    throw new Error('Expected a FeatureCollection with features, snapshotDate and source.label');
  }
  const ids = new Set();
  const features = data.features.map(feature => {
    const p = feature.properties;
    const g = feature.geometry;
    if (!p?.id || !p.name || ids.has(p.id) || !['Polygon', 'MultiPolygon'].includes(g?.type)) {
      throw new Error('Each territory needs a unique id, name and polygon geometry');
    }
    ids.add(p.id);
    // D3's spherical path expects small exterior rings wound clockwise. Read
    // both RFC 7946 GeoJSON and files exported with D3's winding convention.
    const rewind = polygon => polygon.map((ring, i) => {
      const large = d3.geoArea({ type: 'Polygon', coordinates: [ring] }) > 2 * Math.PI;
      return large !== (i > 0) ? ring.slice().reverse() : ring;
    });
    const coordinates = g.type === 'Polygon' ? rewind(g.coordinates) : g.coordinates.map(rewind);
    const geometry = { ...g, coordinates };
    return { ...feature, geometry, sig: geometrySignature(geometry) };
  });
  return { ...data, features };
}

function setSource(element, source) {
  element.replaceChildren();
  if (!source?.label) return;
  let url;
  try { url = new URL(source.url); } catch { /* Source is a citation without a link. */ }
  if (url && ['http:', 'https:'].includes(url.protocol)) {
    const link = document.createElement('a');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = source.label;
    element.append(link);
  } else {
    element.textContent = source.label;
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class HistoricalMap {
  static SELECT_HINT = 'Select a territory to see its status and source.';

  constructor(app, catalog) {
    this.app = app;
    this.d3 = window.d3;
    this.catalog = catalog.frames || {};
    this.configuredPowers = catalog.powers || [];
    this.registry = new Map(this.configuredPowers.map(power => [power.id, power]));
    // Display-name rules per feature id (keys starting with "_" are notes).
    this.displayNames = Object.fromEntries(Object.entries(catalog.displayNames || {})
      .filter(([id, rules]) => !id.startsWith('_') && Array.isArray(rules)));
    // Settler-colonial marking: [{ id, from?, to? }] (or { rules: [...] }), drawn only on
    // units whose source status is independent.
    this.settlerRules = (Array.isArray(catalog.settler) ? catalog.settler : catalog.settler?.rules || [])
      .filter(rule => rule && typeof rule.id === 'string');
    // Outline-only homeland mapping: powers[].outlineHomes = [{ id, from?, to? }] (FRG / GDR → Germany).
    this.outlineRules = this.configuredPowers.filter(p => p.core && Array.isArray(p.outlineHomes))
      .flatMap(p => p.outlineHomes.map(r => ({ ...(typeof r === 'string' ? { id: r } : r), power: p.id })))
      .filter(r => typeof r.id === 'string');
    this.outlineIndex = new Map();
    // Display-only label points: labelPoints[featureId] = [{ at: [lon, lat], from?, to?, review }].
    this.labelPoints = Object.fromEntries(Object.entries(catalog.labelPoints || {})
      .filter(([id, rules]) => !id.startsWith('_') && Array.isArray(rules)));
    // Words for a record start shown in the card: recordLabels[featureId] = [{ label, from?, to? }].
    this.recordLabels = Object.fromEntries(Object.entries(catalog.recordLabels || {})
      .filter(([id, rules]) => !id.startsWith('_') && Array.isArray(rules)));
    this.changeInfo = null;
    this.transitionHooks = [];
    this.flagsOn = new URLSearchParams(location.search).get('flags') !== '0';
    this.settledRevision = -1;        // sync revision whose 'history-frame' was emitted
    this.parsed = new Map();          // file → parsed frame (LRU, CACHE_FRAMES)
    this.loading = new Map();         // file → in-flight promise
    this.activity = new Map();        // file → performance.now() of its last received chunk
    this.dCache = new Map();          // geometry signature → { d, area }
    this.metrics = [];
    this.powers = new Map();          // id → { id, name, color, home } for the shown frame
    this.colouringPowers = new Set();
    this.homeIndex = new Map();
    this.revision = 0;
    this.slow = 1;
    this.shapes = app.viewport.insert('g', '.layer-maplabels').attr('class', 'history-shapes');
    // Change outlines and ghosts of old outlines, above the washes, below the place names.
    this.marks = app.viewport.insert('g', '.layer-maplabels').attr('class', 'history-marks').attr('aria-hidden', 'true');
    // A theme's region spotlight (Atlas Plate: veil, rim, then the Act II former-power bands) must
    // cover the Act I washes too: lift those groups above the layers inserted here, same order.
    const vp = app.viewport.node();
    for (const sel of ['.pl-light', '.pl-rims', '.pl-former']) {
      const node = vp.querySelector(`:scope > ${sel}`);
      if (node) vp.insertBefore(node, vp.querySelector(':scope > .layer-maplabels'));
    }
    this.spreadSerial = 0;
    // Shared filters: the soft edge of a spreading mask, and the glow of a change outline (a halo
    // of the stroke colour plus a light core line).
    if (!app.svg.select('#history-spread-soft').node()) {
      const defs = app.svg.select('defs');
      defs.append('filter').attr('id', 'history-spread-soft')
        .attr('x', '-50%').attr('y', '-50%').attr('width', '200%').attr('height', '200%')
        .append('feGaussianBlur').attr('stdDeviation', SPREAD.soft);
      defs.append('filter').attr('id', 'history-glow')
        .attr('x', '-50%').attr('y', '-50%').attr('width', '200%').attr('height', '200%')
        .html('<feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="halo"></feGaussianBlur>'
          + '<feColorMatrix in="SourceGraphic" type="matrix" values=".3 0 0 0 .7  0 .3 0 0 .7  0 0 .3 0 .7  0 0 0 1 0" result="core"></feColorMatrix>'
          + '<feMerge><feMergeNode in="halo"></feMergeNode><feMergeNode in="halo"></feMergeNode><feMergeNode in="core"></feMergeNode></feMerge>');
    }
    // Engraved hatch for "Status unverified" (grey + fine diagonal ink), distinct from no-record land.
    if (!app.svg.select('#history-unverified').node()) {
      app.svg.select('defs').append('pattern').attr('id', 'history-unverified')
        .attr('patternUnits', 'userSpaceOnUse').attr('width', 3).attr('height', 3).attr('patternTransform', 'rotate(45)')
        .html(`<rect width="3" height="3" fill="${UNKNOWN}"></rect><line x1="0" y1="0" x2="0" y2="3" stroke="#6f6656" stroke-width=".6"></line>`);
    }
    // Occupied: a sparse ink hatch at the opposite angle to the carmine settler hatch, laid over
    // the occupying power's light wash. class pl-zpat lets Atlas Plate keep it at screen density.
    if (!app.svg.select('#history-occupied').node()) {
      app.svg.select('defs').append('pattern').attr('id', 'history-occupied').attr('class', 'pl-zpat')
        .attr('data-extra', 'rotate(-45)')
        .attr('patternUnits', 'userSpaceOnUse').attr('width', 5).attr('height', 5).attr('patternTransform', 'rotate(-45)')
        .html('<line x1="0" y1="0" x2="0" y2="5" class="history-occupied-line"></line>');
    }
    this.labels = app.overlay.insert('g', '.layer-markers').attr('class', 'history-labels');
    this.note = app.root.querySelector('.mod-scene-note');
    this.hint = app.root.querySelector('.mod-world-hint');
    this.badge = app.root.querySelector('.mod-demo-badge');
    this.demoBadge = this.badge.textContent;
    this.dateLine = document.createElement('span');
    this.dateLine.className = 'history-date';
    this.dateLine.hidden = true;
    app.root.querySelector('.mod-year').append(this.dateLine);

    this.details = document.createElement('section');
    this.details.className = 'history-details';
    this.details.hidden = true;
    this.details.setAttribute('aria-label', 'Territory details');
    this.details.innerHTML = `<button type="button" class="history-close" aria-label="Close territory details">×</button>
      <p class="history-when"></p><h2></h2><p class="history-status"></p><p class="history-delta"></p>
      <p class="history-power"></p><p class="history-home"></p><p class="history-source-name"></p><p class="history-source"></p>
      <p class="history-record"></p><ul class="history-notes"></ul>
      <p class="history-review-flag">Source review version · not yet checked by the author</p>`;
    this.details.querySelector('button').addEventListener('click', () => this.closeDetails(true));
    for (const type of ['pointerdown', 'wheel', 'click']) this.details.addEventListener(type, e => e.stopPropagation());
    app.root.append(this.details);
    this.buildLab();

    app.listeners.push(({ type }) => {
      if (type === 'year' || type === 'act') {
        if (this.previewing && !this.previewSetting) this.stopPreview();
        this.sync();
      }
      if (type === 'world') { this.closeDetails(); this.closeChooser(); }
      // The phone legend opened or folded: names re-check which chrome they must avoid.
      if (type === 'legend') { this.chromeAt = 0; requestAnimationFrame(() => this.layoutLabels()); }
    });
    window.addEventListener('resize', () => { this.placeDetails(); this.closeChooser(); });
    // Chrome that fades in after a fly-in (Back to world, the region banner) is skipped by the
    // label layout while faint; once it has faded in, names re-check it so none stays under it.
    app.root.addEventListener('transitionend', event => {
      if (event.propertyName !== 'opacity' || !event.target.matches?.('.mod-back, .mod-region-banner, .mod-legend, .mod-legend-toggle')) return;
      this.chromeAt = 0;
      this.layoutLabels();
    });
    this.bindDotClicks();
    this.sync();
  }

  // ── Catalog ────────────────────────────────────────────────────────────────
  yearLabel(year) {
    return this.app.frames().find(k => k.year === year)?.label ?? String(year);
  }

  // Entries may be "file.geojson", { file }, or { pending: "reason" }.
  entryFor(year) {
    const raw = this.catalog[year] ?? this.catalog[this.yearLabel(year)];
    if (typeof raw === 'string') return { file: raw };
    if (raw && typeof raw === 'object') {
      if (typeof raw.file === 'string' && !raw.pending) return { ...raw };
      return { pending: String(raw.pending || raw.reason || 'Source pending') };
    }
    return null;
  }

  load(file) {
    if (this.parsed.has(file)) {
      const frame = this.parsed.get(file);
      this.parsed.delete(file);
      this.parsed.set(file, frame);          // refresh LRU position
      return Promise.resolve(frame);
    }
    if (this.loading.has(file)) return this.loading.get(file);
    const url = new URL(file, DATA);
    if (!url.href.startsWith(DATA.href)) return Promise.reject(new Error('Historical frame must be in the data directory'));
    const t0 = performance.now();
    let t1;
    // Download progress (time of the last chunk) lets playback tell a slow but live download
    // from a stalled one (loadIdleMs); the body is read in chunks for that.
    this.activity.set(file, t0);
    const task = fetch(url).then(async response => {
      if (!response.ok) throw new Error(`Map request failed (${response.status})`);
      this.activity.set(file, performance.now());
      if (!response.body?.getReader) return response.json();
      const reader = response.body.getReader(), chunks = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); size += value.length;
        this.activity.set(file, performance.now());
      }
      const bytes = new Uint8Array(size);
      let at = 0;
      for (const c of chunks) { bytes.set(c, at); at += c.length; }
      return JSON.parse(new TextDecoder().decode(bytes));
    }).then(json => {
      t1 = performance.now();
      const frame = parseFrame(json, this.d3);
      frame.file = file;
      frame.timing = { loadMs: Math.round(t1 - t0), parseMs: Math.round(performance.now() - t1) };
      this.parsed.set(file, frame);
      this.evict();
      return frame;
    }).finally(() => { this.loading.delete(file); this.activity.delete(file); });
    this.loading.set(file, task);
    return task;
  }

  // For playback's stall check: ms since the current year's frame last made progress while it
  // is still on its way (downloading: time since the last chunk; drawing: 0), or null when
  // nothing is under way (shown, failed, pending, or Act II).
  loadIdleMs() {
    if (this.app.state.act !== 1) return null;
    if (this.transition) return 0;
    const file = this.entryFor(this.app.state.year)?.file;
    if (!file || !this.loading.has(file)) return null;
    return performance.now() - (this.activity.get(file) ?? 0);
  }

  evict() {
    const keep = new Set([this.frame?.file]);
    for (const file of this.neighbours(2)) keep.add(file);
    for (const file of [...this.parsed.keys()]) {
      if (this.parsed.size <= CACHE_FRAMES) break;
      if (!keep.has(file)) this.parsed.delete(file);
    }
  }

  neighbours(span) {
    const years = this.app.frames().map(k => k.year);
    const i = years.indexOf(this.app.state.year);
    const order = [];
    for (let d = 1; d <= span; d++) order.push(i + d, i - d);
    return order.filter(j => j >= 0 && j < years.length)
      .map(j => this.entryFor(years[j])?.file).filter(Boolean);
  }

  ahead(span) {
    const years = this.app.frames().map(k => k.year);
    const i = years.indexOf(this.app.state.year);
    return years.slice(i + 1, i + 1 + span).map(y => this.entryFor(y)?.file).filter(Boolean);
  }

  // Load and parse the adjacent frames while idle, one download at a time (a prefetch never
  // runs beside another download, so it does not slow the frame the viewer is waiting for).
  prefetch() {
    clearTimeout(this.prefetchTimer);
    if (this.app.state.act !== 1) return;
    // While playing, only the frames ahead are fetched.
    this.prefetchQueue = (this.app.state.playing ? this.ahead(2) : this.neighbours(2)).filter(file => !this.parsed.has(file));
    if (!this.prefetchQueue.length || this.prefetching) return;
    this.prefetchTimer = setTimeout(async () => {
      this.prefetching = true;
      try {
        while (this.prefetchQueue.length && this.app.state.act === 1) {
          if (this.loading.size) { await Promise.allSettled([...this.loading.values()]); continue; }
          const file = this.prefetchQueue.shift();
          if (this.parsed.has(file)) continue;
          try { await this.warmPaths(await this.load(file)); } catch { /* reported when that year is opened */ }
          await sleep(60);
        }
      } finally { this.prefetching = false; }
    }, 250);
  }

  // ── Power registry ─────────────────────────────────────────────────────────
  buildPowers(frame) {
    const powers = new Map();
    let i = 0;
    const ids = new Set([...(frame.powers || []).map(p => p.id),
      ...frame.features.flatMap(f => [f.properties.administeringPower, f.properties.homeOf]).filter(Boolean)]);
    for (const id of ids) {
      const reg = this.registry.get(id) || {};
      const own = (frame.powers || []).find(p => p.id === id) || {};
      // Only core powers are drawn in their own wash (see display()); others share "other".
      const color = reg.color || own.color || POWER_COLORS[i++ % POWER_COLORS.length];
      if (reg.core && !reg.color) console.warn(`Core power ${id} has no colour in act1-frames.json; using a fallback.`);
      // The frame's own power name is the source's name for that period (kept as sourceName);
      // `name` is what the interface shows: the period name for core powers (legend, card).
      const sourceName = own.name || reg.name || id;
      powers.set(id, {
        ...reg, ...own, id,
        sourceName,
        name: reg.core ? this.display(id, frame).name : sourceName,
        color,
        home: reg.home || own.home || this.d3.interpolateLab(color, '#4a3a2c')(0.32),
      });
    }
    return powers;
  }

  // ── Display palette (design rule, author-approved 2026-12-02) ──────────────
  // Only the registry powers marked "core" (the twelve empires) get their own wash.
  // Their homeland is drawn in the deeper wash in every frame where the homeland
  // exists, whether or not it administers anything that year. Every other
  // administering power shares the neutral "Other administrator" wash, and its
  // homeland stays uncoloured. A core power may change wash by period
  // (Russia → Soviet Union → Russia). Source names stay in the details card.
  frameDate(frame = this.frame) {
    const d = String(frame?.snapshotDate || '');
    return /^\d{4}$/.test(d) ? `${d}-07-01` : d;
  }

  static inPeriod(rule, date) {
    return (!rule.from || date >= rule.from) && (!rule.to || date <= rule.to);
  }

  // Map feature id → core power id for the homeland units of this frame.
  buildHomes(frame) {
    const date = this.frameDate(frame);
    const ids = new Set(frame.features.map(f => f.properties.id));
    const homes = new Map();
    for (const reg of this.configuredPowers) {
      if (!reg.core) continue;
      for (const rule of reg.homes || [reg.id]) {
        const r = typeof rule === 'string' ? { id: rule } : rule;
        if (ids.has(r.id) && HistoricalMap.inPeriod(r, date)) homes.set(r.id, reg.id);
      }
    }
    for (const { properties: p } of frame.features) {
      if (p.homeOf && this.registry.get(p.homeOf)?.core && !homes.has(p.id)) homes.set(p.id, p.homeOf);
    }
    return homes;
  }

  // The wash a power is drawn with in this frame: its own (core) or the shared one.
  // displayName: the name its homeland units take in this period (null = keep the source name).
  display(id, frame = this.frame) {
    const reg = id && this.registry.get(id);
    if (!reg?.core) return { ...(this.registry.get('other') || {}), id: 'other', name: this.registry.get('other')?.name || 'Other administrator', color: this.registry.get('other')?.color || OTHER_WASH, home: null, displayName: null };
    const date = this.frameDate(frame);
    const period = (reg.periods || []).find(r => HistoricalMap.inPeriod(r, date)) || {};
    return {
      ...reg, ...period, id, key: period.key || id, name: period.name || reg.name, color: period.color || reg.color, home: period.home || reg.home,
      displayName: period.displayName || reg.displayName || null,
    };
  }

  // Name shown for a power in this frame: the period name of a core power, else the source's.
  powerName(id, frame = this.frame) {
    if (!id) return '';
    if (this.registry.get(id)?.core) return this.display(id, frame).name;
    const own = (frame?.powers || []).find(p => p.id === id);
    return own?.name || this.registry.get(id)?.name || id;
  }

  // The one resolver for every visible territory name (see the contract at the top).
  displayName(p, frame = this.frame) {
    if (!p) return '';
    const date = this.frameDate(frame);
    const rule = (this.displayNames[p.id] || []).find(r => r?.name && HistoricalMap.inPeriod(r, date));
    if (rule) return rule.name;
    const home = frame === this.frame ? this.homeOf(p) : (frame ? this.buildHomes(frame).get(p.id) : null);
    const name = home && this.display(home, frame).displayName;
    return name || p.name;
  }

  // Optional shorter map label from the same catalog rule (displayNames[id][].short), used only
  // when the full name has no room on the map; titles, aria, picker and card keep the full name.
  shortName(p, frame = this.frame) {
    if (!p) return null;
    const date = this.frameDate(frame);
    const rule = (this.displayNames[p.id] || []).find(r => r?.name && HistoricalMap.inPeriod(r, date));
    return typeof rule?.short === 'string' && rule.short ? rule.short : null;
  }

  nameOf(feature) {
    return feature?.displayName || this.displayName(feature?.properties) || feature?.properties?.name || '';
  }

  // Settler-colonial marking (catalog "settler", for the author to confirm): only units whose
  // source status is independent, so colonies before statehood are never marked.
  isSettler(p, frame = this.frame) {
    if (p.settler === true) return true;
    if (p.status !== 'independent') return false;
    const date = this.frameDate(frame);
    return this.settlerRules.some(r => r.id === p.id && HistoricalMap.inPeriod(r, date));
  }

  homeOf(p) {
    return this.homeIndex?.get(p.id) || null;
  }

  // Units outlined (not filled) in a core power's homeland colour: feature id → power id.
  buildOutlines(frame) {
    const date = this.frameDate(frame);
    const homes = frame === this.frame ? this.homeIndex : this.buildHomes(frame);
    const out = new Map();
    for (const { properties: p } of frame.features) {
      if (homes.has(p.id)) continue;
      const rule = this.outlineRules.find(r => r.id === p.id && HistoricalMap.inPeriod(r, date));
      if (rule) out.set(p.id, rule.power);
    }
    return out;
  }

  outlineOf(p) {
    return this.outlineIndex?.get(p.id) || null;
  }

  // ── Change between two snapshots (history-b) ───────────────────────────────
  static samePower(a, b) {
    return (a || null) === (b || null);
  }

  // What differs between `prev` and `frame` (same source family only, else null). Uses the
  // display state each frame had when shown (displayName, fillTarget), so it matches the map.
  compareFrames(prev, frame) {
    if (!prev || !frame || prev === frame || prev.source?.label !== frame.source?.label) return null;
    const before = new Map(prev.features.map(f => [f.properties.id, f]));
    const changed = [];
    const ghosts = [];
    for (const f of frame.features) {
      const p = f.properties;
      const o = before.get(p.id);
      if (!o) { changed.push(f); continue; }
      const q = o.properties;
      const moved = o.sig !== f.sig;
      if (moved) ghosts.push(o);
      if (moved || q.status !== p.status || !HistoricalMap.samePower(q.administeringPower, p.administeringPower)
        || (o.displayName || q.name) !== (f.displayName || p.name)
        || (o.fillTarget !== undefined && o.fillTarget !== f.fillTarget)) changed.push(f);
    }
    const [from, to] = [prev.snapshotDate, frame.snapshotDate].sort();
    return { from, to, changed, ghosts, ids: new Set(changed.map(f => f.properties.id)) };
  }

  // Remove every change mark at once (next switch, scrub, act change, empty frame, resize).
  clearMarks() {
    clearTimeout(this.marksTimer);
    this.marks?.selectAll('*').interrupt('mark').remove();
  }

  // scale: the switch's timing scale (0 = instant). Animated: rising/fading outline + ghost.
  // Reduced motion (instant, not scrubbing): static outlines only. Scrubbing: nothing.
  drawMarks(delta, scale) {
    this.clearMarks();
    const staticMarks = !scale && reducedMotion() && !this.app.scrub?.moved;
    if (!delta || !delta.changed.length && !delta.ghosts.length || (!scale && !staticMarks)) return false;
    const draw = (list, cls) => this.marks.selectAll(`path.${cls}`).data(list, d => d.properties.id)
      .join('path').attr('class', `history-mark ${cls}`).attr('data-id', d => d.properties.id)
      .attr('d', d => this.pathFor(d).d);
    const change = draw(delta.changed, 'history-change')
      .style('stroke', d => this.glowColour(d)).attr('filter', 'url(#history-glow)');
    if (staticMarks) { change.classed('is-static', true); return true; }
    const T = this.motion(scale).fill;          // = cfg.timing.transition × scale
    change.style('opacity', 0)
      .transition('mark').delay(MARKS.changeIn * T).duration(MARKS.changeRise * T).style('opacity', 1)
      .transition('mark').delay(MARKS.changeHold * T).duration(MARKS.changeFade * T).style('opacity', 0)
      .remove();
    // The ghost has a pale halo so it also reads over a deep wash (old FRG edge inside unified Germany).
    for (const cls of ['history-ghost-halo', 'history-ghost']) draw(delta.ghosts, cls).style('opacity', 1)
      .transition('mark').delay(MARKS.ghostHold * T).duration(MARKS.ghostFade * T).style('opacity', 0)
      .remove();
    // Safety net: nothing outlives the longest fade (e.g. a background tab that throttles timers).
    const end = Math.max(MARKS.changeIn + MARKS.changeRise + MARKS.changeHold + MARKS.changeFade, MARKS.ghostHold + MARKS.ghostFade) * T;
    this.marksTimer = setTimeout(() => this.expireMarks(), end + 120);
    return true;
  }

  // The animated outlines have faded: the legend row and the hint that describe them go too,
  // so the legend never names a mark that is no longer drawn (static reduced-motion marks stay).
  expireMarks() {
    this.clearMarks();
    if (!this.changeInfo) return;
    this.changeInfo = null;
    this.app.el.legend.querySelector('.history-row-changed')?.remove();
    if (this.app.state.act === 1 && this.app.root.dataset.history === 'ready') this.hint.textContent = HistoricalMap.SELECT_HINT;
  }

  // The start date of a unit's source record, when the record text carries one.
  static recordStart(p) {
    return RECORD_START.exec(p?.sourceRecord || '')?.[1] || null;
  }

  // The keyframe before `year` on the timeline, when it is of the same source family and loaded.
  previousKeyframe(year = this.app.state.year) {
    const years = this.app.frames().map(k => k.year);
    const i = years.indexOf(year);
    const entry = i > 0 ? this.entryFor(years[i - 1]) : null;
    return entry?.file ? { year: years[i - 1], file: entry.file, frame: this.parsed.get(entry.file) || null } : null;
  }

  statusText(p, frame) {
    const status = p.statusLabel || p.status;
    const word = status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Status unassigned';
    const power = p.status !== 'independent' && p.administeringPower ? this.powerName(p.administeringPower, frame) : '';
    return power ? `${word} · ${power}` : word;
  }

  // Card lines about change (data only, no prose): compared with the previous keyframe.
  describeChange(feature, prev, frame = this.frame) {
    if (!prev || prev.source?.label !== frame.source?.label) return null;
    const p = feature.properties;
    const o = prev.features.find(f => f.properties.id === p.id);
    const between = `between the ${prev.snapshotDate} and ${frame.snapshotDate} snapshots`;
    const parts = [];
    if (!o) parts.push(`not in the ${prev.snapshotDate} snapshot`);
    else {
      const q = o.properties;
      const was = this.statusText(q, prev), now = this.statusText(p, frame);
      if (was !== now) parts.push(`${was} → ${now}`);
      const oldName = this.displayName(q, prev);
      if (oldName !== this.nameOf(feature)) parts.push(`name ${oldName} → ${this.nameOf(feature)}`);
      if (o.sig !== feature.sig) parts.push('borders');
    }
    const start = HistoricalMap.recordStart(p);
    let since = '';
    if (parts.length && start && start > String(prev.snapshotDate) && start <= String(frame.snapshotDate)) {
      const date = this.frameDate(frame);
      const rule = (this.recordLabels[p.id] || []).find(r => r?.label && HistoricalMap.inPeriod(r, date));
      const statusChanged = !o || o.properties.status !== p.status;
      const label = rule?.label || (statusChanged ? (p.statusLabel || p.status || 'status').toLowerCase() : 'these borders');
      const source = String(frame.source?.label || 'source').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+[\d.]+$/, '');
      since = `${label} from ${start} (${source} record start)`;
    }
    return parts.length ? { text: `Changed ${between}: ${parts.join('; ')}`, since } : null;
  }

  homeFeatures(powerId) {
    return this.frame ? this.frame.features.filter(f => this.homeOf(f.properties) === powerId) : [];
  }

  isColouredHome(p) {
    return !!this.homeOf(p);
  }

  fill(p) {
    const home = this.homeOf(p);
    if (home) return this.display(home).home;
    if (p.status === 'independent') return this.app.theme.palette.independent;
    if (!p.status || p.status === 'unknown') return UNVERIFIED;
    if (OTHER_STATUSES.has(p.status)) return UNKNOWN;
    if (!p.administeringPower) return UNKNOWN;
    return this.display(p.administeringPower).color;
  }

  // ── State machine: ready | loading | pending | unavailable ─────────────────
  async sync() {
    const { state, root, el } = this.app;
    const revision = ++this.revision;
    // Keyboard focus on a territory (or in its open details card) survives a year change:
    // the same id is refocused in the new frame, otherwise focus goes to the timeline.
    const active = document.activeElement;
    const focus = active?.classList?.contains('history-territory') ? active.dataset.id
      : !this.details.hidden && this.details.contains(active) ? (this.origin?.dataset?.id || '#track') : null;
    this.closeDetails();
    this.closeChooser();
    if (state.act !== 1) {
      clearTimeout(this.prefetchTimer);
      if (!root.hasAttribute('data-history')) return;
      this.finishTransition();
      this.clearMarks();
      this.changeInfo = null;
      delete root.dataset.history;
      delete root.dataset.transition;
      this.frame = null;
      this.group = null;
      this.shapes.selectAll('*').interrupt('frame').remove();
      this.labels.selectAll('*').remove();
      this.labelNodes = null;
      this.dateLine.hidden = true;
      this.note.textContent = this.app.cfg.text.sceneNote;
      this.hint.textContent = this.app.cfg.text.worldHint;
      this.badge.textContent = this.demoBadge;
      this.badge.hidden = false;
      el.svgNode.setAttribute('aria-label', 'Interactive world map, demo data');
      el.svgNode.setAttribute('role', 'img');
      this.app.renderLegend();
      return;
    }
    if (state.cardId) this.app.closeCard({ silent: true });
    el.svgNode.setAttribute('aria-label', 'Interactive historical world map');
    // Children of role=img are presentational, so the territory buttons would not be announced.
    el.svgNode.setAttribute('role', 'group');
    const entry = this.entryFor(state.year);
    if (!entry || entry.pending) {
      this.showEmpty('pending', entry?.pending || 'No source layer is registered for this year yet.');
      return;
    }
    const scrubbing = !!this.app.scrub?.moved;
    const cached = this.parsed.get(entry.file);
    if (cached) {
      // While scrubbing, render at most once per animation frame (latest year wins), but a
      // cached frame never flips the map into the faded "loading" state.
      if (scrubbing) {
        await nextFrame();
        if (revision !== this.revision) return;
      }
      this.show(cached, focus);
      return;
    }
    this.setLoading(state.year);
    try {
      const frame = await this.load(entry.file);
      if (revision !== this.revision) return;
      // While scrubbing, render at most once per animation frame: the latest year wins.
      if (this.app.scrub?.moved) {
        await nextFrame();
        if (revision !== this.revision) return;
      }
      this.show(frame, focus);
    } catch (error) {
      if (revision !== this.revision) return;
      this.showEmpty('unavailable', `Historical map unavailable for ${this.yearLabel(state.year)}`);
      console.warn(`Historical map unavailable for ${state.year}`, error);
    }
  }

  setLoading(year) {
    const { root, el } = this.app;
    this.clearMarks();
    root.dataset.history = 'loading';
    this.badge.hidden = true;
    const text = `Loading historical map for ${this.yearLabel(year)}…`;
    this.note.textContent = text;
    this.hint.textContent = text;
    this.dateLine.hidden = false;
    this.dateLine.textContent = `Loading ${this.yearLabel(year)}…`;
    el.legend.replaceChildren();
    const p = document.createElement('p');
    p.className = 'history-legend-loading';
    p.textContent = text;
    el.legend.append(p);
  }

  show(frame, focus) {
    const { root } = this.app;
    const t0 = performance.now();
    const previous = this.frame;
    this.frame = frame;
    this.powers = this.buildPowers(frame);
    this.homeIndex = this.buildHomes(frame);
    this.outlineIndex = this.buildOutlines(frame);
    // Resolved once per shown frame; every label, title, picker and card reads f.displayName.
    for (const f of frame.features) {
      f.displayName = this.displayName(f.properties, frame);
      f.shortName = this.shortName(f.properties, frame);
    }
    this.colouringPowers = new Set(frame.features.map(f => f.properties)
      .filter(p => !p.homeOf && p.administeringPower && p.status && p.status !== 'independent'
        && p.status !== 'unknown' && !OTHER_STATUSES.has(p.status))
      .map(p => p.administeringPower));
    root.dataset.history = 'ready';
    const info = this.renderFrame(previous);
    // The legend changes with the map: at once for instant switches, otherwise when the new
    // shapes start to arrive (flushed early by finishTransition if another switch comes in).
    clearTimeout(this.legendTimer);
    if (info.mode === 'instant') this.renderLegend();
    else {
      this.legendPending = true;
      this.legendTimer = setTimeout(() => this.flushLegend(), info.legendAt);
    }
    if (focus) this.restoreFocus(focus);
    this.badge.textContent = 'Source preview';
    this.badge.hidden = !frame.review;
    this.note.textContent = `${frame.review ? 'Source review' : 'Map date'} · ${frame.snapshotDate}`;
    this.hint.textContent = this.changeInfo
      ? `Outlined briefly: what changed between the ${this.changeInfo.from} and ${this.changeInfo.to} snapshots. Select a territory for its record.`
      : HistoricalMap.SELECT_HINT;
    this.layoutLabels();
    const renderMs = Math.round(performance.now() - t0);
    this.metrics.push({ year: this.app.state.year, file: frame.file, ...frame.timing, renderMs, mode: info.mode, kept: info.kept, faded: info.faded, added: info.added });
    if (this.metrics.length > 60) this.metrics.shift();
    frame.timing = { cached: true };
    this.updateLabStatus(info);
    this.lastMode = info.mode;
    if (info.mode === 'instant') this.markSettled('ready');
    this.prefetch();
  }

  // ── Settled frames (contract C1) ───────────────────────────────────────────
  // Emits 'history-frame' once for the current sync revision, i.e. once per settled year.
  markSettled(kind) {
    if (this.app.state.act !== 1 || this.settledRevision === this.revision) return;
    this.settledRevision = this.revision;
    this.app.emit('history-frame', {
      year: this.app.state.year, state: kind,
      snapshotDate: kind === 'ready' ? this.frame?.snapshotDate ?? null : null,
      mode: kind === 'ready' ? this.lastMode ?? null : null,
    });
  }

  // True when the frame for app.state.year is fully shown (or the year is pending /
  // unavailable). Outside Act I the historical layer never holds anything back.
  isSettled() {
    if (this.app.state.act !== 1) return true;
    return this.settledRevision === this.revision && !this.transition
      && ['ready', 'pending', 'unavailable'].includes(this.app.root.dataset.history);
  }

  addTransitionHook(fn) {
    if (typeof fn === 'function') this.transitionHooks.push(fn);
    return () => { this.transitionHooks = this.transitionHooks.filter(h => h !== fn); };
  }

  flushLegend() {
    clearTimeout(this.legendTimer);
    if (!this.legendPending) return;
    this.legendPending = false;
    if (this.frame) this.renderLegend();
  }

  restoreFocus(id) {
    const node = id === '#track' ? null
      : this.group?.node().querySelector(`.history-territory[data-id="${CSS.escape(id)}"]`);
    if (node) { this.setRoving(node); node.focus({ preventScroll: true }); }
    else this.app.el.track?.focus({ preventScroll: true });
  }

  // Roving tabindex: the map is one tab stop; arrow keys move between territories (A→Z).
  setRoving(node) {
    if (!node || this.rovingNode === node) return;
    if (this.rovingNode?.isConnected) this.rovingNode.setAttribute('tabindex', '-1');
    node.setAttribute('tabindex', '0');
    this.rovingNode = node;
    this.rovingId = node.dataset.id;
  }

  moveRoving(from, step) {
    const nodes = [...this.group.node().querySelectorAll('path.history-territory')]
      .sort((a, b) => this.nameOf(a.__data__).localeCompare(this.nameOf(b.__data__)));
    const i = nodes.indexOf(from);
    const next = nodes[(i + step + nodes.length) % nodes.length];
    if (next) { this.setRoving(next); next.focus({ preventScroll: true }); }
  }

  showEmpty(kind, reason) {
    const { root, el, state } = this.app;
    this.finishTransition();
    this.clearMarks();
    this.changeInfo = null;
    this.shapes.selectAll('*').interrupt('frame').remove();
    this.labels.selectAll('*').remove();
    this.labelNodes = null;
    this.group = null;
    this.frame = null;
    this.powers = new Map();
    this.colouringPowers = new Set();
    this.homeIndex = new Map();
    root.dataset.history = kind;
    delete root.dataset.transition;
    this.legendPending = false;
    clearTimeout(this.legendTimer);
    this.rovingNode = null;
    const year = this.yearLabel(state.year);
    const title = kind === 'pending' ? `Source pending · ${year}` : reason;
    this.badge.textContent = kind === 'pending' ? 'Source pending' : 'Source unavailable';
    this.badge.hidden = false;
    this.note.textContent = title;
    this.hint.textContent = kind === 'pending'
      ? `Source pending for ${year}. Land is shown uncoloured.` : `${reason}. Land is shown uncoloured.`;
    this.dateLine.hidden = false;
    this.dateLine.textContent = kind === 'pending' ? 'Source pending' : 'Source unavailable';
    el.legend.innerHTML = `<div class="lg-head"><span class="lg-act">Act I · Formal Independence</span>
      <span class="lg-title"></span></div><p class="history-pending-note"></p>
      <ul class="lg-list history-legend-list"><li class="lg-row"><svg class="history-swatch" viewBox="0 0 20 14" aria-hidden="true">
      <rect width="20" height="14" class="history-norecord-key"></rect></svg>Uncoloured land · no layer for this year</li></ul>`;
    el.legend.querySelector('.lg-title').textContent = title;
    el.legend.querySelector('.history-pending-note').textContent = kind === 'pending'
      ? `${reason} No territories are coloured, so nothing on the map is a claim about ${year}.` : `${reason}.`;
    this.markSettled(kind);
    this.prefetch();
  }

  // ── Drawing and frame transitions ─────────────────────────────────────────
  timing() {
    if (reducedMotion() || this.app.scrub?.moved) return 0;
    return this.slow;
  }

  // Phase durations (ms) for one switch: MOTION shares × cfg.timing.transition × scale.
  motion(scale = this.timing()) {
    const total = Number(this.app.cfg?.timing?.transition);
    const ms = (Number.isFinite(total) && total > 0 ? total : DEFAULT_TRANSITION) * scale;
    return Object.fromEntries(Object.entries(MOTION).map(([k, v]) => [k, v * ms]));
  }

  pathFor(feature) {
    let entry = this.dCache.get(feature.sig);
    if (!entry) {
      entry = { d: this.app.path(feature) || '', area: this.app.path.area(feature) };
      if (this.dCache.size > 2500) this.dCache.clear();
      this.dCache.set(feature.sig, entry);
    }
    return entry;
  }

  // Which changed units get a spreading wash in this switch (local mode only): new shapes and
  // kept outlines whose plain colour changes, largest first, at most SPREAD.max. Per unit:
  // origin (label point, map space), radius that covers its bounds from there, and the old
  // outline of the same id when its geometry changed (the spread then starts from that border).
  spreadPlan(features, kept, startFill, oldNodes) {
    const plan = new Map();
    const { path, projection } = this.app;
    const list = features.filter(d => {
      const id = d.properties.id;
      if (!kept.has(id)) return true;
      const a = startFill.get(id), b = d.fillTarget;
      return a !== b && !isPaint(a) && !isPaint(b);
    }).sort((a, b) => this.pathFor(b).area - this.pathFor(a).area).slice(0, SPREAD.max);
    for (const d of list) {
      const [[x0, y0], [x1, y1]] = path.bounds(d);
      if (![x0, y0, x1, y1].every(Number.isFinite)) continue;
      const at = this.labelAt(d);
      let origin = Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? projection(at) : null;
      if (!origin?.every(Number.isFinite)) origin = path.centroid(d);
      if (!origin?.every(Number.isFinite)) continue;
      const R = Math.max(...[[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => Math.hypot(x - origin[0], y - origin[1]))) + 4;
      const id = d.properties.id;
      const oldD = !kept.has(id) && oldNodes.get(id)?.getAttribute('d') || null;
      plan.set(id, { origin, R, box: [x0 - R, y0 - R, x1 - x0 + 2 * R, y1 - y0 + 2 * R], oldD });
    }
    return plan;
  }

  spreadMask(defs, plan) {
    const id = `history-spread-${++this.spreadSerial}`;
    const [x, y, w, h] = plan.box;
    const g = defs.append('mask').attr('id', id).attr('maskUnits', 'userSpaceOnUse')
      .attr('x', x).attr('y', y).attr('width', w).attr('height', h)
      .append('g').attr('filter', 'url(#history-spread-soft)');
    return { id, g };
  }

  // A new shape revealed by a growing soft mask: from its old outline (same id, the border pushes
  // outward) or, for a unit that had none, a disc growing from its label point.
  spreadShape(defs, node, d, plan, duration) {
    const { id, g } = this.spreadMask(defs, plan);
    const grow = plan.oldD
      ? g.append('path').attr('d', plan.oldD).attr('fill', '#fff').attr('stroke', '#fff')
        .attr('stroke-linejoin', 'round').attr('stroke-width', 0).transition('frame').attr('stroke-width', plan.R * 2)
      : g.append('circle').attr('cx', plan.origin[0]).attr('cy', plan.origin[1]).attr('r', 0).attr('fill', '#fff')
        .transition('frame').attr('r', plan.R * 1.15);
    grow.duration(duration).ease(this.d3.easeCubicOut);
    node.setAttribute('mask', `url(#${id})`);
  }

  // A kept outline whose wash changes: the new colour spreads from the label point over the old
  // one (a transient copy of the shape above it, masked by a growing disc).
  spreadWash(defs, node, d, plan, duration) {
    const { id, g } = this.spreadMask(defs, plan);
    g.append('circle').attr('cx', plan.origin[0]).attr('cy', plan.origin[1]).attr('r', 0).attr('fill', '#fff')
      .transition('frame').duration(duration).ease(this.d3.easeCubicOut).attr('r', plan.R * 1.15);
    const copy = document.createElementNS(SVG, 'path');
    copy.setAttribute('class', 'history-spread history-transient');
    copy.setAttribute('aria-hidden', 'true');
    copy.setAttribute('d', node.getAttribute('d'));
    copy.setAttribute('fill', d.fillTarget);
    copy.setAttribute('mask', `url(#${id})`);
    node.after(copy);
  }

  // The change outline's colour: a deeper, more saturated version of the unit's new wash; the
  // glow filter adds a soft halo of it and a light core line (a lit front on the paper map).
  glowColour(d) {
    const fill = this.fill(d.properties);
    if (isPaint(fill)) return '#8a6a4a';
    const c = this.d3.hcl(fill);
    if (!Number.isFinite(c.h)) return this.d3.hcl(c.l - 25, 0, 0).formatHex();
    c.c = Math.max(c.c, 28) + 14;
    c.l = Math.max(c.l - 20, 30);
    return c.formatHex();
  }

  // Width of a unit's projected bounds (map space, cached with its path).
  pathWidth(feature) {
    const entry = this.pathFor(feature);
    if (entry.bw === undefined) {
      const b = this.app.path.bounds(feature);
      entry.bw = Number.isFinite(b[0][0]) ? b[1][0] - b[0][0] : 0;
    }
    return entry.bw;
  }

  // Projects a prefetched frame's shapes in small idle slices, so its first switch does not
  // stall the main thread (and eat the start of the crossfade) with path building.
  async warmPaths(frame) {
    const features = frame?.features || [];
    let i = 0;
    while (i < features.length) {
      await new Promise(resolve => (window.requestIdleCallback || (fn => setTimeout(fn, 30)))(resolve, { timeout: 400 }));
      if (this.app.state.act !== 1 || !this.parsed.has(frame.file)) return;
      const end = performance.now() + 12;
      while (i < features.length && performance.now() < end) this.pathWidth(features[i++]);
    }
  }

  // Jump any running switch to its end state: one group, final fills, no ghosts.
  finishTransition() {
    clearTimeout(this.transitionTimer);
    const current = this.group?.node();
    this.shapes.selectAll('.history-frame').each(function () {
      if (this !== current) { window.d3.select(this).selectAll('*').interrupt('frame'); this.remove(); }
    });
    if (this.group) {
      this.group.interrupt('frame').style('opacity', 1);
      this.group.selectAll('g.history-flags').interrupt('frame').style('opacity', null);
      // Overlays (settler / occupied hatches) keep their pattern fill; only washes have a target.
      this.group.selectAll('path').interrupt('frame').style('opacity', null)
        .filter('.history-territory').attr('fill', d => d.fillTarget).attr('mask', null);
    }
    // Hooks may add transient marks anywhere in the map (class history-transient, e.g. a ghost
    // outline or a change stroke); they never outlive a switch.
    this.d3.select(this.app.root).selectAll('.history-transient').interrupt('frame').remove();
    this.labels.selectAll('.history-label.is-outgoing').interrupt('frame').remove();
    this.labels.selectAll('.history-label').interrupt('frame').style('opacity', null);
    this.flushLegend();
    if (this.transition) {
      const { resolve, revision } = this.transition;
      this.transition = null;
      delete this.app.root.dataset.transition;
      this.setDateLine();
      resolve();
      // Only the switch into the current year settles it; an interrupted one does not.
      if (revision === this.revision) this.markSettled('ready');
    }
  }

  renderFrame(previousFrame) {
    const d3 = this.d3;
    const { features } = this.frame;
    this.finishTransition();
    this.clearMarks();
    const old = this.group;
    const scale = old ? this.timing() : 0;
    const sameFamily = previousFrame && previousFrame.source?.label === this.frame.source?.label;

    // Which old elements can be kept: same id and identical geometry.
    const oldNodes = new Map();
    if (old && sameFamily && scale) {
      old.selectAll('path.history-territory').each(function (d) { oldNodes.set(d.properties.id, this); });
    }
    const kept = new Set();
    for (const f of features) {
      const node = oldNodes.get(f.properties.id);
      if (node && node.__data__.sig === f.sig) kept.add(f.properties.id);
    }
    const mode = !old || !scale ? 'instant' : kept.size ? 'local' : 'snapshot';

    const group = this.shapes.append('g').attr('class', 'history-frame')
      .attr('data-year', this.app.state.year).style('opacity', mode === 'snapshot' ? 0 : 1);
    const groupNode = group.node();
    this.group = group;
    const startFill = new Map();
    for (const f of features) {
      const id = f.properties.id;
      let node;
      if (kept.has(id)) {
        node = oldNodes.get(id);
        startFill.set(id, node.getAttribute('fill'));
        node.classList.remove('is-selected');
      } else {
        node = document.createElementNS(SVG, 'path');
        node.setAttribute('class', 'history-territory');
        node.append(document.createElementNS(SVG, 'title'));
        node.setAttribute('d', this.pathFor(f).d);
      }
      groupNode.append(node);
    }
    const invoke = (event, feature) => {
      if (event.defaultPrevented) return;
      event.stopPropagation();
      this.openDetails(feature, event.currentTarget);
    };
    const paths = group.selectAll('path.history-territory').data(features)
      .each(d => { d.fillTarget = this.fill(d.properties); })
      .attr('data-id', d => d.properties.id).attr('data-geom', d => d.properties.geomKey || d.sig)
      .attr('tabindex', -1).attr('role', 'button').attr('aria-label', d => this.nameOf(d))
      .attr('data-status', d => d.properties.status || 'unknown')
      .classed('is-disputed', d => OTHER_STATUSES.has(d.properties.status))
      .classed('is-occupied', d => d.properties.status === 'occupied')
      .on('click', invoke)
      .on('focus', event => this.setRoving(event.currentTarget))
      .on('keydown', (event, d) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (step) { event.preventDefault(); this.moveRoving(event.currentTarget, step); return; }
        if (!['Enter', ' '].includes(event.key)) return;
        invoke(event, d);
        event.preventDefault();
      });
    // One tab stop for the whole map (roving tabindex): the last focused territory, else the first.
    this.rovingNode = null;
    this.setRoving((this.rovingId && groupNode.querySelector(`path.history-territory[data-id="${CSS.escape(this.rovingId)}"]`))
      || groupNode.querySelector('path.history-territory'));
    paths.select('title').text(d => this.nameOf(d));

    // Overlays above the washes (datum = feature): settler hatch, occupied hatch.
    const oldOverlays = new Set();
    old?.selectAll('path.history-overlay').each(function (d) { oldOverlays.add(`${this.dataset.overlay}:${d.properties.id}:${d.sig}`); });
    const overlay = (kind, list, paint) => group.selectAll(`path.history-${kind}`).data(list)
      .join('path').attr('class', `history-overlay history-${kind}`).attr('data-overlay', kind)
      .attr('data-id', d => d.properties.id).attr('fill', paint).attr('aria-hidden', 'true')
      .attr('d', d => this.pathFor(d).d);
    const overlays = [
      overlay('settler', features.filter(d => this.isSettler(d.properties)), 'url(#pat-settler)'),
      overlay('occupied', features.filter(d => d.properties.status === 'occupied'), OCCUPIED),
      // Outline-only homeland mapping (FRG / GDR in Germany's charcoal): a fine line, no fill.
      overlay('outline', features.filter(d => this.outlineOf(d.properties)), 'none')
        .attr('data-power', d => this.outlineOf(d.properties))
        .style('--history-outline', d => this.display(this.outlineOf(d.properties)).home),
    ];
    const flagLayer = this.drawFlags(group, features);
    // Units whose shown state changes in this switch: new geometry, or a different wash.
    const changed = new Set(features.filter(d => !kept.has(d.properties.id)
      || startFill.get(d.properties.id) !== d.fillTarget).map(d => d.properties.id));

    // Change marks (same source family only): outline what differs, ghost the old outline.
    const delta = mode === 'snapshot' ? null : this.compareFrames(previousFrame, this.frame);
    const marked = this.drawMarks(delta, mode === 'instant' ? 0 : scale);
    this.changeInfo = marked ? { from: delta.from, to: delta.to, count: delta.changed.length } : null;

    const info = { mode, kept: kept.size, added: features.length - kept.size, faded: 0, changed: changed.size, from: this.dateText(previousFrame), to: this.dateText(this.frame), legendAt: 0 };
    if (old) {
      old.attr('aria-hidden', 'true').style('pointer-events', 'none').classed('is-outgoing', true);
      old.selectAll('[tabindex]').attr('tabindex', '-1');
      info.faded = old.selectAll('path.history-territory').size();
    }

    if (mode === 'instant') {
      paths.attr('fill', d => d.fillTarget);
      old?.remove();
      this.renderLabels(null);
      this.setDateLine();
      return info;
    }

    const M = this.motion(scale);
    let total;
    if (mode === 'snapshot') {
      paths.attr('fill', d => d.fillTarget);
      group.transition('frame').duration(M.snapshot).ease(d3.easeCubicInOut).style('opacity', 1);
      old.transition('frame').duration(M.snapshot).ease(d3.easeCubicInOut).style('opacity', 0);
      total = M.snapshot;
    } else {
      // Spreading washes (2026-12-02, author's request: ink spreading / a front line moving):
      // up to SPREAD.max changed units get a soft-edged mask that grows instead of a fade.
      const spread = this.spreadPlan(features, kept, startFill, oldNodes);
      const defs = spread.size ? group.insert('defs', ':first-child').attr('class', 'history-transient') : null;
      // Kept outlines: the wash changes inside the same border (spreading from the label point
      // when the unit has a spread slot, else a plain colour tween).
      paths.filter(d => kept.has(d.properties.id))
        .attr('fill', d => startFill.get(d.properties.id))
        .filter(d => startFill.get(d.properties.id) !== d.fillTarget)
        .each((d, i, nodes) => {
          const plan = spread.get(d.properties.id);
          if (plan) this.spreadWash(defs, nodes[i], d, plan, M.fill);
        })
        .filter(d => !spread.has(d.properties.id))
        .transition('frame').duration(M.fill).ease(d3.easeCubicInOut)
        .attrTween('fill', d => {
          const a = startFill.get(d.properties.id), b = d.fillTarget;
          // Pattern fills (status unverified) cannot be tweened: swap at the midpoint.
          if (isPaint(a) || isPaint(b)) return t => (t < 0.5 ? a : b);
          return d3.interpolateLab(a, b);
        });
      // Old shapes leave first, then the new ones arrive in the same place. New shapes with a
      // spread slot are revealed by their growing mask (from the old outline of the same unit
      // when there was one, so an expansion pushes out from its old border).
      old.selectAll('path').transition('frame').duration(M.out).ease(d3.easeCubicIn).style('opacity', 0);
      const added = paths.filter(d => !kept.has(d.properties.id)).attr('fill', d => d.fillTarget);
      added.filter(d => spread.has(d.properties.id))
        .each((d, i, nodes) => this.spreadShape(defs, nodes[i], d, spread.get(d.properties.id), M.inDelay + M.in));
      added.filter(d => !spread.has(d.properties.id)).style('opacity', 0)
        .transition('frame').delay(M.inDelay).duration(M.in).ease(d3.easeCubicOut).style('opacity', 1);
      // A hatch that was already there on the same outline stays; new hatches arrive with the new shapes.
      for (const sel of overlays) {
        sel.filter(function (d) { return !oldOverlays.has(`${this.dataset.overlay}:${d.properties.id}:${d.sig}`); })
          .style('opacity', 0)
          .transition('frame').delay(M.inDelay).duration(M.in).style('opacity', 1);
      }
      old.selectAll('g.history-flags').transition('frame').duration(M.out).ease(d3.easeCubicIn).style('opacity', 0);
      flagLayer?.style('opacity', 0).transition('frame').delay(M.inDelay).duration(M.in).style('opacity', 1);
      total = Math.max(M.fill, M.inDelay + M.in, M.out);
    }
    // Extension point (history-b): hooks may draw transient marks and extend the switch.
    for (const hook of this.transitionHooks) {
      try {
        const extra = hook({ previous: previousFrame, frame: this.frame, mode, M, oldGroup: old, group, kept, startFill, changed, app: this.app });
        if (Number.isFinite(extra) && extra > 0) total = Math.max(total, extra);
      } catch (error) { console.warn('History transition hook failed', error); }
    }
    // Names and legend follow the shapes: the new set arrives with the incoming layer.
    info.legendAt = mode === 'snapshot' ? M.snapshot / 2 : M.inDelay;
    this.app.root.dataset.transition = mode;
    let resolve;
    const done = new Promise(r => { resolve = r; });
    this.transition = { resolve, done, info, revision: this.revision, total };
    this.transitionTimer = setTimeout(() => this.finishTransition(), total + 40);
    this.renderLabels(mode === 'snapshot'
      ? { outDur: M.snapshot, inDelay: 0, inDur: M.snapshot }
      : { outDur: M.out, inDelay: M.inDelay, inDur: M.in });
    this.setDateLine(`${info.from} → ${info.to}`);
    return info;
  }

  // snapshotLabel (e.g. Present: "Natural Earth 5.1.1 · release 2022 · no as-of date") wins over a bare year.
  dateText(frame) {
    return frame ? (frame.snapshotLabel || frame.snapshotDate) : undefined;
  }

  setDateLine(text) {
    if (!this.frame) return;
    const label = this.frame.source?.label || '';
    this.dateLine.hidden = false;
    if (text) this.dateLine.textContent = text;
    else if (this.frame.snapshotLabel) {
      // Phone shows only the part before the first " · " (e.g. "Natural Earth 5.1.1"); the
      // full label stays in the title and on wider screens.
      const [head, ...rest] = this.frame.snapshotLabel.split(' · ');
      const more = document.createElement('span');
      more.className = 'history-date-source';
      more.textContent = rest.length ? ` · ${rest.join(' · ')}` : '';
      this.dateLine.replaceChildren(head, more);
    }
    else {
      const source = document.createElement('span');
      source.className = 'history-date-source';
      source.textContent = ` · ${label}`;
      // Phone keeps a short source tag ("CShapes 2.1") instead of dropping the source.
      const short = document.createElement('span');
      short.className = 'history-date-short';
      short.textContent = ` · ${label.replace(/\s*\([^)]*\)\s*$/, '')}`;
      const prefix = document.createElement('span');
      prefix.className = 'history-date-prefix';
      prefix.textContent = 'Map date ';
      this.dateLine.replaceChildren(prefix, this.frame.snapshotDate, source, short);
    }
    this.placeActs();
    this.dateLine.title = text ? 'Switching between source snapshots'
      : `${this.frame.snapshotLabel || `Map date ${this.frame.snapshotDate} · ${label}`} (snapshot precision: ${this.frame.snapshotPrecision || 'date'})`;
  }

  // The act switch sits below the year box, whose height depends on the date line.
  placeActs() {
    requestAnimationFrame(() => {
      const year = this.app.root.querySelector('.mod-year');
      if (!year) return;
      if (this.app.root.classList.contains('is-narrow')) {
        // Phone: the year plate must not run under the title box (Present's longer date line).
        const header = this.app.root.querySelector('.mod-header')?.getBoundingClientRect();
        this.dateLine.style.maxWidth = '';
        const box = year.getBoundingClientRect();
        if (header?.width && box.left < header.right + 8) {
          const pad = box.width - this.dateLine.getBoundingClientRect().width;
          this.dateLine.style.maxWidth = `${Math.max(60, Math.floor(box.right - header.right - 8 - pad))}px`;
        }
        this.chromeAt = 0;
        return;
      }
      this.dateLine.style.maxWidth = '';
      const top = year.getBoundingClientRect().bottom - this.app.root.getBoundingClientRect().top;
      this.app.root.style.setProperty('--history-acts-top', `${Math.ceil(top + 10)}px`);
      this.chromeAt = 0;
    });
  }

  settled() {
    return (async () => {
      for (;;) {
        const h = this.app.root.dataset.history;
        if (h !== 'loading' && !this.transition) return;
        if (this.transition) await this.transition.done; else await sleep(40);
      }
    })();
  }

  // ── Labels and dots (screen space) ─────────────────────────────────────────
  // fade: null (instant) or { outDur, inDelay, inDur }. Labels whose id and name carry over stay;
  // the others leave with the outgoing shapes and arrive with the incoming ones.
  renderLabels(fade) {
    const features = this.frame.features;
    const select = (event, feature) => {
      if (event.defaultPrevented) return;
      event.stopPropagation();
      this.openDetails(this.nearestDot(event) || feature, event.currentTarget);
    };
    const before = new Map();
    const nameOf = d => this.nameOf(d);
    this.labels.selectAll('g.history-label:not(.is-outgoing)').each(function (d) { before.set(d.properties.id, nameOf(d)); });
    this.labelNodes = this.labels.selectAll('g.history-label:not(.is-outgoing)').data(features, d => d.properties.id)
      .join(enter => {
        const label = enter.append('g').attr('class', 'history-label');
        label.append('title');
        label.append('line');
        label.append('circle').attr('class', 'history-hit');
        label.append('circle').attr('class', 'history-dot');
        label.append('text');
        return label;
      }, update => update, exit => {
        if (!fade) return exit.remove();
        exit.classed('is-outgoing', true).style('pointer-events', 'none')
          .transition('frame').duration(fade.outDur).style('opacity', 0).remove();
        return exit;
      }).on('click', select);
    if (fade) {
      const renamed = this.labelNodes.filter(d => before.get(d.properties.id) !== nameOf(d));
      // A unit that keeps its id but changes name (Russian Empire → Soviet Union → Russia):
      // a copy of the old label fades out with the old wash while the new name fades in.
      renamed.filter(d => before.has(d.properties.id)).each(function () {
        const copy = this.cloneNode(true);
        copy.classList.add('is-outgoing');
        copy.removeAttribute('tabindex');
        this.parentNode.insertBefore(copy, this);
        window.d3.select(copy).style('pointer-events', 'none').attr('aria-hidden', 'true')
          .transition('frame').duration(fade.outDur).style('opacity', 0).remove();
      });
      renamed.style('opacity', 0)
        .transition('frame').delay(fade.inDelay).duration(fade.inDur).style('opacity', 1);
    }
    this.labelNodes.select('title').text(nameOf);
    this.labelNodes.select('text').text(nameOf);
    // A homeland drawn as a dot keeps its deep wash (small homelands stay recognisable).
    const self = this;
    this.labelNodes.each(function (d) {
      const home = self.homeOf(d.properties);
      this.classList.toggle('is-home', !!home);
      if (home) this.style.setProperty('--history-dot', self.display(home).home);
      else this.style.removeProperty('--history-dot');
    });
    this.labelNodes.select('.history-dot').attr('r', d => this.homeOf(d.properties) ? 3.2 : d.properties.small ? 2.4 : 1.8);
    this.measureLabels();
  }

  measureLabels() {
    if (!this.labelNodes || !this.frame) return;
    const { path, projection } = this.app;
    const self = this;
    // Text in a dot or off-screen label is display:none and measures 0 px, which let later
    // names overprint it ("Norwayedenssia"). Measure with those classes lifted, then restore.
    const hidden = [];
    this.labelNodes.each(function () {
      for (const c of ['is-dot', 'is-offscreen']) if (this.classList.contains(c)) { hidden.push([this, c]); this.classList.remove(c); }
    });
    this.labelNodes.each(function (feature) {
      const anchor = self.labelAt(feature);
      const point = Array.isArray(anchor) && anchor.length === 2 && anchor.every(Number.isFinite)
        ? projection(anchor) : path.centroid(feature);
      feature.labelPoint = point;
      const text = this.querySelector('text');
      text.textContent = self.nameOf(feature);
      feature.labelWidth = text.getComputedTextLength();
      feature.shortWidth = 0;
      if (feature.shortName) {
        text.textContent = feature.shortName;
        feature.shortWidth = text.getComputedTextLength();
        text.textContent = self.nameOf(feature);
      }
      feature.area = self.pathFor(feature).area;
      // Screen width of the unit (at k = 1), to tell when a full name would spill far over its
      // neighbours; and, for big units, a second label point: the centre of the largest
      // polygon (display only; the source label point stays the first choice).
      feature.bw = self.pathWidth(feature);
    });
    for (const [node, c] of hidden) node.classList.add(c);
    // Big territories claim text space first; small ones are drawn last (on top).
    this.labelOrder = this.labelNodes.nodes().slice().sort((a, b) => b.__data__.area - a.__data__.area);
    this.labelNodes.sort((a, b) => (a.properties.small ? 1 : 0) - (b.properties.small ? 1 : 0) || b.area - a.area);
    this.positionLabels();
  }

  // The label point for a unit in this frame: a catalog labelPoints rule, else the source's.
  labelAt(feature) {
    const rules = this.labelPoints[feature.properties.id];
    if (rules) {
      const date = this.frameDate();
      const rule = rules.find(r => Array.isArray(r.at) && r.at.length === 2 && r.at.every(Number.isFinite) && HistoricalMap.inPeriod(r, date));
      if (rule) return rule.at;
    }
    return feature.properties.label;
  }

  // Second-choice label point (map space) for a big unit: the centre of its largest polygon,
  // kept only when it lies inside that polygon. Display only; computed once per projection.
  altLabelPoints(feature) {
    const key = `${this.app.width}x${this.app.height}`;
    if (feature.altPointsFor === key) return feature.altPoints;
    const d3 = this.d3, g = feature.geometry, points = [];
    if (g && /Polygon$/.test(g.type)) {
      const polys = g.type === 'Polygon' ? [g] : g.coordinates.map(c => ({ type: 'Polygon', coordinates: c }));
      // Largest part by projected area (cheap: planar, map space).
      const area = poly => this.app.path.area(poly);
      let big = polys[0], bigArea = area(big);
      for (const poly of polys.slice(1)) { const a = area(poly); if (a > bigArea) { big = poly; bigArea = a; } }
      // One fixed second spot: the centre of the largest polygon (same geometry → same point).
      const c = d3.geoCentroid(big);
      if (c?.every(Number.isFinite) && d3.geoContains(big, c)) {
        const xy = this.app.projection(c);
        if (xy?.every(Number.isFinite)) points.push(xy);
      }
    }
    feature.altPointsFor = key;
    feature.altPoints = points;
    return points;
  }

  // Flag watermark layer of a frame group (see the header); null when off or on failure.
  drawFlags(group, features) {
    group?.selectAll('g.history-flags').remove();
    if (!this.flagsOn || !group) return null;
    try { return drawFlagLayer(this, group, features); } catch (error) { console.warn('History flags failed', error); return null; }
  }

  redraw() {
    if (!this.frame || !this.app.width) return;
    this.finishTransition();
    this.clearMarks();
    this.dCache.clear();
    this.shapes.selectAll('path').attr('d', d => this.pathFor(d).d);
    if (this.group) this.drawFlags(this.group, this.frame.features);
    this.measureLabels();
    this.chromeAt = 0;
    this.layoutLabels();
  }

  positionLabels() {
    if (!this.labelNodes || this.app.root.dataset.history !== 'ready') return;
    const { transform = this.d3.zoomIdentity } = this.app;
    this.labelNodes.attr('transform', d => d.labelPoint?.every(Number.isFinite)
      ? `translate(${transform.applyX(d.labelPoint[0])},${transform.applyY(d.labelPoint[1])})` : null);
    // Lay out once per animation frame, during zooms too, so labels never wait
    // for the motion to stop and then jump all at once.
    if (this.layoutRaf) return;
    this.layoutRaf = requestAnimationFrame(() => { this.layoutRaf = 0; this.layoutLabels(); });
  }

  chromeBoxes() {
    const now = performance.now();
    if (this.chromeCache && now - this.chromeAt < 200) return this.chromeCache;
    const stage = this.app.el.stage.getBoundingClientRect();
    this.chromeAt = now;
    this.chromeCache = [...this.app.root.querySelectorAll('.mod-header,.mod-year,.mod-acts,.mod-legend,.mod-legend-toggle,.mod-back,.mod-timeline,.history-details:not([hidden]),.history-lab:not([hidden])')]
      .filter(node => Number(getComputedStyle(node).opacity) > 0.2)
      .map(node => node.getBoundingClientRect()).filter(box => box.width && box.height)
      .map(box => {
        return [box.left - stage.left - 4, box.top - stage.top - 4, box.right - stage.left + 4, box.bottom - stage.top + 4];
      });
    return this.chromeCache;
  }

  layoutLabels() {
    if (this.app.root.dataset.history !== 'ready' || !this.labelOrder) return;
    const { transform: t = this.d3.zoomIdentity, width, height } = this.app;
    const zoomed = t.k >= 2;
    const narrow = this.app.root.classList.contains('is-narrow');
    const blocked = this.chromeBoxes().slice();
    const hit = box => blocked.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]);
    // Names must stay on the map plate: a box corner outside the projected sphere is rejected.
    const { projection } = this.app;
    const onSphere = (sx, sy) => {
      const p = t.invert([sx, sy]);
      const ll = projection.invert(p);
      if (!ll || !ll.every(Number.isFinite)) return false;
      const back = projection(ll);
      return !!back && Math.abs(back[0] - p[0]) + Math.abs(back[1] - p[1]) < 1;
    };
    // Region view: names outside the active region are dimmed (by bbox of the label point).
    const region = this.app.state.view === 'region' && this.app.regionById?.get(this.app.state.regionId);
    const box = region?.bbox;
    const outside = f => {
      if (!box) return false;
      const ll = this.labelAt(f);
      if (!Array.isArray(ll) || !ll.every(Number.isFinite)) return false;
      return ll[0] < box[0] || ll[0] > box[2] || ll[1] < box[1] || ll[1] > box[3];
    };
    for (const node of this.labelOrder) node.classList.toggle('is-outside-region', outside(node.__data__));
    const placed = [];
    // Dots of small units are fixed points: text placed later must not cover them. Homeland
    // dots too, once the homelands have been laid out (below): no other unit's name may
    // print over a core empire's homeland dot.
    const homeDots = [];
    let homesDone = false;
    for (const node of this.labelOrder) {
      const f = node.__data__;
      const point = f.labelPoint;
      if (!point?.every(Number.isFinite)) { f.screen = null; continue; }
      const [x, y] = t.apply(point);
      f.screen = [x, y];
      f.inView = x >= 0 && x <= width && y >= 0 && y <= height;
      f.tiny = !!f.properties.small || f.area * t.k * t.k < 40;
      f.home = node.classList.contains('is-home');
      if (f.inView && f.tiny) placed.push([x - 4, y - 4, x + 4, y + 4, f]);
    }
    // Core homelands name themselves first (Belgium is not pushed to a dot by the long name of
    // its neighbour). Then hysteresis: names already on the map claim their spot first, so
    // during a zoom a label only changes when it really has to (no text→dot→text flicker).
    const rank = n => (n.__data__.home ? 0 : 2) + (n.__data__.dy !== undefined ? 0 : 1);
    const order = [0, 1, 2, 3].flatMap(r => this.labelOrder.filter(n => rank(n) === r));
    for (const node of order) {
      const f = node.__data__;
      const cls = node.classList;
      if (!homesDone && !f.home) {
        homesDone = true;
        for (const h of homeDots) { const [hx, hy] = h.__data__.screen; if (!h.__data__.tiny) placed.push([hx - 4, hy - 4, hx + 4, hy + 4, h.__data__]); }
      }
      if (!f.screen || !f.inView) {
        cls.add('is-offscreen');
        continue;
      }
      cls.remove('is-offscreen');
      const [x, y] = f.screen;
      let dy, dx = 0;
      // Tiny units stay dots at world view; their names unfold once zoomed in.
      let useShort = false;
      if (!f.tiny || zoomed) {
        // Names sit centred on their point (dy 3) and never slide up or down to dodge a
        // neighbour: a name that does not fit becomes a dot instead, so the same country's name
        // is in the same place in every frame. Only tiny units (drawn as a dot) put their name
        // just below or above the dot once zoomed in.
        const fit = (textWidth, px, py, alt) => {
          const w = textWidth + 5;
          const offsets = !alt && f.tiny ? [13, -10] : [3];
          if (!alt && f.tiny && offsets.includes(f.dy)) offsets.unshift(f.dy);   // hysteresis: keep the last spot
          return offsets.find(offset => {
            const box = [px - w / 2, py + offset - 10, px + w / 2, py + offset + 3];
            if (box[0] < 2 || box[2] > width - 2 || box[1] < 2 || box[3] > height - 2) return false;
            if (hit(box)) return false;
            if (!onSphere(box[0], box[1]) || !onSphere(box[2], box[1]) || !onSphere(box[0], box[3]) || !onSphere(box[2], box[3])) return false;
            if (placed.some(p => p[4] !== f && p[0] < box[2] && p[2] > box[0] && p[1] < box[3] && p[3] > box[1])) return false;
            blocked.push(box);
            return true;
          });
        };
        // Where the name may go: the source label point, then (big units only) one fixed second
        // spot, the centre of the unit's largest polygon, e.g. a vast homeland whose label point
        // sits in a crowd (computed only when the label point has failed: costly for big units).
        const big = f.area * t.k * t.k > 1500;
        const altsOf = () => big ? this.altLabelPoints(f).map(p => t.apply(p)) : [];
        // A catalog short label (displayNames[].short) is tried when the full name has no
        // room, and first when the full name would run far over the neighbouring units.
        const names = [[f.labelWidth, false]];
        if (f.shortWidth) {
          const spills = !f.tiny && f.bw > 0 && f.labelWidth > f.bw * t.k * 1.3 + 12;
          if (spills) names.unshift([f.shortWidth, true]); else names.push([f.shortWidth, true]);
        }
        let alts = null;
        search: for (const [textWidth, short] of names) {
          const places = f.dx && big ? [...(alts ??= altsOf()), null] : [null, 'alt'];
          for (let place of places) {
            if (place === 'alt') {
              for (const a of (alts ??= altsOf())) {
                const got = fit(textWidth, a[0], a[1], true);
                if (got === undefined) continue;
                dy = got + a[1] - y; dx = a[0] - x; useShort = short;
                break search;
              }
              continue;
            }
            const got = place ? fit(textWidth, place[0], place[1], true) : fit(textWidth, x, y, false);
            if (got === undefined) continue;
            dy = place ? got + place[1] - y : got;
            dx = place ? place[0] - x : 0;
            useShort = short;
            break search;
          }
        }
      }
      if (f.shortName) {
        const text = node.querySelector('text');
        const want = useShort ? f.shortName : this.nameOf(f);
        if (text.textContent !== want) text.textContent = want;
      }
      f.dy = dy;
      f.dx = dy === undefined ? 0 : dx;
      cls.toggle('is-dot', dy === undefined);
      cls.toggle('is-tiny', f.tiny);
      cls.toggle('is-alt', !!f.dx);
      // Invisible target: 22 px across for tiny units (26 px on phone), 18/22 px for crowded dots.
      const r = (f.tiny ? 11 : 9) + (narrow ? 2 : 0);
      // Stored on the node: a cached frame's feature objects are reused by fresh label nodes.
      f.hitR = r;
      if (node.__hitR !== r) { node.__hitR = r; node.querySelector('.history-hit').setAttribute('r', r); }
      cls.toggle('has-leader', dy !== undefined && dy !== 3 && !f.dx);
      // Visible homeland dots: a bare dot may be nudged, a dot with a leader to its name stays.
      if (f.home && (dy === undefined || cls.contains('has-leader'))) homeDots.push(node);
      if (dy === undefined) continue;
      const text = node.querySelector('text');
      const tx = f.dx ? String(Math.round(f.dx * 10) / 10) : '0';
      const ty = String(Math.round(dy * 10) / 10);
      if (text.getAttribute('y') !== ty || (text.getAttribute('x') || '0') !== tx) {
        text.setAttribute('y', ty);
        text.setAttribute('x', tx);
        node.querySelector('line').setAttribute('y2', dy > 0 ? dy - 8 : dy + 3);
      }
    }
    this.spreadHomeDots(homeDots);
  }

  // Homeland dots of neighbouring small homelands (Netherlands / Belgium / France / UK on a
  // phone world map) are nudged apart so each colour can be seen, with a fine leader line
  // back to the true label point. Display only; the anchor itself never moves.
  spreadHomeDots(nodes) {
    const MIN = 9;
    const items = nodes.map(node => ({ node, f: node.__data__, x: node.__data__.screen[0], y: node.__data__.screen[1], ox: 0, oy: 0,
      fixed: !node.classList.contains('is-dot') }));
    for (let pass = 0; pass < 24 && items.length > 1; pass++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        let vx = (b.x + b.ox) - (a.x + a.ox), vy = (b.y + b.oy) - (a.y + a.oy);
        let d = Math.hypot(vx, vy);
        if (d >= MIN) continue;
        if (a.fixed && b.fixed) continue;
        if (d < 0.01) { vx = 1; vy = -0.6; d = Math.hypot(vx, vy); }
        const push = (MIN - d) / (a.fixed || b.fixed ? 1 : 2) + 0.05;
        if (!a.fixed) { a.ox -= vx / d * push; a.oy -= vy / d * push; }
        if (!b.fixed) { b.ox += vx / d * push; b.oy += vy / d * push; }
        moved = true;
      }
      if (!moved) break;
    }
    const nudged = new Set();
    for (const it of items) {
      const off = Math.hypot(it.ox, it.oy) > 0.5 ? [Math.round(it.ox * 10) / 10, Math.round(it.oy * 10) / 10] : null;
      if (!off) continue;
      nudged.add(it.node);
      it.f.nudge = off;
      const { node } = it;
      for (const c of node.querySelectorAll('.history-dot, .history-hit')) { c.setAttribute('cx', off[0]); c.setAttribute('cy', off[1]); }
      // A dot with its own name on a leader keeps that leader; others get one to the anchor.
      if (node.classList.contains('is-dot')) {
        const line = node.querySelector('line');
        line.setAttribute('x2', off[0]); line.setAttribute('y2', off[1]);
        node.classList.toggle('is-nudged', Math.hypot(off[0], off[1]) > 2.5);
      }
    }
    for (const node of this.labelNodes?.nodes() || []) {
      if (nudged.has(node) || !node.__data__?.nudge) continue;
      const f = node.__data__;
      f.nudge = null;
      node.classList.remove('is-nudged');
      for (const c of node.querySelectorAll('.history-dot, .history-hit')) { c.removeAttribute('cx'); c.removeAttribute('cy'); }
      const line = node.querySelector('line');
      line.removeAttribute('x2');
      if (f.dy !== undefined) line.setAttribute('y2', f.dy > 0 ? f.dy - 8 : f.dy + 3); else line.removeAttribute('y2');
    }
  }

  // Small-unit dots win over large polygons and labels: a click within a dot's hit radius
  // resolves by distance to the dot centres. Ambiguous clicks (coinciding or very close
  // anchors, e.g. West Bank / Israel, Saint Martin / Sint Maarten) open a small chooser.
  dotCandidates(event) {
    if (!this.labelOrder) return [];
    const [mx, my] = this.d3.pointer(event, this.app.el.svgNode);
    const out = [];
    for (const node of this.labelOrder) {
      const f = node.__data__;
      if (!f.screen || !f.inView || node.classList.contains('is-offscreen')) continue;
      if (!node.classList.contains('is-dot') && !node.classList.contains('is-tiny')) continue;
      const d = Math.hypot(f.screen[0] + (f.nudge?.[0] || 0) - mx, f.screen[1] + (f.nudge?.[1] || 0) - my);
      if (d <= (f.hitR || 10)) out.push({ f, d, node });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  // The territory shape under a pointer event, when it is big enough on screen to be the
  // obvious target (≥ 400 px²); null otherwise.
  territoryAt(event) {
    if (!Number.isFinite(event.clientX) || !document.elementsFromPoint) return null;
    const k = this.app.transform?.k || 1;
    for (const node of document.elementsFromPoint(event.clientX, event.clientY)) {
      if (!node.classList?.contains('history-territory')) continue;
      if (node.closest('.history-frame') !== this.group?.node()) continue;
      const feature = node.__data__;
      if (!feature?.properties) return null;
      return (this.pathFor(feature).area || 0) * k * k >= 400 ? { feature, node } : null;
    }
    return null;
  }

  bindDotClicks() {
    if (this.dotClicksBound) return;
    this.dotClicksBound = true;
    this.app.el.svgNode.addEventListener('click', event => {
      if (this.app.root.dataset.history !== 'ready' || this.app.state.act !== 1) return;
      const c = this.dotCandidates(event);
      if (!c.length) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      // A tap on the body of a large territory opens that territory, not a neighbour whose
      // generous dot target happens to reach over it (Nepal's dot over central India on a
      // phone world map). Only a tap right on a dot (≤ 6 px) picks the dot there.
      const under = this.territoryAt(event);
      if (under && c[0].d > 6 && !c.some(x => x.f.properties.id === under.feature.properties.id)) {
        this.openDetails(under.feature, under.node);
        return;
      }
      const ambiguous = c.length > 1 && (c[1].d - c[0].d < 2 || (c[0].d > 4 && c[1].d - c[0].d < 6));
      if (ambiguous) this.openChooser(c.slice(0, 6), event);
      else this.openDetails(c[0].f, c[0].node);
    }, true);
  }

  openChooser(cands, event) {
    this.closeChooser();
    const stage = this.app.el.stage.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'history-chooser';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Several territories here');
    const head = document.createElement('p');
    head.textContent = 'Several territories here';
    box.append(head);
    for (const { f, node } of cands) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = this.nameOf(f);
      b.addEventListener('click', e => { e.stopPropagation(); this.closeChooser(); this.openDetails(f, node); });
      box.append(b);
    }
    for (const type of ['pointerdown', 'wheel', 'click']) box.addEventListener(type, e => e.stopPropagation());
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); this.closeChooser(true); } });
    this.app.el.stage.append(box);
    const w = box.offsetWidth, h = box.offsetHeight;
    const x = Math.max(8, Math.min(stage.width - w - 8, event.clientX - stage.left + 12));
    const y = Math.max(8, Math.min(stage.height - h - 8, event.clientY - stage.top - h / 2));
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    this.chooser = box;
    this.chooserFrom = document.activeElement;
    box.querySelector('button').focus({ preventScroll: true });
    this.chooserOff = e => { if (!box.contains(e.target)) this.closeChooser(); };
    setTimeout(() => window.addEventListener('pointerdown', this.chooserOff, true));
  }

  closeChooser(restore = false) {
    if (!this.chooser) return;
    this.chooser.remove();
    this.chooser = null;
    window.removeEventListener('pointerdown', this.chooserOff, true);
    if (restore && this.chooserFrom?.isConnected) this.chooserFrom.focus({ preventScroll: true });
  }

  // Several dots can overlap at world view: pick the one nearest the pointer.
  nearestDot(event) {
    if (!this.labelOrder) return null;
    const [mx, my] = this.d3.pointer(event, this.app.el.svgNode);
    let best = null, bestD = Infinity;
    for (const node of this.labelOrder) {
      const f = node.__data__;
      if (!f.screen || !f.inView || node.classList.contains('is-offscreen')) continue;
      if (!node.classList.contains('is-dot') && !node.classList.contains('is-tiny')) continue;
      const r = f.hitR || 10;
      const d = Math.hypot(f.screen[0] + (f.nudge?.[0] || 0) - mx, f.screen[1] + (f.nudge?.[1] || 0) - my);
      if (d <= r && d < bestD) { best = f; bestD = d; }
    }
    return best;
  }

  // ── Legend ────────────────────────────────────────────────────────────────
  // Every core empire shows two swatches, keyed once in a header row: Homeland (deep wash)
  // and Territory (light wash). Every other state the map can show has its own row.
  renderLegend() {
    const { legend } = this.app.el;
    const { features, source, snapshotDate } = this.frame;
    legend.innerHTML = `<div class="lg-head"><span class="lg-act">Act I · Formal Independence</span>
      <span class="lg-title">Who administers the territory</span></div>
      <ul class="lg-list history-legend-list"></ul><div class="lg-foot history-credit"></div>
      <label class="history-picker">Find a territory <select><option value="">Select territory</option></select></label>`;
    const list = legend.querySelector('ul');
    const powers = new Map();            // display name → { id, name, color, home }
    const seen = new Set();
    const addPower = id => {
      const d = this.display(id);
      if (d.id === 'other') { seen.add('other'); return; }
      if (!powers.has(d.name)) powers.set(d.name, { id, name: d.name, color: d.color, home: d.home });
    };
    for (const { properties: p } of features) {
      const home = this.homeOf(p);
      if (home) { addPower(home); continue; }
      if (p.status === 'occupied') seen.add('occupied');
      if (p.status === 'independent') seen.add('independent');
      else if (!p.status || p.status === 'unknown') seen.add('unverified');
      else if (OTHER_STATUSES.has(p.status)) seen.add('disputed');
      else if (p.administeringPower) addPower(p.administeringPower);
      else seen.add('unassigned');
    }
    const swatch = (fills, cls = '') => {
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', `0 0 ${fills.length * 15} 14`);
      svg.setAttribute('class', `history-swatch${fills.length > 1 ? ' is-pair' : ''}${cls ? ` ${cls}` : ''}`);
      svg.setAttribute('aria-hidden', 'true');
      fills.forEach((fill, i) => {
        const rect = document.createElementNS(SVG, 'rect');
        rect.setAttribute('x', String(i * 15));
        rect.setAttribute('width', '15');
        rect.setAttribute('height', '14');
        rect.setAttribute('fill', fill);
        svg.append(rect);
      });
      if (fills.length > 1) {
        const line = document.createElementNS(SVG, 'line');
        line.setAttribute('x1', '15'); line.setAttribute('x2', '15'); line.setAttribute('y1', '0'); line.setAttribute('y2', '14');
        line.setAttribute('class', 'history-swatch-split');
        svg.append(line);
      }
      return svg;
    };
    const row = (key, mark, text, extra = {}) => {
      const item = document.createElement('li');
      item.className = `lg-row history-row-${key}`;
      if (extra.power) item.dataset.power = extra.power;
      const label = document.createElement('span');
      label.className = 'history-row-name';
      label.textContent = text;
      item.append(mark, label);
      if (extra.sr) {
        const sr = document.createElement('span');
        sr.className = 'history-sr';
        sr.textContent = extra.sr;
        item.append(sr);
      }
      list.append(item);
      return item;
    };
    const span = cls => {
      const node = document.createElement('span');
      node.className = `history-swatch ${cls}`;
      node.setAttribute('aria-hidden', 'true');
      return node;
    };
    if (powers.size) {
      const head = document.createElement('li');
      head.className = 'lg-row history-key-head';
      head.innerHTML = '<span class="history-key-cap is-home">Homeland</span><span class="history-key-sample"></span><span class="history-key-cap is-territory">Territory</span>';
      head.querySelector('.history-key-sample').append(swatch(['#6f6559', '#ddd5c4'], 'is-sample'));
      list.append(head);
    }
    for (const p of [...powers.values()].sort((x, y) => x.name.localeCompare(y.name))) {
      row('power', swatch([p.home, p.color]), p.name, { power: p.id, sr: ' · homeland (deep) and territory (light)' });
    }
    // Outline-only homeland mapping (e.g. Germany around the FRG and GDR): paper with a charcoal edge.
    for (const id of new Set(features.map(d => this.outlineOf(d.properties)).filter(Boolean))) {
      const reg = this.registry.get(id) || {};
      const mark = swatch([this.app.theme.palette.independent], 'history-outline-key');
      mark.style.setProperty('--history-outline', this.display(id).home);
      row('outline', mark, reg.outlineLegend || `${this.powerName(id)} (outlined)`, { power: id, sr: ' · units outlined in this homeland colour, not filled' });
    }
    if (seen.has('other')) row('other', swatch([this.display('other').color]), this.display('other').name, { sr: ' · territory; homeland not coloured' });
    if (seen.has('independent')) row('independent', swatch([this.app.theme.palette.independent]), 'Independent');
    if (seen.has('occupied')) row('occupied', span('history-occupied-key'), 'Occupied (hatched)', { sr: ' · light wash of the occupying power under an ink hatch' });
    if (seen.has('disputed')) row('disputed', span('history-disputed-key'), 'Disputed or indeterminate');
    if (seen.has('unverified')) row('unverified', swatch([UNVERIFIED]), 'Status unverified');
    if (seen.has('unassigned')) row('unassigned', swatch([UNKNOWN]), 'Administration unassigned');
    row('norecord', span('history-norecord-key'), 'No record in this source');
    if (features.some(d => this.isSettler(d.properties))) row('settler', span('history-settler-key'), 'Settler-colonial state');
    // Present only when this frame arrived with change marks; names the other snapshot, not a year.
    if (this.changeInfo) {
      const other = this.changeInfo.from === snapshotDate ? this.changeInfo.to : this.changeInfo.from;
      row('changed', span('history-changed-key'), `Outline: differs from ${other}`,
        { sr: ` · drawn briefly on units that changed between the ${this.changeInfo.from} and ${this.changeInfo.to} snapshots` });
    }
    const credit = legend.querySelector('.history-credit');
    setSource(credit, source);
    credit.prepend(`${this.frame.snapshotLabel || snapshotDate} · `);
    if (source.license) {
      const license = document.createElement('span');
      setSource(license, { label: source.license, url: source.licenseUrl });
      credit.append(' · ', license);
    }
    const picker = legend.querySelector('select');
    for (const f of features.slice().sort((x, y) => this.nameOf(x).localeCompare(this.nameOf(y)))) {
      picker.add(new Option(this.nameOf(f), f.properties.id));
    }
    picker.addEventListener('change', () => {
      const feature = features.find(d => d.properties.id === picker.value);
      picker.selectedIndex = 0;
      if (feature) this.openDetails(feature, picker);
    });
  }

  // ── Territory details ──────────────────────────────────────────────────────
  openDetails(feature, from) {
    if (this.app.root.dataset.history !== 'ready' || !this.frame) return;
    const { state, regionById } = this.app;
    const { properties: p } = feature;
    const frame = this.frame;
    const power = this.powers.get(p.administeringPower);
    const homeId = this.homeOf(p);
    const home = homeId && this.display(homeId);
    const $ = s => this.details.querySelector(s);
    this.origin = from;
    $('.history-when').textContent = frame.snapshotLabel || `Map date ${frame.snapshotDate}${frame.snapshotPrecision === 'year' ? ' (year)' : ''}`;
    const name = this.nameOf(feature);
    $('h2').textContent = name;
    const status = p.statusLabel || p.status;
    $('.history-status').textContent = status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Status unassigned';
    const shared = power && this.display(p.administeringPower).id === 'other' ? ' (shown as Other administrator)' : '';
    const powerSource = power && power.sourceName && power.sourceName !== power.name ? ` (source: ${power.sourceName})` : '';
    $('.history-power').textContent = power ? `Administering power · ${power.name}${powerSource}${shared}` : '';
    const outlined = !home && this.outlineOf(p);
    $('.history-home').textContent = home ? `Homeland of ${home.name} (colour mapping in act1-frames.json, for review)`
      : outlined ? `Outlined in the homeland colour of ${this.powerName(outlined)}, not filled (outline mapping in act1-frames.json, for review)` : '';
    // The source's own name stays visible whenever the display name differs from it.
    $('.history-source-name').textContent = name !== p.name ? `Source name · ${p.name} (display name for review)` : '';
    const source = $('.history-source');
    setSource(source, p.source || frame.source);
    if (source.childNodes.length) source.prepend('Source · ');
    if (!p.source && frame.source.license) {
      const license = document.createElement('span');
      setSource(license, { label: frame.source.license, url: frame.source.licenseUrl });
      source.append(' · ', license);
    }
    $('.history-record').textContent = p.sourceRecord ? `Record · ${p.sourceRecord}` : '';
    const notes = $('.history-notes');
    notes.replaceChildren(...(Array.isArray(p.review) ? p.review : []).map(text => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    $('.history-review-flag').hidden = !frame.review;
    this.details.hidden = false;
    this.fillChange(feature);
    this.app.root.classList.add('has-history-details');
    this.placeDetails();
    this.details.querySelector('button').focus({ preventScroll: true });
    this.shapes.selectAll('.history-frame:not(.is-outgoing) .history-territory').classed('is-selected', d => d.properties.id === p.id);
    this.labelNodes?.classed('is-selected', d => d.properties.id === p.id);
    this.chromeAt = 0;
    this.app.emit('territory', {
      id: p.id, name, sourceName: p.name, powerId: p.administeringPower || homeId || null, homeOf: homeId || null,
      powerName: this.powerName(homeId || p.administeringPower) || null,
      isHome: !!homeId, year: state.year, snapshotDate: frame.snapshotDate,
    });
    const anchor = p.label || this.d3.geoCentroid(feature);
    const region = regionById.get(p.regionId) || (frame.review && this.regionFor(feature, anchor));
    if (region && state.regionId !== region.id) this.app.flyToRegion(region.id, anchor);
    else this.layoutLabels();
  }

  // Camera region for a territory without a regionId: among the regions whose box holds the
  // label point, the one that frames most of the territory's own bounds (so Russia, labelled at
  // its capital, opens on Russia & Central Asia rather than Europe). Ties keep list order.
  regionFor(feature, anchor) {
    const inBox = ({ bbox }) => anchor[0] >= bbox[0] && anchor[0] <= bbox[2] && anchor[1] >= bbox[1] && anchor[1] <= bbox[3];
    const candidates = this.app.regions.filter(inBox);
    if (candidates.length < 2) return candidates[0] || null;
    const [[w, s], [e, n]] = this.d3.geoBounds(feature);
    const spans = w <= e ? [[w, e]] : [[w, 180], [-180, e]];
    const overlap = ({ bbox }) => {
      const dy = Math.max(0, Math.min(n, bbox[3]) - Math.max(s, bbox[1]));
      return spans.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, bbox[2]) - Math.max(a, bbox[0])), 0) * dy;
    };
    let best = candidates[0], score = overlap(best);
    for (const r of candidates.slice(1)) { const v = overlap(r); if (v > score + 1e-9) { best = r; score = v; } }
    return best;
  }

  // "Changed between the A and B snapshots: …" and "<status> from <record start>", against the
  // previous keyframe of the same source family (loaded on demand; the card updates if still open).
  fillChange(feature) {
    const frame = this.frame;
    const when = this.details.querySelector('.history-when');
    const line = this.details.querySelector('.history-delta');
    const base = frame.snapshotLabel || `Map date ${frame.snapshotDate}${frame.snapshotPrecision === 'year' ? ' (year)' : ''}`;
    when.textContent = base;
    line.textContent = '';
    const prev = this.previousKeyframe();
    if (!prev) return;
    const apply = previous => {
      if (this.frame !== frame || this.details.hidden || this.details.dataset.id !== feature.properties.id) return;
      const change = this.describeChange(feature, previous, frame);
      when.textContent = change?.since ? `${base} · ${change.since}` : base;
      line.textContent = change?.text || '';
      this.placeDetails();
    };
    this.details.dataset.id = feature.properties.id;
    if (prev.frame) apply(prev.frame);
    else this.load(prev.file).then(apply).catch(() => {});
  }

  // Phone: the Back button moves above the details sheet so it is never covered.
  placeDetails() {
    const h = this.details.hidden ? 0 : this.details.offsetHeight;
    this.app.root.style.setProperty('--history-details-h', `${h}px`);
  }

  closeDetails(restoreFocus = false) {
    if (this.details.hidden) return false;
    this.details.hidden = true;
    this.app.root.classList.remove('has-history-details');
    this.placeDetails();
    this.shapes.selectAll('.history-territory').classed('is-selected', false);
    this.labelNodes?.classed('is-selected', false);
    if (restoreFocus && this.origin?.isConnected) this.origin.focus({ preventScroll: true });
    this.origin = null;
    this.chromeAt = 0;
    this.app.emit('territory-close');
    return true;
  }

  // ── Lab panel (?lab=1 or the L key): transition previews and experiments ──
  buildLab() {
    const lab = document.createElement('section');
    lab.className = 'history-lab';
    lab.setAttribute('aria-label', 'Lab');
    lab.hidden = new URLSearchParams(location.search).get('lab') !== '1';
    lab.innerHTML = `<div class="history-lab-head"><strong>Lab</strong><span>Act I frame switches</span>
      <button type="button" class="history-lab-close" aria-label="Close lab">×</button></div>
      <div class="history-lab-buttons">
        <button type="button" data-pair="1763,1826">Preview 1763 ⇄ 1826</button>
        <button type="button" data-pair="1950,1960">Preview 1950 ⇄ 1960</button>
        <button type="button" data-pair="1950,1960" data-region="west-africa" data-name="West Africa">Preview West Africa 1950 ⇄ 1960</button>
        <button type="button" data-pair="1975,1991">Preview 1975 ⇄ 1991</button>
        <button type="button" data-pair="1945,1950" data-region="europe" data-name="Europe">Preview Europe 1945 ⇄ 1950</button>
        <button type="button" data-pair="1975,1991" data-region="europe" data-name="Europe">Preview Europe 1975 ⇄ 1991</button>
      </div>
      <label class="history-lab-check"><input type="checkbox" class="history-lab-slow"> Slow ×3</label>
      <p class="history-lab-status" aria-live="polite"></p>`;
    for (const type of ['pointerdown', 'wheel', 'click']) lab.addEventListener(type, e => e.stopPropagation());
    lab.querySelector('.history-lab-close').addEventListener('click', () => this.toggleLab(false));
    lab.querySelector('.history-lab-slow').addEventListener('change', e => { this.slow = e.target.checked ? 3 : 1; });
    lab.querySelectorAll('[data-pair]').forEach(button => button.addEventListener('click', () => {
      const [a, b] = button.dataset.pair.split(',').map(Number);
      this.preview(a, b, button.dataset.region || null);
    }));
    this.lab = lab;
    this.app.root.append(lab);
    window.addEventListener('keydown', e => {
      if (e.key !== 'l' && e.key !== 'L') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, textarea, [contenteditable]')) return;
      this.toggleLab();
    });
  }

  toggleLab(on = this.lab.hidden) {
    this.lab.hidden = !on;
    if (!on) this.stopPreview();
    this.chromeAt = 0;
  }

  // Lab button text: "Preview [Region ]A ⇄ B" / "Stop [Region ]A ⇄ B".
  static labLabel(button, verb) {
    return `${verb} ${button.dataset.name ? `${button.dataset.name} ` : ''}${button.dataset.pair.replace(',', ' ⇄ ')}`;
  }

  // Loops A → B → A. With a region, the camera first flies there and then stays still.
  async preview(a, b, region = null) {
    const key = `${region ? `${region}:` : ''}${a},${b}`;
    if (this.previewing?.key === key) { this.stopPreview(); return; }
    this.stopPreview();
    const app = this.app;
    app.stop();
    const token = { key, stopped: false };
    this.previewing = token;
    this.lab.querySelectorAll('[data-pair]').forEach(button => {
      const on = `${button.dataset.region ? `${button.dataset.region}:` : ''}${button.dataset.pair}` === key;
      button.classList.toggle('is-on', on);
      button.textContent = HistoricalMap.labLabel(button, on ? 'Stop' : 'Preview');
    });
    const set = year => { this.previewSetting = true; try { if (app.state.act !== 1) app.setAct(1); app.setYear(year); } finally { this.previewSetting = false; } };
    const flight = region && this.app.regionById.has(region) ? this.app.flyToRegion(region, null) : null;
    await Promise.allSettled([a, b].map(y => this.entryFor(y)?.file).filter(Boolean).map(f => this.load(f)).concat(flight || []));
    if (token.stopped) return;
    let target = a;
    set(a);
    await this.settled();
    while (!token.stopped) {
      // Each result is held like a normal play frame (cfg.timing.hold), so it can be read.
      await sleep((this.app.cfg.timing?.hold ?? 4000) * this.slow);
      if (token.stopped) break;
      target = target === a ? b : a;
      set(target);
      await this.settled();
    }
  }

  stopPreview() {
    if (!this.previewing) return;
    this.previewing.stopped = true;
    this.previewing = null;
    this.lab.querySelectorAll('[data-pair]').forEach(button => {
      button.classList.remove('is-on');
      button.textContent = HistoricalMap.labLabel(button, 'Preview');
    });
  }

  updateLabStatus(info) {
    if (!this.lab) return;
    const m = this.metrics.at(-1);
    const parts = [`${info.from ? `${info.from} → ` : ''}${info.to}`, info.mode];
    if (info.mode === 'local') parts.push(`${info.kept} kept (fill), ${info.faded} out, ${info.added} in`);
    if (m) parts.push(`${m.loadMs != null ? `load ${m.loadMs} ms · parse ${m.parseMs} ms · ` : 'cached · '}render ${m.renderMs} ms`);
    this.lab.querySelector('.history-lab-status').textContent = parts.join(' · ');
  }
}
