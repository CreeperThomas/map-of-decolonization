// ─────────────────────────────────────────────────────────────────────────────
// STYLE 1 — Atlas of Realms
// An operable historical atlas: political tints over a painted relief, a layered
// sea (deep gradient, coastal shelf, engraved swell), a strong border hierarchy
// (realm frontiers vs internal lines), region and sea names set in map space,
// numbered seals as markers and an atlas-plate card on an ink leader line.
// All drawing, icons and textures are original.
// ─────────────────────────────────────────────────────────────────────────────
import { statusFor } from '../../shared/demo-data.js';
import { reliefWorld, paperTile } from './textures.js';

const d3 = window.d3;
const SVGNS = 'http://www.w3.org/2000/svg';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

const INK = '#2b1d12';
const ADMIN = { A: '#b4483a', B: '#4c6fb0', C: '#4f8a4a', D: '#d49a2a', E: '#8b5b9e' };
const HOME = { A: '#8a3024', B: '#33508c', C: '#356a33', D: '#a5731b', E: '#6a3f7d' };
const TRADE = d3.interpolateRgbBasis(['#f0d78e', '#e6a95c', '#c9673c', '#93321f', '#561a12']);

// Region names: position, width factor and curvature (map space, curved on arcs).
const REGION_LABELS = {
  'west-africa': { at: [-3, 15.5], w: 0.5, bend: 0.09 },
  'central-southern-africa': { at: [20, -12], w: 0.52, bend: -0.07, lines: ['Central &', 'Southern Africa'] },
  'east-africa': { at: [42, 4], w: 0.42, bend: 0.08, lines: ['East Africa &', 'Indian Ocean'] },
  'north-africa-west-asia': { at: [31, 26.5], w: 0.4, bend: 0.06, lines: ['North Africa', '& West Asia'] },
  'south-asia': { at: [79, 20.5], w: 0.38, bend: 0.08 },
  'southeast-asia': { at: [110, 9], w: 0.6, bend: -0.07 },
  'caribbean': { at: [-90, 21], w: 0.5, bend: 0.08, lines: ['Caribbean &', 'Central America'] },
  'south-america': { at: [-55, -9], w: 0.5, bend: 0.1 },
  'north-america': { at: [-100, 50], w: 0.55, bend: 0.07 },
  'europe': { at: [22, 58], w: 0.42, bend: 0.07 },
  'north-east-asia': { at: [100, 54], w: 0.5, bend: 0.06, lines: ['Russia, Central', '& East Asia'] },
  'oceania': { at: [134, -25], w: 0.55, bend: 0.08 },
};
const SEAS = [
  { t: 'Atlantic Ocean', at: [-40, 30], fs: 7, big: true }, { t: 'South Atlantic', at: [-17, -30], fs: 6, big: true },
  { t: 'Indian Ocean', at: [78, -22], fs: 7, big: true }, { t: 'Pacific Ocean', at: [-135, 2], fs: 8, big: true },
{ t: 'Southern Ocean', at: [40, -55], fs: 5, big: true },
  { t: 'Mediterranean Sea', at: [18, 34.3], fs: 2.5 }, { t: 'Caribbean Sea', at: [-75, 14.2], fs: 2.6 },
  { t: 'Gulf of Guinea', at: [2.5, 1.6], fs: 2.2 }, { t: 'Arabian Sea', at: [64, 15], fs: 2.8 },
  { t: 'Bay of Bengal', at: [88.5, 14.5], fs: 2.4 }, { t: 'South China Sea', at: [114, 13.5], fs: 2.1 },
  { t: 'Gulf of Mexico', at: [-90, 25], fs: 2.3 }, { t: 'Coral Sea', at: [155, -17], fs: 2.5 },
  { t: 'Java Sea', at: [111.5, -5.0], fs: 1.4 }, { t: 'Red Sea', at: [38.6, 20.2], fs: 1.2 },
  { t: 'Mozambique Channel', at: [41.3, -19.5], fs: 1.2 }, { t: 'Tasman Sea', at: [160, -38], fs: 2.3 },
  { t: 'Hudson Bay', at: [-86, 59], fs: 2.3 }, { t: 'North Sea', at: [3.5, 56], fs: 1.6 },
];

// Approximate mountain belts (lon, lat) for hand-placed hachure glyphs.
const RANGES = [
  [[-75, 10], [-77, 3], [-78.5, -2], [-76.5, -10], [-72, -15], [-68.5, -20], [-68.5, -27], [-70, -33], [-71, -40], [-72.5, -47], [-73, -52]],
  [[-160, 62], [-150, 63], [-142, 62], [-135, 60], [-126, 55], [-118, 50], [-112, 45], [-108, 40], [-106, 35], [-105, 31]],
  [[-106, 28], [-103, 22], [-99, 18.5], [-95, 16.5]], [[-90, 15], [-86, 13.5], [-84, 10]],
  [[-84, 34.5], [-80.5, 37.5], [-77.5, 40], [-74, 42.5], [-70, 45]],
  [[5.8, 44.5], [7.3, 46], [10, 46.5], [13, 47], [15.5, 47.3]], [[-1.5, 43], [1, 42.7], [2.8, 42.5]],
  [[-9, 30.5], [-6, 32], [-3, 33.5], [1, 35.2], [5, 36], [8.5, 36.3]],
  [[38, 44], [42, 43], [46, 42], [49, 40.8]], [[45, 36], [48, 33], [51, 30], [55, 28.2], [58, 27]],
  [[50, 36.5], [55, 37.2], [60, 36], [66, 35], [70, 35.5]],
  [[72, 35.5], [76, 34], [80, 31], [84, 28.8], [88, 27.8], [92, 28], [95.5, 29]],
  [[70, 41], [76, 42], [80, 42.5], [86, 43], [92, 43.3]], [[77, 36.5], [84, 36], [92, 35.5], [98, 35]],
  [[98.5, 32], [99, 27], [100, 22.5]], [[59, 51], [59, 56], [60, 60], [61, 65], [64, 68]],
  [[36.5, 7], [38, 9.5], [39, 12], [38.6, 14.5]], [[36, 2], [36.5, -2], [35, -6], [34, -9], [34.5, -12]],
  [[27, -31], [29, -29.5], [30.5, -27]], [[145.3, -16], [146.5, -20], [148.5, -25], [150.5, -29], [149.5, -34], [147, -37]],
  [[6, 59], [8, 62], [12, 65], [16, 68], [19, 69.5]], [[18, 49.5], [22, 49], [25, 47.5], [25.5, 45.5], [22.5, 45]],
  [[30, 37], [34, 37.2], [37, 38], [41, 39]], [[36, 28], [39, 23], [42, 18], [44, 14]],
  [[167, -46], [170, -43.5], [172.5, -42]], [[137, -4], [141, -5], [144, -6], [147, -7.6]],
  [[-48.5, -25.5], [-44.5, -22.3], [-41.5, -19]], [[131, 32], [135, 34.5], [138, 36], [140, 39], [141, 42]],
  [[105, 19.5], [107, 16], [108, 13]], [[-12.5, 11.5], [-10.5, 9.5], [-8.6, 8]],
  [[4.5, 23.5], [6.5, 23]], [[17.5, 21.5], [18.5, 20.5]], [[47.4, -13.5], [47.4, -18], [46.6, -22], [45.8, -24]],
  [[88, 49], [92, 47.5], [97, 46]], [[95, 26], [94, 23], [93, 20]], [[-4, 9.5], [-2, 9]],
  [[12, 6.5], [13.5, 5.5], [10.5, 4.6]], [[-72, 9], [-71, 6], [-73.5, 4]],
];

function roman(i) { return ROMAN[i] || String(i + 1); }

function realmKey(c) {
  const st = statusFor(c, 1);
  if (st.kind === 'home' || st.kind === 'colony') return `P:${st.power}`;
  return `C:${c.id}`;
}

function mountainPath(projection) {
  const rand = (() => { let s = 1923; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  let d = '', sh = '';
  for (const line of RANGES) {
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.round(len / 0.75));
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      for (let s = 0; s < steps; s++) {
        for (let row = -1; row <= 1; row++) {
          if (row !== 0 && rand() < 0.45) continue;
          const t = (s + rand() * 0.6) / steps;
          const off = row * 0.85 + (rand() - 0.5) * 0.5;
          const lon = a[0] + (b[0] - a[0]) * t + nx * off, lat = a[1] + (b[1] - a[1]) * t + ny * off;
          const p = projection([lon, lat]); if (!p) continue;
          const sz = (row === 0 ? 1.15 : 0.8) * (0.85 + rand() * 0.35);
          const [x, y] = p;
          d += `M${(x - sz).toFixed(2)},${(y + sz * 0.45).toFixed(2)}L${x.toFixed(2)},${(y - sz * 0.75).toFixed(2)}L${(x + sz).toFixed(2)},${(y + sz * 0.45).toFixed(2)}`;
          sh += `M${x.toFixed(2)},${(y - sz * 0.6).toFixed(2)}L${(x + sz * 0.35).toFixed(2)},${(y + sz * 0.4).toFixed(2)}`;
        }
      }
    }
  }
  return { d, sh };
}

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

// Small original ornaments.
const CORNER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 22V8a6 6 0 0 1 6-6h14" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5 22V10a5 5 0 0 1 5-5h12" fill="none" stroke="currentColor" stroke-width=".6"/><circle cx="8.5" cy="8.5" r="1.6" fill="currentColor"/></svg>`;
const COMPASS = `<svg viewBox="-50 -50 100 100" aria-hidden="true">
  <circle r="31" fill="none" stroke="${INK}" stroke-width=".8"/><circle r="27.5" fill="none" stroke="${INK}" stroke-width=".4" stroke-dasharray="1.2 2.2"/>
  <g fill="${INK}" opacity=".55"><path d="M0-24 4 0 0 24-4 0Z" transform="rotate(45)"/><path d="M0-24 4 0 0 24-4 0Z" transform="rotate(-45)"/></g>
  <path d="M0-40 6 0H-6Z" fill="#8a3024"/><path d="M0-40 0 0H-6Z" fill="#5e1d14"/>
  <path d="M0 40 6 0H-6Z" fill="#efe4c6" stroke="${INK}" stroke-width=".6"/>
  <path d="M-36 0 0 5V-5Z" fill="#efe4c6" stroke="${INK}" stroke-width=".6"/><path d="M36 0 0 5V-5Z" fill="${INK}"/>
  <circle r="3.2" fill="#d8b45a" stroke="${INK}" stroke-width=".8"/>
  <text y="-43" text-anchor="middle" font-family="Cinzel" font-size="9" font-weight="700" fill="${INK}">N</text>
</svg>`;
const BACK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3.5 12h17M12 3.5c-3 3-3 14 0 17M12 3.5c3 3 3 14 0 17" fill="none" stroke="currentColor" stroke-width=".9"/></svg>`;

function swatch(fill, extra = '') {
  return `<span class="lg-swatch"><svg viewBox="0 0 22 14"><rect width="22" height="14" fill="${fill}"/>${extra}<rect x=".5" y=".5" width="21" height="13" fill="none" stroke="${INK}" stroke-opacity=".55"/></svg></span>`;
}
const SETTLER_SW = (base) => swatch(base, '<g stroke="#2b1d12" stroke-opacity=".6" stroke-width=".9"><path d="M0 3H22M0 6.5H22M0 10H22M0 13.5H22"/></g>');
const NODATA_SW = swatch('#d6cdb8', '<g stroke="#5b4630" stroke-opacity=".75" stroke-width=".9"><path d="M-2 6 6-2M-2 14 14-2M6 14 22-2M14 14 24 4"/></g>');
const ZERO_SW = swatch('#faf5e6', '<g fill="none" stroke="#6b5136" stroke-width=".7"><circle cx="4" cy="4" r="1.4"/><circle cx="12" cy="4" r="1.4"/><circle cx="20" cy="4" r="1.4"/><circle cx="8" cy="10" r="1.4"/><circle cx="16" cy="10" r="1.4"/></g>');

const theme = {
  id: 'atlas',
  name: 'Atlas of Realms',
  tagline: 'Grand-strategy atlas: relief-tinted land, heavy borders, labels sprawled across territory.',

  projection: () => d3.geoEqualEarth(),

  palette: {
    admin: ADMIN, home: HOME,
    other: '#9b907a', independent: '#e9ddbd',
    trade: t => TRADE(Math.max(0, Math.min(1, t))),
    zero: 'url(#atlas-zero)', nodata: 'url(#pat-nodata)', na: '#c3cccc',
  },

  worldInsets: (w, h, narrow) => narrow ? { top: 150, right: 8, bottom: 200, left: 8 } : { top: 92, right: 40, bottom: 120, left: 40 },
  regionInsets: (w, h, narrow) => narrow ? { top: 170, right: 24, bottom: 150, left: 24 } : { top: 150, right: 70, bottom: 130, left: 70 },
  cardInsets: (w, h, narrow) => narrow ? { top: 0, right: 0, bottom: 0, left: 0 } : { top: 140, right: 22, bottom: 104, left: 22 },

  camera: {
    duration: 'auto', speed: 0.72, minDuration: 1350, maxDuration: 2100,
    ease: d3.easePolyInOut.exponent(2), rho: 1.5, maxScale: 9, clickBias: 0.4,
    backDuration: 1500, cardPanDuration: 520,
  },
  card: { connector: 'curve', gap: 62, sides: ['right', 'left', 'top', 'bottom'], sheetBreakpoint: 640, sheetMaxRatio: 0.55 },
  labels: { countries: true, regions: false, minArea: 5 },
  text: {
    worldHint: 'Click any land, or a gold seal, to fly into that part of the atlas.',
    regionHint: 'Choose a numbered seal on the map to read its entry.',
    back: 'Back to world',
    sceneNote: 'Demo data · every year shows the same 1960 demo layer',
  },

  defs(defs, ctx) {
    this._paper = paperTile(256);
    defs.html(defs.html() + `
      <radialGradient id="atlas-sea" cx="50%" cy="46%" r="62%">
        <stop offset="0" stop-color="#7fa1ad"/><stop offset=".55" stop-color="#5f8496"/><stop offset="1" stop-color="#3f6175"/>
      </radialGradient>
      <pattern id="atlas-swell" patternUnits="userSpaceOnUse" width="36" height="12">
        <path d="M0 6 Q9 2.2 18 6 T36 6" fill="none" stroke="#e9f1ee" stroke-opacity=".16" stroke-width=".7"/>
      </pattern>
      <pattern id="atlas-zero" patternUnits="userSpaceOnUse" width="7" height="7">
        <rect width="7" height="7" fill="#faf5e6"/><circle cx="1.75" cy="1.75" r="1.05" fill="none" stroke="#6b5136" stroke-width=".55"/><circle cx="5.25" cy="5.25" r="1.05" fill="none" stroke="#6b5136" stroke-width=".55"/>
      </pattern>
    `);
    // Redefine the shared ids: settler = engraved horizontal lining; no data = diagonal hatch.
    defs.select('#pat-settler').remove();
    defs.select('#pat-nodata').remove();
    defs.append(() => {
      const p = el('pattern', { id: 'pat-settler', patternUnits: 'userSpaceOnUse', width: 4, height: 3.2 });
      el('line', { x1: 0, y1: 0.8, x2: 4, y2: 0.8, class: 'pat-settler-line' }, p);
      return p;
    });
    defs.append(() => {
      const p = el('pattern', { id: 'pat-nodata', patternUnits: 'userSpaceOnUse', width: 4.5, height: 4.5, patternTransform: 'rotate(-45)' });
      el('rect', { width: 4.5, height: 4.5, class: 'pat-nodata-bg' }, p);
      el('line', { x1: 0, y1: 0, x2: 0, y2: 4.5, class: 'pat-nodata-line' }, p);
      return p;
    });
  },

  mount(ctx) {
    const { app, root } = ctx;
    root.style.setProperty('--atlas-paper', `url(${this._paper})`);
    const vp = app.viewport.node();
    const before = sel => vp.querySelector(sel);
    // Extra map-space groups slotted into the engine's layer order.
    this.g = {
      sea: el('g', { class: 'atlas-sea' }), relief: el('g', { class: 'atlas-relief' }),
      frontier: el('g', { class: 'atlas-frontier' }), fog: el('g', { class: 'atlas-fog' }),
    };
    vp.insertBefore(this.g.sea, before('.layer-land'));
    vp.insertBefore(this.g.relief, before('.layer-settler'));
    vp.insertBefore(this.g.frontier, before('.mod-coast'));
    vp.insertBefore(this.g.fog, before('.layer-region'));
    this.p = {
      swell: el('path', { class: 'atlas-swell' }, this.g.sea),
      shelfWide: el('path', { class: 'atlas-shelf atlas-shelf-wide' }, this.g.sea),
      shelf: el('path', { class: 'atlas-shelf atlas-shelf-near' }, this.g.sea),
      relief: el('image', { class: 'atlas-relief-img', preserveAspectRatio: 'none' }, this.g.relief),
      mtShade: el('path', { class: 'atlas-mt-shade' }, this.g.relief),
      mt: el('path', { class: 'atlas-mt' }, this.g.relief),
      realm: el('path', { class: 'atlas-realm-border' }, this.g.frontier),
      imperial: el('path', { class: 'atlas-imperial-border' }, this.g.frontier),
      fog: el('path', { class: 'atlas-fog-wash', 'fill-rule': 'evenodd' }, this.g.fog),
      ring: el('path', { class: 'atlas-region-gilt' }, this.g.fog),
    };
    // Meshes are computed once (geometry is fixed; only the projection changes).
    const geoms = ctx.topo.objects.countries;
    const byId = app.byId;
    const key = g => { const c = byId.get(g.properties.id); return c ? realmKey(c) : `C:${g.properties.id}`; };
    this.meshes = {
      land: ctx.topojson.merge(ctx.topo, geoms.geometries),
      realm: ctx.topojson.mesh(ctx.topo, geoms, (a, b) => a !== b && key(a) !== key(b)),
      imperial: ctx.topojson.mesh(ctx.topo, geoms, (a, b) => {
        if (a === b) return false; const ka = key(a), kb = key(b);
        return ka !== kb && (ka.startsWith('P:') || kb.startsWith('P:'));
      }),
    };

    // Painted relief, baked once (land-masked) in the frame of the reference projection.
    this._relief = reliefWorld(d3.geoEqualEarth(), RANGES, this.meshes.land, 2400);
    this.p.relief.setAttribute('href', this._relief.url);

    // Screen chrome: neatline frame, compass rose, flight vignette.
    const add = (cls, htmlStr = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = htmlStr; root.appendChild(d); return d; };
    add('atlas-vignette');
    add('atlas-neatline', '<i></i>');
    add('atlas-compass', COMPASS);
    root.querySelector('.mod-back-icon').innerHTML = BACK_ICON;
    root.querySelector('.mod-finale-text').insertAdjacentHTML('beforebegin', '<div class="atlas-finale-rule"></div>');
    root.querySelector('.mod-finale-text').insertAdjacentHTML('afterend', '<div class="atlas-finale-rule"></div><div class="atlas-finale-sub">Rewinding to 1960 · Act II, Trade Dependence</div>');
    root.querySelector('.mod-header').insertAdjacentHTML('afterbegin', '<span class="atlas-cart-orn" aria-hidden="true"></span>');
    // Key to the plate (numbered list of the region's events) inside the banner.
    this.key = document.createElement('div');
    this.key.className = 'atlas-key';
    root.querySelector('.mod-region-banner').appendChild(this.key);
    this.key.addEventListener('pointerover', e => { const b = e.target.closest('[data-ev]'); this.hint(ctx, b ? b.dataset.ev : null); });
    this.key.addEventListener('pointerout', () => this.hint(ctx, null));
    this.key.addEventListener('click', e => {
      const b = e.target.closest('[data-ev]'); if (!b) return;
      e.stopPropagation();
      const ev = app.eventById.get(b.dataset.ev);
      if (ev && !app.state.flying) app.onMarkerClick(ev);
    });

    // Hover tooltip at world view: names the region and says it can be opened.
    this.tip = add('atlas-tip');
    app.svg.on('pointermove.atlas', e => {
      const id = app.hoverRegion;
      const show = id && app.state.view === 'world' && !app.state.flying && e.pointerType !== 'touch';
      this.tip.classList.toggle('is-on', !!show);
      if (!show) return;
      const r = app.regionById.get(id);
      if (this._tipId !== id) { this._tipId = id; this.tip.innerHTML = `<b>${ctx.esc(r.name)}</b><span>click to open this plate</span>`; }
      const [x, y] = d3.pointer(e, root);
      this.tip.style.transform = `translate(${Math.round(x + 16)}px, ${Math.round(y + 18)}px)`;
    }).on('pointerleave.atlas', () => this.tip.classList.remove('is-on'));

    // ── Engine workarounds (instance-level wraps; see report) ──────────────────
    // 1. Landing frame: keep every local seal clear of the cartouche, legend and
    //    timeline; on phones zoom in on the seals themselves and spread them apart.
    const origRT = app.regionTransform.bind(app);
    app.regionTransform = (id, focus) => this.frameRegion(app, origRT(id, focus), id);
    // 2. Card side: prefer the side whose plate covers no other local seal.
    const origPC = app.positionCard.bind(app);
    app.positionCard = measure => {
      if (measure && app.cardEl && !app.isSheet()) {
        origPC(true);
        app.cfg.card.sides = this.rankSides(app);
      }
      origPC(measure);
    };
    // 3. Phone sheet: always bring the marker into the middle of the map left above the sheet.
    const origECR = app.ensureCardRoom.bind(app);
    app.ensureCardRoom = () => {
      if (!app.cardEl || !app.isSheet()) return origECR();
      const [mx, my] = app.markerScreen(app.state.cardId);
      const free = app.height - app.cardSize[1];
      const ty = Math.max(150, (130 + free) / 2);
      const tx = Math.max(64, Math.min(app.width - 64, mx));
      if (Math.abs(my - ty) < 24 && tx === mx) return;
      const t = app.transform;
      app.stopCamera();
      app.svg.transition('nudge').duration(app.cfg.camera.cardPanDuration).ease(d3.easeCubicOut)
        .call(app.zoom.transform, d3.zoomIdentity.translate(t.x + (tx - mx), t.y + (ty - my)).scale(t.k));
    };
  },

  // Screen rectangle in which local seals may land, plus obstacles to avoid.
  safeArea(app) {
    const W = app.width, H = app.height;
    if (W < 640) return { l: 34, r: W - 34, t: 200, b: H - 150, avoid: [] };
    return { l: 60, r: W - 60, t: 178, b: H - 132, avoid: [[0, H - 340, 350, H], [W - 150, H - 240, W, H]] };
  },

  frameRegion(app, T, id) {
    const evs = app.events.filter(e => e.regionId === id);
    const pts = evs.map(e => app.projection([e.lon, e.lat])).filter(Boolean);
    if (!pts.length) return T;
    const narrow = app.width < 640;
    const S = this.safeArea(app);
    const sw = S.r - S.l, sh = S.b - S.t;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const mx0 = Math.min(...xs), mx1 = Math.max(...xs), my0 = Math.min(...ys), my1 = Math.max(...ys);
    let k = T.k;
    // centre of the current frame in map space
    let cx = (app.width / 2 - T.x) / T.k, cy = ((S.t + S.b) / 2 - T.y) / T.k;
    if (narrow) {
      // phone: zoom until neighbouring seals are ≥ 60 px apart, then centre on the seals
      let dmin = Infinity;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) dmin = Math.min(dmin, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
      if (isFinite(dmin) && dmin > 0) k = Math.max(k, Math.min(app.cfg.camera.maxScale * 1.5, T.k * 1.3, 52 / dmin));
      cx = cx * 0.35 + (mx0 + mx1) / 2 * 0.65; cy = cy * 0.25 + (my0 + my1) / 2 * 0.75;
    }
    // never so close that the seals cannot all fit in the safe area
    const fitK = Math.min((sw - 40) / Math.max(1, mx1 - mx0), (sh - 20) / Math.max(1, my1 - my0));
    k = Math.max(1, Math.min(k, fitK));
    let tx = app.width / 2 - k * cx, ty = (S.t + S.b) / 2 - k * cy;
    // shift so every seal lies inside the safe area
    const sx0 = k * mx0 + tx, sx1 = k * mx1 + tx, sy0 = k * my0 + ty, sy1 = k * my1 + ty;
    if (sx0 < S.l) tx += S.l - sx0; else if (sx1 > S.r) tx -= sx1 - S.r;
    if (sy0 < S.t) ty += S.t - sy0; else if (sy1 > S.b) ty -= sy1 - S.b;
    // and out of the legend / compass corners (move sideways if there is room, else up)
    for (const [ax0, ay0, ax1, ay1] of S.avoid) {
      for (const p of pts) {
        const x = k * p[0] + tx, y = k * p[1] + ty;
        if (x > ax0 - 24 && x < ax1 + 24 && y > ay0 - 24 && y < ay1) {
          const right = ax1 + 30 - x, left = x - (ax0 - 30);
          const maxX = Math.max(...pts.map(q => k * q[0] + tx)), minX = Math.min(...pts.map(q => k * q[0] + tx));
          const minY = Math.min(...pts.map(q => k * q[1] + ty));
          if (ax0 <= 0 && maxX + right <= S.r) tx += right;
          else if (ax1 >= app.width && minX - left >= S.l) tx -= left;
          else ty -= Math.min(y - (ay0 - 30), Math.max(0, minY - S.t));
        }
      }
    }
    return d3.zoomIdentity.translate(tx, ty).scale(k);
  },

  // Rank card sides by how many other local seals the plate would cover.
  rankSides(app) {
    const base = ['right', 'left', 'top', 'bottom'];
    const [mx, my] = app.markerScreen(app.state.cardId);
    const [cw, ch] = app.cardSize;
    const W = app.width, H = app.height, gap = app.cfg.card.gap;
    const ins = app.insets('cardInsets');
    const t = app.transform;
    const seals = app.events.filter(e => e.regionId === app.state.regionId && e.id !== app.state.cardId)
      .map(e => { const p = app.projection([e.lon, e.lat]); return [t.applyX(p[0]), t.applyY(p[1])]; });
    const score = s => {
      let x, y;
      if (s === 'right') { x = mx + gap; y = my - ch * 0.3; }
      if (s === 'left') { x = mx - gap - cw; y = my - ch * 0.3; }
      if (s === 'bottom') { x = mx - cw / 2; y = my + gap; }
      if (s === 'top') { x = mx - cw / 2; y = my - gap - ch; }
      if (s === 'right' || s === 'left') y = Math.max(ins.top, Math.min(H - ins.bottom - ch, y));
      else x = Math.max(ins.left, Math.min(W - ins.right - cw, x));
      const ok = x >= ins.left && x + cw <= W - ins.right && y >= ins.top && y + ch <= H - ins.bottom;
      let c = ok ? 0 : 1000;
      for (const [sx, sy] of seals) if (sx > x - 24 && sx < x + cw + 24 && sy > y - 24 && sy < y + ch + 24) c += 100;
      return c + base.indexOf(s);
    };
    return base.slice().sort((a, b) => score(a) - score(b));
  },

  // Hide country names that collide with seals, ribbons or bigger names.
  cullLabels(ctx) {
    const app = ctx.app;
    const obst = [];
    app.markerSel.filter('.is-local').each(function () {
      const seal = this.querySelector('.atlas-seal'), tag = this.querySelector('.atlas-tag-ribbon');
      [seal, tag].forEach(n => { if (n) { const r = n.getBoundingClientRect(); if (r.width) obst.push([r.left - 3, r.top - 3, r.right + 3, r.bottom + 3]); } });
    });
    ['.mod-region-banner', '.mod-back', '.mod-legend', '.mod-year', '.mod-acts'].forEach(s => {
      const n = app.root.querySelector(s); if (n) { const r = n.getBoundingClientRect(); if (r.width) obst.push([r.left, r.top, r.right, r.bottom]); }
    });
    const cand = [];
    app.labelSel.each(function (d) {
      if (d.kind !== 'country') return;
      const on = this.classList.contains('in-region') && this.classList.contains('is-big-enough');
      if (!on) { this.classList.remove('atlas-culled'); return; }
      cand.push({ n: this, d, r: this.querySelector('text').getBoundingClientRect() });
    });
    cand.sort((a, b) => (b.d.area || 0) - (a.d.area || 0));
    const hit = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
    const placed = [];
    for (const c of cand) {
      const box = [c.r.left - 2, c.r.top - 1, c.r.right + 2, c.r.bottom + 1];
      const bad = obst.some(o => hit(o, box)) || placed.some(p => hit(p, box));
      c.n.classList.toggle('atlas-culled', bad);
      if (!bad) placed.push(box);
    }
  },

  hint(ctx, id) {
    ctx.app.markerSel.classed('is-hinted', d => d.id === id);
  },

  decorate(ctx) {
    const { path, projection, app } = ctx;
    const P = this.p; if (!P) return;
    P.swell.setAttribute('d', path({ type: 'Sphere' }));
    const coast = path(app.coast);
    P.shelfWide.setAttribute('d', coast);
    P.shelf.setAttribute('d', coast);
    // painted relief: one land-masked image over the current projection's sphere
    const [[bx0, by0], [bx1, by1]] = path.bounds({ type: 'Sphere' });
    d3.select(P.relief).attr('x', bx0).attr('y', by0).attr('width', bx1 - bx0).attr('height', by1 - by0);
    const m = mountainPath(projection);
    P.mt.setAttribute('d', m.d);
    P.mtShade.setAttribute('d', m.sh);
    P.realm.setAttribute('d', path(this.meshes.realm));
    P.imperial.setAttribute('d', path(this.meshes.imperial));
    this.sphereD = path({ type: 'Sphere' });
    this.drawLabels(ctx);
    this.updateFog(ctx);
  },

  drawLabels(ctx) {
    const { projection, layers } = ctx;
    const g = layers.maplabels;
    g.selectAll('*').remove();
    const defs = g.append('defs');
    // Region names along gentle arcs, sized to the territory they span.
    ctx.regions.forEach(r => {
      const cfg = REGION_LABELS[r.id] || { at: r.label, w: 0.5, bend: 0.07 };
      const [w, , e] = r.bbox;
      const lat = cfg.at[1];
      const pw = projection([w, lat]), pe = projection([e, lat]), pc = projection(cfg.at);
      if (!pw || !pe || !pc) return;
      const W = Math.abs(pe[0] - pw[0]) * cfg.w;
      const lines = cfg.lines || [r.name];
      const longest = Math.max(...lines.map(s => s.length));
      const fs = Math.max(3, Math.min(14, W / (longest * 1.12)));
      const lg = g.append('g').attr('class', 'atlas-realm-label').attr('data-region', r.id);
      lines.forEach((line, li) => {
        const y = pc[1] + (li - (lines.length - 1) / 2) * fs * 1.25;
        const sag = W * cfg.bend;
        const id = `arc-${r.id}-${li}`;
        defs.append('path').attr('id', id)
          .attr('d', `M${pc[0] - W},${y + sag * 2} Q${pc[0]},${y - sag * 2} ${pc[0] + W},${y + sag * 2}`);
        lg.append('text').attr('font-size', fs.toFixed(2)).attr('stroke-width', (fs * 0.16).toFixed(2)).style('letter-spacing', `${(fs * 0.28).toFixed(2)}px`)
          .append('textPath').attr('href', `#${id}`).attr('startOffset', '50%').text(line.toUpperCase());
      });
    });
    // Oceans and seas, italic, set on the water.
    SEAS.forEach(s => {
      const p = projection(s.at); if (!p) return;
      g.append('text').attr('class', `atlas-sea-label${s.big ? ' is-ocean' : ''}`)
        .attr('x', p[0]).attr('y', p[1]).attr('font-size', s.fs).attr('stroke-width', (s.fs * 0.14).toFixed(2))
        .style('letter-spacing', `${(s.fs * (s.big ? 0.45 : 0.18)).toFixed(2)}px`).text(s.t);
    });
  },

  updateFog(ctx) {
    const app = ctx.app;
    const id = app.state.regionId;
    const r = id && app.regionSel.filter(d => d.id === id).attr('d');
    this.p.fog.setAttribute('d', r ? `${this.sphereD} ${r}` : '');
    this.p.ring.setAttribute('d', r || '');
  },

  renderMarker(sel, ctx) {
    const idx = new Map();
    const counts = {};
    ctx.events.forEach(e => { counts[e.regionId] = (counts[e.regionId] || 0); idx.set(e.id, counts[e.regionId]++); });
    sel.each(function (d) { d._n = idx.get(d.id); });
    sel.style('--i', d => d._n);
    sel.append('circle').attr('class', 'marker-hit').attr('r', 24);
    sel.append('circle').attr('class', 'atlas-pulse').attr('r', 14);
    const seal = sel.append('g').attr('class', 'atlas-seal');
    seal.append('path').attr('class', 'atlas-seal-star')
      .attr('d', d3.range(16).map(i => { const a = i * Math.PI / 8, rr = i % 2 ? 13.2 : 16.4; return `${i ? 'L' : 'M'}${(Math.sin(a) * rr).toFixed(2)},${(-Math.cos(a) * rr).toFixed(2)}`; }).join('') + 'Z');
    seal.append('circle').attr('class', 'atlas-seal-ring').attr('r', 12);
    seal.append('circle').attr('class', 'atlas-seal-disc').attr('r', 9.6);
    seal.append('text').attr('class', 'atlas-seal-num').attr('y', 0.5).text(d => roman(d._n));
    const tag = sel.append('g').attr('class', 'atlas-tag');
    tag.append('path').attr('class', 'atlas-tag-ribbon');
    tag.append('text').attr('class', 'atlas-tag-text').attr('y', 0.5).text(d => d.short);
    tag.append('text').attr('class', 'atlas-tag-date').attr('y', 0.5).text(d => d.date);
    this.layoutTags(ctx);
  },

  // Ribbon geometry + choose left/right so labels avoid neighbouring seals.
  layoutTags(ctx, T) {
    const app = ctx.app;
    const t = T || app.transform || d3.zoomIdentity;
    const narrow = app.root.classList.contains('is-narrow');
    const local = [];
    app.markerSel.each(function (d) {
      const g = d3.select(this);
      const txt = g.select('.atlas-tag-text').node();
      const date = g.select('.atlas-tag-date').node();
      let tw = 0, dw = 0;
      try { tw = txt.getComputedTextLength(); dw = date.getComputedTextLength(); } catch (_) { /* not laid out */ }
      if (!tw) tw = d.short.length * 7.2;
      if (!dw) dw = d.date.length * 5.8;
      if (narrow) dw = -7; // phones: no date in the ribbon, the card carries it
      d._tw = tw + dw + 30;
      d._dw = dw;
      if (d.xy) local.push({ d, g, x: t.applyX(d.xy[0]), y: t.applyY(d.xy[1]), local: g.classed('is-local') });
    });
    const seals = local.filter(m => m.local);
    const placed = [];
    for (const m of local) {
      let side = 'right';
      if (m.local) {
        const w = m.d._tw;
        const box = s => s === 'right' ? [m.x + 18, m.y - 13, m.x + 18 + w, m.y + 13]
          : s === 'left' ? [m.x - 18 - w, m.y - 13, m.x - 18, m.y + 13]
          : s === 'below' ? [m.x - w / 2, m.y + 19, m.x + w / 2, m.y + 43] : [m.x - w / 2, m.y - 43, m.x + w / 2, m.y - 19];
        const cost = s => {
          const b = box(s); let c = s === 'right' ? 0 : s === 'left' ? 1 : 3;
          for (const o of seals) if (o !== m && o.x > b[0] - 16 && o.x < b[2] + 16 && o.y > b[1] - 16 && o.y < b[3] + 16) c += 10;
          for (const p of placed) if (!(p[2] < b[0] || p[0] > b[2] || p[3] < b[1] || p[1] > b[3])) c += 6;
          if (b[0] < 10 || b[2] > app.width - 10) c += 14;
          return c;
        };
        side = ['right', 'left', 'below', 'above'].reduce((best, s) => cost(s) < cost(best) ? s : best, 'right');
        placed.push(box(side));
      }
      const w = m.d._tw;
      const vert = side === 'below' || side === 'above';
      const x0 = side === 'right' ? 18 : side === 'left' ? -18 - w : -w / 2;
      m.g.attr('data-tag', side);
      m.g.select('.atlas-tag').attr('transform', vert ? `translate(0,${side === 'below' ? 31 : -31})` : null);
      m.g.select('.atlas-tag-ribbon').attr('d', side === 'right'
        ? `M${x0},-11 H${x0 + w} l-6,11 l6,11 H${x0} Z`
        : side === 'left' ? `M${x0},-11 H${x0 + w} V11 H${x0} l6,-11 Z`
        : `M${x0},-11 H${x0 + w} l-6,11 l6,11 H${x0} l6,-11 Z`);
      const tx = side === 'right' ? x0 + 9 : side === 'left' ? x0 + 14 : x0 + 12;
      m.g.select('.atlas-tag-date').attr('x', tx);
      m.g.select('.atlas-tag-text').attr('x', tx + m.d._dw + 7);
    }
  },

  renderLegend(act, ctx) {
    if (act === 1) {
      return `
        <div class="lg-head"><span class="lg-act">Act I · Formal Independence</span><span class="lg-title">Who administers the territory</span></div>
        <ul class="lg-list lg-powers">
          ${ctx.powers.map(p => `<li class="lg-row">${swatch(ADMIN[p.id], `<rect width="7" height="14" fill="${HOME[p.id]}"/>`)}<span>${p.name}</span></li>`).join('')}
          <li class="lg-row">${swatch(theme.palette.other)}<span>Other administrator</span></li>
          <li class="lg-row">${swatch(theme.palette.independent)}<span>Independent</span></li>
          <li class="lg-row">${SETTLER_SW('#e9ddbd')}<span>Settler-colonial state</span></li>
        </ul>
        <div class="lg-lines">
          <span><svg viewBox="0 0 26 8"><path d="M1 4H25" stroke="${INK}" stroke-width="2.4"/></svg>Realm frontier</span>
          <span><svg viewBox="0 0 26 8"><path d="M1 4H25" stroke="${INK}" stroke-opacity=".5" stroke-width=".8" stroke-dasharray="2 1.5"/></svg>Within a realm</span>
        </div>
        <div class="lg-foot">Darker band: the administering homeland · Demo data, invented powers</div>`;
    }
    const stops = d3.range(0, 1.0001, 0.1).map(t => `${theme.palette.trade(t)} ${Math.round(t * 100)}%`).join(',');
    return `
      <div class="lg-head"><span class="lg-act">Act II · Trade Dependence</span><span class="lg-title">Share of exports going to the former colonial power</span></div>
      <div class="lg-ramp"><div class="lg-ramp-bar" style="background:linear-gradient(90deg,${stops})"></div>
        <div class="lg-ramp-ticks"><span>&gt;0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div></div>
      <ul class="lg-list">
        <li class="lg-row lg-zero">${ZERO_SW}<span>Exactly 0%</span></li>
        <li class="lg-row lg-nodata">${NODATA_SW}<span>No data</span></li>
        <li class="lg-row">${swatch(theme.palette.na)}<span>Not in scope</span></li>
        <li class="lg-row">${SETTLER_SW(theme.palette.na)}<span>Settler-colonial state</span></li>
      </ul>
      <div class="lg-lines"><span><svg viewBox="0 0 26 8"><path d="M1 4H25" stroke="#5e1a10" stroke-width="2.4" stroke-dasharray="5 2.6"/></svg>Former imperial frontier</span></div>
      <div class="lg-foot">Demo data · invented shares</div>`;
  },

  renderCard(ev, region, ctx) {
    const n = ctx.events.filter(e => e.regionId === ev.regionId).findIndex(e => e.id === ev.id);
    const kind = ev.kind ? ev.kind.charAt(0).toUpperCase() + ev.kind.slice(1) : '';
    const esc = ctx.esc;
    return `
      <div class="ap-frame">
        <span class="ap-corner tl">${CORNER}</span><span class="ap-corner tr">${CORNER}</span><span class="ap-corner bl">${CORNER}</span><span class="ap-corner br">${CORNER}</span>
        <button type="button" class="ap-close" data-close aria-label="Close card"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
        <div class="ap-kicker"><span class="ap-plate">Plate ${roman(n)}</span><span class="ap-region">${esc(region.name)}</span></div>
        <h2 class="ap-title">${esc(ev.title)}</h2>
        <div class="ap-meta"><span class="ap-date">${esc(ev.date)}</span><span class="ap-sep" aria-hidden="true">◆</span><span>${esc(ev.place)}</span>${kind ? `<span class="ap-kind">${esc(kind)}</span>` : ''}</div>
        <div class="ap-rule" aria-hidden="true"><i></i></div>
        <div class="ap-body">${ev.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <div class="ap-foot"><span class="ap-source">${esc(ev.source)}</span><span class="ap-stamp">Demo data</span></div>
      </div>`;
  },

  onZoom(t, ctx) {
    // Keep fine engraved patterns at a constant on-screen density.
    const s = 1 / t.k;
    const q = Math.round(s * 1000) / 1000;
    if (q !== this._ps) {
      this._ps = q;
      ['#pat-settler', '#atlas-zero'].forEach(id => ctx.defs.select(id).attr('patternTransform', `scale(${q})`));
      ctx.defs.select('#pat-nodata').attr('patternTransform', `scale(${q}) rotate(-45)`);
      ctx.defs.select('#atlas-swell').attr('patternTransform', `scale(${Math.max(q, 0.35)})`);
    }
    // user pan / wheel at rest: re-run label culling once the motion settles
    if (!ctx.app.state.flying && ctx.app.state.view === 'region') {
      clearTimeout(this._cullT);
      this._cullT = setTimeout(() => { this.layoutTags(ctx); this.cullLabels(ctx); }, 140);
    }
  },

  onFlyStart(info, ctx) {
    const root = ctx.root;
    root.classList.toggle('atlas-fly-out', !!info.isBack);
    root.classList.remove('atlas-arriving');
    clearTimeout(this._arrive);
    clearTimeout(this._incoming);
    if (this.tip) this.tip.classList.remove('is-on');
    if (!info.isBack) {
      // the region cartouche and the Back button arrive with the camera, not before it
      root.classList.add('atlas-incoming');
      this._incoming = setTimeout(() => root.classList.remove('atlas-incoming'), info.duration * 0.55);
      // The seals start to rise during the last stretch of the flight, so the
      // next step is already visible as the camera settles.
      this.layoutTags(ctx, info.to);
      this._arrive = setTimeout(() => { if (ctx.app.state.flying && ctx.app.state.view === 'region') root.classList.add('atlas-arriving'); }, info.duration * 0.72);
    }
  },

  onFlyEnd(info, ctx) {
    clearTimeout(this._arrive);
    clearTimeout(this._incoming);
    ctx.root.classList.remove('atlas-fly-out', 'atlas-arriving', 'atlas-incoming');
    this.layoutTags(ctx);
    if (!info.isBack) this.cullLabels(ctx);
  },

  onState(evt, ctx) {
    if (evt.type === 'region' || evt.type === 'world') {
      this.updateFog(ctx);
      const r = ctx.app.regionById.get(evt.state.regionId);
      const evs = r ? ctx.events.filter(e => e.regionId === r.id) : [];
      this.key.innerHTML = evs.map((e, i) => `<button type="button" data-ev="${e.id}"><b>${roman(i)}</b>${ctx.esc(e.short)}</button>`).join('');
    }
    if (evt.type === 'card-open' || evt.type === 'card-close') {
      this.key.querySelectorAll('[data-ev]').forEach(b => b.classList.toggle('is-current', b.dataset.ev === ctx.app.state.cardId));
    }
  },
};

export default theme;
