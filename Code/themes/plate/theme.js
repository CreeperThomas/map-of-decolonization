// ─────────────────────────────────────────────────────────────────────────────
// STYLE 1 — Atlas Plate
// Kept from style 1 (Atlas of Realms): Equal Earth, the border hierarchy (heavy
// ink realm frontiers, thin dashed internal lines, the Act II former-imperial
// frontier), the ~1.4 s van Wijk camera with a theme-side landing frame, card-side
// ranking, the phone sheet and the overall layout.
// From style 2 (Gazetteer): Victorian type, five watercolour washes, the single-ink
// Act II ramp with engraved line-tint, carmine settler hatch, a thin ink graticule,
// paper panels with thin double rules and carmine numbered marks.
// From style 5 (Lantern): the spotlight — a map-space sepia veil with a soft,
// region-shaped hole; the merged rim draws in carmine as the camera settles.
// New: the sea follows the year, pale grey-green in 1763 to deep blue today.
// All drawing, icons and textures are original.
// ─────────────────────────────────────────────────────────────────────────────
import { statusFor } from '../../shared/demo-data.js';
import { paperTile } from './textures.js';

const d3 = window.d3;
const SVGNS = 'http://www.w3.org/2000/svg';

// ── Inks ─────────────────────────────────────────────────────────────────────
const INK = '#2a1f16';          // engraving ink: coasts, frontiers, rules
const CARMINE = '#9b2d24';      // annotation ink: marks, settler hatch, rims
const PAPER = '#f4ecd6';        // bare paper: independent (Act I), exactly 0 % (Act II)
const BUFF = '#ddd0b1';         // other administrator
const NA = '#d3cdbd';           // Act II: not in scope
const VEIL = '#2b1a0e';         // spotlight veil: deep sepia, not black
const VEIL_A = 0.42;
const LIGHT = '#fff4d8';        // warm light: rim halo and the brightening wash

// Five watercolour inks (style 2): colony wash, deeper home wash, pooled edge.
const WASH = {
  A: { colony: '#e6b0a0', home: '#c97a66', edge: '#b4604c' },   // rose madder
  B: { colony: '#a9bfce', home: '#7393ab', edge: '#5b7d97' },   // Prussian wash
  C: { colony: '#e8cd85', home: '#cda44f', edge: '#b88f35' },   // gamboge
  D: { colony: '#b4c697', home: '#86a06b', edge: '#6e8a55' },   // sap green
  E: { colony: '#c6afcb', home: '#9a7fa5', edge: '#82668e' },   // mauve
};
// Act II: one sepia ink, paper → deep ink; engraved line-tint from 25 %.
const RAMP = d3.scaleLinear().domain([0, 0.25, 0.5, 0.75, 1])
  .range(['#e5c992', '#d4ab74', '#b08354', '#764b2c', '#3b2414']).interpolate(d3.interpolateLab).clamp(true);
const HATCH_BANDS = [0.25, 0.5, 0.75];
// Act II with the author's data: the workbook's six fixed classes (方法与图例), drawn in the
// same sepia ink (the workbook's own colours are blues, which would read as sea on this plate).
// Classes 4 and 5 (25 % and over) also carry the engraved line-tint.
const BIN_T = { 1: 0.03, 2: 0.2, 3: 0.4, 4: 0.64, 5: 0.92 };
const BIN_FILL = Object.fromEntries(Object.entries(BIN_T).map(([b, t]) => [b, d3.color(RAMP(t)).formatHex()]));
const BIN_HATCH = { 4: 1, 5: 2 };
const BIN_SHORT = { 0: '0', 1: '&lt;5', 2: '5–15', 3: '15–25', 4: '25–50', 5: '50+' };
const BEFORE_BG = '#ece3cb';     // Act II: not counted yet (before independence): stippled paper

// Act II: the former colonial power's fixed colour. It is never a fill (fills are the
// export-share ink): it is a thin band just inside the power's homeland outline, and a
// small chip beside the country name. Each demo power takes the Act I colour of the core
// empire whose homeland outline it sits on (Code/data/act1-frames.json powers[], core),
// so one colour names the same homeland in both acts. Values are read from the catalog
// at run time when it is loaded; these copies are the fallback (identical on 2026-12-02).
// The colour follows the homeland, not the demo power: Power E sits on NLD + ESP in the
// demo data, so the Netherlands keeps its Act I mauve and Spain its Act I gamboge.
const HOME_INK = {
  GBR: { gw: 'gw-200', color: '#e6b0a0', home: '#c97a66' },   // United Kingdom
  FRA: { gw: 'gw-220', color: '#a9bfce', home: '#7393ab' },   // France
  PRT: { gw: 'gw-235', color: '#85ccc0', home: '#26a393' },   // Portugal
  BEL: { gw: 'gw-211', color: '#b4c697', home: '#86a06b' },   // Belgium
  NLD: { gw: 'gw-210', color: '#c6afcb', home: '#9a7fa5' },   // Netherlands
  ESP: { gw: 'gw-230', color: '#e8cd85', home: '#cda44f' },   // Spain
  // The other former powers in the Act II data (catalog colours as of 2026-12-10).
  USA: { gw: 'gw-2', color: '#b8bfe2', home: '#8590c4' },     // United States
  DNK: { gw: 'gw-390', color: '#a1d9e5', home: '#4eaec0' },   // Denmark
  ITA: { gw: 'gw-325', color: '#88d38d', home: '#317247' },   // Italy
  JPN: { gw: 'gw-740', color: '#db99b2', home: '#bd6288' },   // Japan
  AUS: { gw: 'gw-900', color: '#a7a777', home: '#71743e' },   // Australia
  NZL: { gw: 'gw-920', color: '#8ebcb2', home: '#388478' },   // New Zealand
  ZAF: { gw: 'gw-560', color: '#b9a0bd', home: '#855c8b' },   // South Africa
};
// Demo power → its homelands (as in demo-data.js POWERS); a power is marked only if every
// homeland has an Act I core colour.
const FORMER = { A: ['GBR'], B: ['FRA'], C: ['PRT'], D: ['BEL'], E: ['NLD', 'ESP'] };
function formerInk(pid, app, homeId) {
  // Act II with the author's data: pid is the former power's code (GBR, FRA, …).
  if (app && app.trade) {
    const f = HOME_INK[pid]; if (!f) return null;
    const reg = app.history && app.history.registry && app.history.registry.get(f.gw);
    return { color: (reg && reg.color) || f.color, home: (reg && reg.home) || f.home };
  }
  const homes = FORMER[pid]; if (!homes) return null;
  const f = HOME_INK[homeId && homes.includes(homeId) ? homeId : homes[0]]; if (!f) return null;
  const reg = app && app.history && app.history.registry && app.history.registry.get(f.gw);
  return { color: (reg && reg.color) || f.color, home: (reg && reg.home) || f.home };
}

// ── Sea by year ──────────────────────────────────────────────────────────────
// Three radial stops (centre, middle, rim) interpolated in Lab between style 2's
// pale grey-green sea (1763) and a quiet grey-blue for the present (2025).
// The range is deliberately narrow (about 12 L* from 1763 to today, at most ~4 ΔE
// between neighbouring keyframes): the sea darkens gently as a background and never
// competes with the land. Dark sea names hold ≥ 4.5:1 on the bare sea at every
// year, so the names keep one style (dark ink on a pale halo) through all frames.
// (Before 2026-12-02 the sea ran to #5f8496 and names flipped to light ink on a dark
// halo from 1960 on, which made the 1960 names look different from other years.)
const SEA_Y0 = 1763, SEA_Y1 = 2025;
const SEA_FROM = ['#dbe3d9', '#d4ddd3', '#c9d4c9'];
const SEA_TO = ['#bccbcc', '#aabdc1', '#97adb4'];
const SEA_DARK_INK = '#1f3138', SEA_LIGHT_INK = '#f6f2e6', SEA_SHALLOW = '#f2f4ec';

// Monotone cubic (Fritsch–Carlson) through control points: a slow start (1763–1826
// barely moves), the main darkening across 1826–1960, a gentle finish to today.
function monotone(pts) {
  const n = pts.length, x = pts.map(p => p[0]), y = pts.map(p => p[1]);
  const dk = [], m = [];
  for (let i = 0; i < n - 1; i++) dk.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = dk[0]; m[n - 1] = dk[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = dk[i - 1] * dk[i] <= 0 ? 0 : (dk[i - 1] + dk[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    const a = m[i] / dk[i], b = m[i + 1] / dk[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * dk[i]; m[i + 1] = t * b * dk[i]; }
  }
  return t => {
    t = Math.max(0, Math.min(1, t));
    let i = 0; while (i < n - 2 && t > x[i + 1]) i++;
    const h = x[i + 1] - x[i], u = (t - x[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
const yf = y => (y - SEA_Y0) / (SEA_Y1 - SEA_Y0);
const SEA_EASE = monotone([[0, 0], [yf(1826), 0.10], [yf(1914), 0.42], [yf(1960), 0.75], [1, 1]]);

const hex = c => d3.color(c).formatHex();
function relLum(c) {
  const { r, g, b } = d3.rgb(c);
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// APCA lightness contrast (0.0.98G constants): decides the polarity of sea names.
function apca(txt, bg) {
  const Y = c => { const { r, g, b } = d3.rgb(c); const f = v => Math.pow(v / 255, 2.4); const y = 0.2126729 * f(r) + 0.7151522 * f(g) + 0.072175 * f(b); return y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414); };
  const t = Y(txt), b = Y(bg);
  if (b > t) { const S = (Math.pow(b, 0.56) - Math.pow(t, 0.57)) * 1.14; return S < 0.1 ? 0 : (S - 0.027) * 100; }
  const S = (Math.pow(b, 0.65) - Math.pow(t, 0.62)) * 1.14; return S > -0.1 ? 0 : (S + 0.027) * 100;
}
// sRGB "source-over" composite, as the browser paints the veil over the sea.
function over(fg, a, bg) {
  const F = d3.rgb(fg), B = d3.rgb(bg);
  return hex(d3.rgb(F.r * a + B.r * (1 - a), F.g * a + B.g * (1 - a), F.b * a + B.b * (1 - a)));
}
// Ink and halo for names set on a sea colour. Dark ink stays while it holds WCAG 4.5:1 on
// the bare sea; from the first year it cannot, names switch to light ink. Either way the
// halo is the sea pushed away from the ink (in Lab) until the text clears 4.5:1 against it.
// (APCA is reported for reference: it agrees that light ink reads better from there on.)
function inkFor(bg) {
  const dark = contrast(SEA_DARK_INK, bg) >= 4.5;
  const ink = dark ? SEA_DARK_INK : SEA_LIGHT_INK;
  const L = d3.lab(bg);
  let halo = bg;
  for (let dl = dark ? 4 : 6; dl <= 70; dl += 1) {
    halo = hex(d3.lab(Math.max(4, Math.min(98, L.l + (dark ? dl : -dl))), L.a, L.b));
    if (contrast(ink, halo) >= 4.6) break;
  }
  return { mode: dark ? 'dark' : 'light', ink, halo, onSea: contrast(ink, bg), onHalo: contrast(ink, halo), apca: apca(ink, bg) };
}
const seaCache = new Map();
export function seaFor(year) {
  if (seaCache.has(year)) return seaCache.get(year);
  const e = SEA_EASE(yf(year));
  const stops = SEA_FROM.map((c, i) => hex(d3.interpolateLab(c, SEA_TO[i])(e)));
  const mid = stops[1];
  const names = inkFor(mid);
  const veiled = over(VEIL, VEIL_A, mid);
  const namesV = inkFor(veiled);
  const mixL = (a, b, t) => hex(d3.interpolateLab(a, b)(t));
  const out = {
    year, e, stops, mid, veiled, names, namesV,
    vars: {
      '--pl-sea-0': stops[0], '--pl-sea-1': stops[1], '--pl-sea-2': stops[2],
      '--pl-shelf-w': mixL(mid, SEA_SHALLOW, 0.17), '--pl-shelf-n': mixL(mid, SEA_SHALLOW, 0.34),
      '--pl-grat': names.mode === 'dark' ? mixL(mid, INK, 0.2) : mixL(mid, SEA_SHALLOW, 0.2),
      '--pl-sea-ink': names.ink, '--pl-sea-halo': names.halo,
      '--pl-sea-ink-v': namesV.ink, '--pl-sea-halo-v': namesV.halo,
    },
  };
  seaCache.set(year, out);
  return out;
}

// ── Lettering ────────────────────────────────────────────────────────────────
// Region names: straight, letter-spaced engraved caps in map space (style 2's
// lettering on style 1's map-space behaviour: they scale with the map and fade as
// the camera closes in). Positions are clear of the event marks.
const REGION_LABELS = {
  'west-africa': { at: [-4, 18] },
  'central-southern-africa': { at: [25, -15.5], lines: ['Central &', 'Southern Africa'] },
  'east-africa': { at: [45, 7.5], lines: ['East Africa &', 'Indian Ocean'] },
  'north-africa-west-asia': { at: [15, 24], lines: ['North Africa', '& West Asia'] },
  'south-asia': { at: [78.5, 20.5] },
  'southeast-asia': { at: [118, 2], lines: ['Southeast', 'Asia'] },
  'caribbean': { at: [-101, 23], lines: ['Caribbean &', 'Central America'] },
  'south-america': { at: [-56, -8] },
  'north-america': { at: [-99, 41.5] },
  'europe': { at: [23, 54.5] },
  'russia-central-asia': { at: [99, 62], lines: ['Russia &', 'Central Asia'] },
  'east-asia': { at: [104, 34] },
  'oceania': { at: [136, -30] },
};
// Oceans (shown at world scale) and seas (shown as the camera closes in). fs is the
// size in map units; CSS caps the on-screen size so names never balloon when zoomed.
const SEAS = [
  { t: 'Atlantic Ocean', at: [-40, 30], fs: 11.5, big: true }, { t: 'South Atlantic', at: [-16, -31], fs: 11.5, big: true },
  { t: 'Indian Ocean', at: [77, -24], fs: 11.5, big: true }, { t: 'Pacific Ocean', at: [-136, 2], fs: 11.5, big: true },
  { t: 'Southern Ocean', at: [40, -56], fs: 11.5, big: true },
  { t: 'Mediterranean Sea', at: [18, 34.3], fs: 3.6 }, { t: 'Caribbean Sea', at: [-75, 14.2], fs: 3.2 },
  { t: 'Gulf of Guinea', at: [2.5, 1.6], fs: 3.0 }, { t: 'Arabian Sea', at: [64, 15], fs: 4.2 },
  { t: 'Bay of Bengal', at: [88.5, 14.5], fs: 4.2 }, { t: 'South China Sea', at: [114.5, 14], fs: 4.2 },
  { t: 'Gulf of Mexico', at: [-90, 25], fs: 3.4 }, { t: 'Coral Sea', at: [155, -17], fs: 4.4 },
  { t: 'Java Sea', at: [111.5, -5.0], fs: 3.0 }, { t: 'Red Sea', at: [38.6, 20.2], fs: 2.6 },
  { t: 'Mozambique Channel', at: [41.3, -19.5], fs: 2.6 }, { t: 'Tasman Sea', at: [160, -38], fs: 4.0 },
  { t: 'Hudson Bay', at: [-86, 59], fs: 4.0 }, { t: 'North Sea', at: [3.5, 56], fs: 3.0 },
  { t: 'Sea of Japan', at: [134.5, 40.5], fs: 3.4 }, { t: 'East China Sea', at: [127, 29], fs: 3.4 },
  { t: 'Caspian Sea', at: [50.6, 41.8], fs: 2.6 },
];
// Theme-side landing frames (desktop) where the region box is mostly open sea.
const FRAME = {
  caribbean: [-104, 8, -59.5, 26.5],
};

function realmKey(c) {
  const st = statusFor(c, 1);
  if (st.kind === 'home' || st.kind === 'colony') return `P:${st.power}`;
  return `C:${c.id}`;
}

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

const BACK_ICON = `<svg viewBox="0 0 20 12" aria-hidden="true"><path d="M19 6H3M7 1.8 2.6 6 7 10.2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CLOSE_ICON = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

// Legend swatches: drawn engravings, no shared pattern ids needed.
function swatch(fill, extra = '') {
  return `<span class="lg-swatch"><svg viewBox="0 0 22 14"><rect width="22" height="14" fill="${fill}"/>${extra}<rect x=".5" y=".5" width="21" height="13" class="pl-sw-rule"/></svg></span>`;
}
const diag = (gap, dir = 1) => { let d = ''; for (let x = -16; x < 24; x += gap) d += dir > 0 ? `M${x},14L${x + 14},0` : `M${x},0L${x + 14},14`; return d; };
const SETTLER_LINES = `<path d="${diag(3.6)}" stroke="${CARMINE}" stroke-width="1" stroke-opacity=".9"/>`;
const NODATA_LINES = `<path d="${diag(3.4)}${diag(3.4, -1)}" stroke="${INK}" stroke-width=".55" stroke-opacity=".8"/>`;
const ZERO_SW = swatch(PAPER, '<rect x="3.5" y="3.5" width="15" height="7" fill="none" class="pl-sw-dotted"/>');

let uidSeq = 0;

const theme = {
  id: 'plate',
  name: 'Atlas Plate',
  tagline: 'A printed atlas plate on style 1’s frontiers: Victorian type and washes, a sea that darkens toward the present, a spotlight on the region you open.',

  projection: () => d3.geoEqualEarth(),

  palette: {
    admin: Object.fromEntries(Object.entries(WASH).map(([k, v]) => [k, v.colony])),
    home: Object.fromEntries(Object.entries(WASH).map(([k, v]) => [k, v.home])),
    other: BUFF, independent: PAPER,
    trade: t => RAMP(t),
    tradeBin: b => BIN_FILL[b] || NA,
    zero: PAPER, nodata: 'url(#pat-nodata)', na: NA, before: 'url(#pl-before)',
  },

  // Phone: the plate is drawn wider than the screen. The crop falls on the open
  // Pacific (and Alaska's tip), so Africa–Eurasia–Oceania fill the width and the map
  // is about twice the area of a fitted strip. The phone legend is folded by default (one
  // toggle above the timeline), so the map is centred between the world hint and that
  // toggle instead of leaving the legend's space empty; an opened legend lies over it.
  worldInsets(w, h, narrow) {
    if (!narrow) return { top: 96, right: 40, bottom: 120, left: 40 };
    const Wm = w * 360 / 268, Hm = Wm / 2.0536;
    const top = 168, toggleTop = h - 112;          // under the world hint, above the legend toggle
    const yc = Math.round(Math.max(top + Hm / 2 + 8, (top + toggleTop) / 2));
    return { left: -Wm * (180 - 112) / 360, right: -Wm * (180 - 156) / 360, top: yc - Hm / 2 - 4, bottom: h - yc - Hm / 2 - 4 };
  },
  // Phone camera frames [west, south, east, north]. Europe: the whole region at 390 px left
  // Germany about 40 px wide; this frame holds every core homeland in Europe (Portugal to
  // Denmark and Italy) with Germany near the centre. Pan or pinch for the rest.
  // Russia & Central Asia: the 154° box barely zoomed in (k 1.6, bare paper above the map);
  // this frame holds European Russia, Central Asia and western Siberia (2026-12-09).
  narrowRegionBBox: { europe: [-10.5, 36, 24.5, 58.5], 'russia-central-asia': [36, 36, 125, 72] },
  regionInsets: (w, h, narrow) => narrow ? { top: 170, right: 24, bottom: 150, left: 24 } : { top: 144, right: 64, bottom: 128, left: 64 },
  cardInsets: (w, h, narrow) => narrow ? { top: 0, right: 0, bottom: 0, left: 0 } : { top: 136, right: 24, bottom: 104, left: 24 },

  camera: {
    duration: 'auto', speed: 0.72, minDuration: 1400, maxDuration: 1600,
    ease: d3.easePolyInOut.exponent(2), rho: 1.5, maxScale: 9, clickBias: 0.4,
    backDuration: 1400, cardPanDuration: 450,
  },
  card: { connector: 'curve', gap: 56, sides: ['right', 'left', 'top', 'bottom'], sheetBreakpoint: 640, sheetMaxRatio: 0.55 },
  labels: { countries: true, regions: false, minArea: 5 },
  text: {
    worldHint: 'Click any land, or a carmine mark, to fly into that part of the atlas.',
    regionHint: 'Choose a numbered mark on the map to read its entry.',
    overviewHint: 'Choose a mark, or any land, to fly into that part of the atlas.',
    back: 'Back to world',
    sceneNote: 'Demo data · every year shows the same 1960 demo layer',
  },

  defs(defs) {
    defs.selectAll('#pat-settler, #pat-nodata').remove();
    // Sea: a radial gradient whose stops read CSS variables (animated per year).
    // Patterns are engraved at constant screen density (rescaled in onZoom).
    defs.node().insertAdjacentHTML('beforeend', `
      <radialGradient id="pl-sea" cx="50%" cy="46%" r="62%">
        <stop offset="0" class="pl-sea-stop-0"/><stop offset=".55" class="pl-sea-stop-1"/><stop offset="1" class="pl-sea-stop-2"/>
      </radialGradient>
      <pattern id="pat-settler" class="pl-zpat" data-extra="rotate(45)" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" class="pat-settler-line"/></pattern>
      <pattern id="pat-nodata" class="pl-zpat" data-extra="rotate(45)" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><rect width="5" height="5" class="pat-nodata-bg"/><line x1="0" y1="0" x2="0" y2="5" class="pat-nodata-line"/><line x1="0" y1="0" x2="5" y2="0" class="pat-nodata-line"/></pattern>
      <pattern id="pl-hatch-1" class="pl-zpat" data-extra="" patternUnits="userSpaceOnUse" width="6" height="6"><line x1="0" y1="0" x2="6" y2="0" class="pl-hatch-line"/></pattern>
      <pattern id="pl-hatch-2" class="pl-zpat" data-extra="" patternUnits="userSpaceOnUse" width="4" height="4"><line x1="0" y1="0" x2="4" y2="0" class="pl-hatch-line"/></pattern>
      <pattern id="pl-hatch-3" class="pl-zpat" data-extra="" patternUnits="userSpaceOnUse" width="2.6" height="2.6"><line x1="0" y1="0" x2="2.6" y2="0" class="pl-hatch-line"/></pattern>
      <pattern id="pl-before" class="pl-zpat" data-extra="" patternUnits="userSpaceOnUse" width="4.5" height="4.5"><rect width="4.5" height="4.5" fill="${BEFORE_BG}"/><circle cx="1.1" cy="1.1" r=".5" class="pl-before-dot"/><circle cx="3.35" cy="3.35" r=".5" class="pl-before-dot"/></pattern>`);
  },

  mount(ctx) {
    const { app, root } = ctx;
    this.app = app;
    root.style.setProperty('--pl-paper', `url(${paperTile(256)})`);
    root.style.setProperty('--pl-paper-soft', `url(${paperTile(256, 0.55)})`);
    this.applySea(root, app.state.year, false);

    const vp = app.viewport.node();
    const before = sel => vp.querySelector(sel);
    // Map-space groups slotted into the engine's layer order.
    this.g = {
      sea: el('g', { class: 'pl-sea' }), hatch: el('g', { class: 'pl-hatch' }),
      frontier: el('g', { class: 'pl-frontier' }),
      light: el('g', { class: 'pl-light', 'aria-hidden': 'true' }), rims: el('g', { class: 'pl-rims', 'aria-hidden': 'true' }),
      regionLabels: el('g', { class: 'pl-region-labels' }),
      former: el('g', { class: 'pl-former', 'aria-hidden': 'true' }),
    };
    vp.insertBefore(this.g.sea, before('.layer-land'));
    app.layers.settler.node().insertBefore(this.g.hatch, app.layers.settler.node().firstChild);
    vp.insertBefore(this.g.frontier, before('.mod-coast'));
    vp.insertBefore(this.g.regionLabels, before('.layer-maplabels'));   // under the veil: dimmed with the rest
    vp.insertBefore(this.g.light, before('.layer-maplabels'));
    vp.insertBefore(this.g.rims, before('.layer-maplabels'));
    // Act II former-power bands sit over the spotlight rim, so a coastline band is not
    // hidden under the rim's glow in a region view.
    vp.insertBefore(this.g.former, before('.layer-maplabels'));
    const hover = el('g', { class: 'pl-hover' }, this.g.rims);
    const rim = el('g', { class: 'pl-rim' }, this.g.rims);
    this.p = {
      shelfWide: el('path', { class: 'pl-shelf pl-shelf-wide' }, this.g.sea),
      shelf: el('path', { class: 'pl-shelf pl-shelf-near' }, this.g.sea),
      realm: el('path', { class: 'pl-realm-border' }, this.g.frontier),
      imperial: el('path', { class: 'pl-imperial-border' }, this.g.frontier),
      hole: el('path', { class: 'pl-hole', 'fill-rule': 'evenodd' }, this.g.light),
      soft: [18, 9, 4].map(w => el('path', { class: 'pl-soft', style: `stroke-width:${w}px` }, this.g.light)),
      wash: el('path', { class: 'pl-wash' }, this.g.light),
      hoverHalo: el('path', { class: 'pl-hover-halo' }, hover),
      hover: el('path', { class: 'pl-hover-line' }, hover),
      // map-space strokes (widths follow 1/k in CSS) so pathLength dashes draw the whole outline
      rim: ['pl-rim-glow-w', 'pl-rim-glow', 'pl-rim-line'].map(c => el('path', { class: c, pathLength: 1 }, rim)),
    };
    this.hoverG = hover;
    // Degree numbers along the oval's edge (screen space, so they keep their size).
    this.degG = el('g', { class: 'pl-degrees', 'aria-hidden': 'true' });
    app.overlay.node().insertBefore(this.degG, app.overlay.node().querySelector('.layer-labels'));

    // Meshes and merged region outlines are computed once (geometry is fixed).
    const geoms = ctx.topo.objects.countries;
    const byId = app.byId;
    const key = g => { const c = byId.get(g.properties.id); return c ? realmKey(c) : `C:${g.properties.id}`; };
    // Act II former-imperial frontier: from the author's data (each former colony's first listed
    // former power; a former power's homeland its own), else from the demo powers.
    const trade = app.trade;
    const tkey = g => { const id = g.properties.id; const r = trade.record(id); return r ? `P:${r.former[0]}` : trade.homeOf(id) ? `P:${id}` : `C:${id}`; };
    const ikey = trade ? tkey : key;
    this.meshes = {
      realm: ctx.topojson.mesh(ctx.topo, geoms, (a, b) => a !== b && key(a) !== key(b)),
      imperial: ctx.topojson.mesh(ctx.topo, geoms, (a, b) => {
        if (a === b) return false; const ka = ikey(a), kb = ikey(b);
        return ka !== kb && (ka.startsWith('P:') || kb.startsWith('P:'));
      }),
    };
    this.merged = new Map(ctx.regions.map(r => {
      const ids = new Set(r.countries.map(c => c.id));
      return [r.id, ctx.topojson.merge(ctx.topo, geoms.geometries.filter(g => ids.has(g.properties.id)))];
    }));
    // Act II line-tint: with the author's data every country in it gets a path whose pattern
    // follows the year (onColors); the demo layer has one fixed set.
    this.hatchRows = trade
      ? ctx.countries.filter(c => trade.record(c.id)).map(c => ({ c }))
      : ctx.countries.map(c => ({ c, st: statusFor(c, 2) })).filter(r => r.st.kind === 'share' && r.st.value >= HATCH_BANDS[0]);
    // Act II former-power marks. Author's data: a band inside each former power's homeland
    // outline, and a chip beside every former colony's name in its (first) former power's colour.
    // Demo: the demo powers' homelands.
    this.formerRows = trade
      ? ctx.countries.map(c => {
        const home = trade.homeOf(c.id), rec = trade.record(c.id);
        const pid = home || (rec && rec.former[0]);
        return pid && HOME_INK[pid] ? { c, pid, home: !!home, homeId: pid } : null;
      }).filter(Boolean)
      : ctx.countries.map(c => {
        const home = ctx.powers.find(p => p.homes.includes(c.id));
        const pid = home ? home.id : statusFor(c, 2).former;
        return pid && FORMER[pid] ? { c, pid, home: !!home, homeId: home ? c.id : FORMER[pid][0] } : null;
      }).filter(Boolean);
    this.formerById = new Map(this.formerRows.map(r => [r.c.id, r]));
    const powerName = id => trade ? trade.powerName(id) : (ctx.powers.find(p => p.id === id) || {}).name || id;
    app.labelSel.filter(d => d.kind === 'country' && this.formerById.has(d.id)).each(function (d) {
      const r = theme.formerById.get(d.id);
      // The basemap's label point for a dissolved country can fall on an outlying island
      // (PRT's is on Madeira); a chip there would sit far from the homeland. Move these
      // few names to the centre of their largest polygon. Geometry and data are unchanged.
      const g = d.c && d.c.feature && d.c.feature.geometry;
      if (g && d.lonlat && /Polygon$/.test(g.type)) {
        const polys = g.type === 'Polygon' ? [g] : g.coordinates.map(cs => ({ type: 'Polygon', coordinates: cs }));
        const big = polys.reduce((a, b) => d3.geoArea(b) > d3.geoArea(a) ? b : a);
        if (!d3.geoContains(big, d.lonlat)) d.lonlat = d3.geoCentroid(big);
      }
      this.dataset.former = r.pid;
      const chip = document.createElementNS(SVGNS, 'rect');
      chip.setAttribute('class', 'pl-chip'); chip.setAttribute('width', 8); chip.setAttribute('height', 8); chip.setAttribute('y', -4.5);
      chip.dataset.former = r.pid;
      chip.dataset.home = r.homeId;
      this.insertBefore(chip, this.firstChild);
      const t = document.createElementNS(SVGNS, 'title');
      const demo = trade ? '' : ' (demo)';
      t.textContent = r.home ? `Homeland of ${powerName(r.pid)}, a former colonial power${demo}` : trade
        ? `Former colonial power: ${trade.formerNames(trade.record(d.id))}` : `Former colonial power: ${powerName(r.pid)}${demo}`;
      chip.appendChild(t);
    });

    // Chrome.
    root.querySelector('.mod-back-icon').innerHTML = BACK_ICON;
    const ft = root.querySelector('.mod-finale-text');
    ft.insertAdjacentHTML('beforebegin', '<div class="pl-finale-kicker">Here ends Act I · Formal Independence</div><div class="pl-finale-rule"></div>');
    ft.insertAdjacentHTML('afterend', '<div class="pl-finale-rule"></div><div class="pl-finale-sub"><span>Rewinding to 1960</span><span class="pl-finale-dot"> · </span><span>Act II, Trade Dependence</span></div>');
    const fin = root.querySelector('.mod-finale');
    fin.innerHTML = `<div class="pl-finale-plate">${fin.innerHTML}</div>`;
    const sub = root.querySelector('.mod-subtitle');
    sub.appendChild(root.querySelector('.mod-demo-badge'));
    // Key to the plate (numbered list of the region's events) inside the banner.
    this.key = document.createElement('div');
    this.key.className = 'pl-key';
    root.querySelector('.mod-region-banner').appendChild(this.key);
    this.key.addEventListener('pointerover', e => { const b = e.target.closest('[data-ev]'); this.hint(ctx, b ? b.dataset.ev : null); });
    this.key.addEventListener('pointerout', () => this.hint(ctx, null));
    this.key.addEventListener('click', e => {
      const b = e.target.closest('[data-ev]'); if (!b) return;
      e.stopPropagation();
      const ev = app.eventById.get(b.dataset.ev);
      if (ev && !app.state.flying) app.onMarkerClick(ev);
    });
    // The leader line gets a paper underlay so it reads on any sea or wash.
    const conn = root.querySelector('.mod-connector');
    this.connUnder = document.createElementNS(SVGNS, 'path');
    this.connUnder.setAttribute('class', 'pl-connector-under');
    conn.insertBefore(this.connUnder, conn.firstChild);

    // Hover at world view: a thin rim previews the region; a slip names it.
    const add = (cls, htmlStr = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = htmlStr; root.appendChild(d); return d; };
    this.tip = add('pl-tip');
    app.svg.on('pointermove.pl', e => {
      const id = app.hoverRegion;
      const show = id && app.state.view === 'world' && !app.state.flying && e.pointerType !== 'touch';
      this.tip.classList.toggle('is-on', !!show);
      if (!show) return;
      const r = app.regionById.get(id);
      if (this._tipId !== id) { this._tipId = id; this.tip.innerHTML = `<b>${ctx.esc(r.name)}</b><span>Click to open this part of the plate</span>`; }
      const [x, y] = d3.pointer(e, root);
      const flip = x > app.width - 280;
      this.tip.style.transform = `translate(${Math.round(flip ? x - 14 : x + 16)}px, ${Math.round(y + 18)}px)${flip ? ' translateX(-100%)' : ''}`;
    }).on('pointerleave.pl', () => this.tip.classList.remove('is-on'));

    // ── Engine workarounds (instance-level wraps; see report) ──────────────────
    // 1. Hover: preview the region's merged outer rim (engine has no hover hook).
    const origHover = app.setHover.bind(app);
    app.setHover = id => { origHover(id); this.showHover(ctx, id); };
    // 2. Landing frame: theme frames for sea-heavy regions; keep every local mark
    //    clear of the chrome; on phones zoom in on the marks and spread them apart.
    const origRT = app.regionTransform.bind(app);
    app.regionTransform = (id, focus) => {
      const r = app.regionById.get(id), saved = r.bbox;
      if (FRAME[id] && app.width >= 640) r.bbox = FRAME[id];
      try { return this.frameRegion(app, origRT(id, FRAME[id] && app.width >= 640 ? null : focus), id); } finally { r.bbox = saved; }
    };
    // 3. Card side: prefer the side whose card covers no other local mark.
    const origPC = app.positionCard.bind(app);
    app.positionCard = measure => {
      if (measure && app.cardEl && !app.isSheet()) {
        origPC(true);
        app.cfg.card.sides = this.rankSides(app);
      }
      origPC(measure);
    };
    // 4. Phone sheet: always bring the marker into the middle of the map above the sheet.
    const origECR = app.ensureCardRoom.bind(app);
    app.ensureCardRoom = () => {
      if (!app.cardEl || !app.isSheet()) return origECR();
      // the reader's frame before the first nudge of this card session (closing goes back to it)
      if (!this._preCard) this._preCard = app.transform;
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
    // 5. Phone sheet: a pinch or drag while a card is open is the reader's own frame, which
    //    closing the card keeps (no settle back onto the landing frame).
    app.zoom.on('zoom.plcard', e => { if (e.sourceEvent && app.state.cardId) this._cardMoved = true; });
  },

  // ── Sea colour for a year: CSS variables, transitioned by the stylesheet ─────
  applySea(root, year, animate = true) {
    const s = seaFor(year);
    if (!animate) root.classList.add('pl-sea-instant');
    for (const [k, v] of Object.entries(s.vars)) root.style.setProperty(k, v);
    root.dataset.seaInk = s.names.mode;
    if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('pl-sea-instant')));
  },

  // Screen rectangle in which local marks may land, plus obstacles to avoid.
  safeArea(app) {
    const W = app.width, H = app.height;
    if (W < 640) return { l: 34, r: W - 34, t: 196, b: H - 150, avoid: [] };
    return { l: 64, r: W - 64, t: 168, b: H - 128, avoid: [[0, H - 330, 330, H], [W - 340, H - 124, W, H]] };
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
    let cx = (app.width / 2 - T.x) / T.k, cy = ((S.t + S.b) / 2 - T.y) / T.k;
    if (narrow) {
      // phone: zoom until neighbouring marks are ≥ 52 px apart, then centre on the marks
      let dmin = Infinity;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) dmin = Math.min(dmin, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
      if (isFinite(dmin) && dmin > 0) k = Math.max(k, Math.min(app.cfg.camera.maxScale * 1.5, T.k * 1.3, 52 / dmin));
      cx = cx * 0.35 + (mx0 + mx1) / 2 * 0.65; cy = cy * 0.25 + (my0 + my1) / 2 * 0.75;
    }
    // never so close that the marks cannot all fit in the safe area
    const fitK = Math.min((sw - 40) / Math.max(1, mx1 - mx0), (sh - 20) / Math.max(1, my1 - my0));
    k = Math.max(1, Math.min(k, fitK));
    let tx = app.width / 2 - k * cx, ty = (S.t + S.b) / 2 - k * cy;
    // shift so every mark lies inside the safe area
    const sx0 = k * mx0 + tx, sx1 = k * mx1 + tx, sy0 = k * my0 + ty, sy1 = k * my1 + ty;
    if (sx0 < S.l) tx += S.l - sx0; else if (sx1 > S.r) tx -= sx1 - S.r;
    if (sy0 < S.t) ty += S.t - sy0; else if (sy1 > S.b) ty -= sy1 - S.b;
    // and out of the legend / scene-note corners (sideways if there is room, else up)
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

  // Rank card sides by how many other local marks the card would cover.
  rankSides(app) {
    const base = ['right', 'left', 'top', 'bottom'];
    const [mx, my] = app.markerScreen(app.state.cardId);
    const [cw, ch] = app.cardSize;
    const W = app.width, H = app.height, gap = app.cfg.card.gap;
    const ins = app.insets('cardInsets');
    const t = app.transform;
    const marks = app.events.filter(e => app.isLocalEvent(e) && e.id !== app.state.cardId)
      .map(e => { const p = app.projection([e.lon, e.lat]); return [t.applyX(p[0]), t.applyY(p[1])]; });
    // fixed chrome the card should not sit on (legend, banner, panels): weaker than a covered mark
    const sr = app.el.stage.getBoundingClientRect();
    const chrome = ['.mod-legend', '.mod-region-banner', '.mod-back', '.mod-acts', '.mod-year', '.mod-header', '.mod-scene-note']
      .map(q => app.root.querySelector(q)).filter(n => n && +getComputedStyle(n).opacity > 0.1)
      .map(n => { const r = n.getBoundingClientRect(); return [r.left - sr.left, r.top - sr.top, r.right - sr.left, r.bottom - sr.top]; });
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
      for (const [sx, sy] of marks) if (sx > x - 24 && sx < x + cw + 24 && sy > y - 24 && sy < y + ch + 24) c += 100;
      for (const [a0, b0, a1, b1] of chrome) {
        const ov = Math.max(0, Math.min(x + cw, a1 + 6) - Math.max(x, a0 - 6)) * Math.max(0, Math.min(y + ch, b1 + 6) - Math.max(y, b0 - 6));
        if (ov) c += 10 + 40 * Math.min(1, ov / Math.max(1, (a1 - a0) * (b1 - b0)));
      }
      return c + base.indexOf(s);
    };
    return base.slice().sort((a, b) => score(a) - score(b));
  },

  // Hide country names that collide with marks, their names or bigger names.
  cullLabels(ctx) {
    const app = ctx.app;
    const obst = [];
    app.markerSel.filter('.is-local').each(function () {
      [this.querySelector('.pl-mark-disc'), this.querySelector('.pl-tag-text'), this.querySelector('.pl-tag-date')].forEach(n => {
        if (!n) return; const r = n.getBoundingClientRect(); if (r.width) obst.push([r.left - 3, r.top - 3, r.right + 3, r.bottom + 3]);
      });
    });
    ['.mod-region-banner', '.mod-back', '.mod-legend', '.mod-year', '.mod-acts', '.mod-header'].forEach(s => {
      const n = app.root.querySelector(s); if (n) { const r = n.getBoundingClientRect(); if (r.width && getComputedStyle(n).opacity > 0.1) obst.push([r.left, r.top, r.right, r.bottom]); }
    });
    const cand = [];
    app.labelSel.each(function (d) {
      if (d.kind !== 'country') return;
      const on = this.classList.contains('in-region') && this.classList.contains('is-big-enough');
      if (!on) { this.classList.remove('pl-culled'); return; }
      cand.push({ n: this, d, r: this.querySelector('text').getBoundingClientRect() });
    });
    cand.sort((a, b) => (b.d.area || 0) - (a.d.area || 0));
    const hit = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
    const placed = [];
    for (const c of cand) {
      const box = [c.r.left - 2, c.r.top - 1, c.r.right + 2, c.r.bottom + 1];
      const bad = obst.some(o => hit(o, box)) || placed.some(p => hit(p, box));
      c.n.classList.toggle('pl-culled', bad);
      if (!bad) placed.push(box);
    }
  },

  hint(ctx, id) {
    ctx.app.markerSel.classed('is-hinted', d => d.id === id);
  },

  showHover(ctx, id) {
    const app = ctx.app;
    const on = !!id && app.state.view === 'world' && !app.state.flying;
    if (on && this._hoverId !== id) {
      const d = this.rimD && this.rimD.get(id) || '';
      this.p.hover.setAttribute('d', d); this.p.hoverHalo.setAttribute('d', d);
      this._hoverId = id;
    }
    this.hoverG.classList.toggle('is-on', on);
    d3.select(this.g.regionLabels).selectAll('.pl-region-label').classed('is-hover', d => on && d === id);
  },

  decorate(ctx) {
    const { path, app } = ctx;
    const P = this.p; if (!P) return;
    const coast = path(app.coast);
    P.shelfWide.setAttribute('d', coast);
    P.shelf.setAttribute('d', coast);
    P.realm.setAttribute('d', path(this.meshes.realm));
    P.imperial.setAttribute('d', path(this.meshes.imperial));
    this.rimD = new Map([...this.merged].map(([id, g]) => [id, path(g)]));
    const W = ctx.width, H = ctx.height;
    this.bigRect = `M${-W * 4},${-H * 4}h${W * 9}v${H * 9}h${-W * 9}Z`;
    // engraved line-tint for Act II (shown only in Act II)
    const hatch = d3.select(this.g.hatch).selectAll('path').data(this.hatchRows, r => r.c.id).join('path')
      .attr('d', r => path(r.c.feature));
    if (app.trade) this.onColors(app.state.act, app.trade.shownYear ?? app.state.year, ctx);
    else hatch.attr('fill', r => `url(#pl-hatch-${HATCH_BANDS.filter(t => r.st.value >= t).length})`);
    this.drawFormer(ctx);
    const [[sx0], [sx1]] = path.bounds({ type: 'Sphere' });
    this.mapScale = Math.min(1, (sx1 - sx0) / 1360);
    this.drawLabels(ctx);
    this.drawDegrees(ctx);
    this.setLight(ctx, app.state.view === 'region' ? app.state.regionId : this._lightId);
    if (this._hoverId) { const d = this.rimD.get(this._hoverId) || ''; P.hover.setAttribute('d', d); P.hoverHalo.setAttribute('d', d); }
  },

  // Act II: a band of the former power's colour just inside each marked outline (the
  // stroke is clipped to its own shape, so it never spills onto a neighbour's share
  // ink), and the chip beside the country's name.
  drawFormer(ctx) {
    const { path, app } = ctx;
    if (!this.formerRows) return;
    const defs = ctx.defs;
    defs.selectAll('clipPath.pl-former-clip').data(app.trade ? this.formerRows.filter(r => r.home) : this.formerRows, r => r.c.id).join(enter => enter.append('clipPath').attr('class', 'pl-former-clip')
      .attr('id', r => `pl-fclip-${r.c.id}`).call(cp => cp.append('path')))
      .select('path').attr('d', r => path(r.c.feature));
    const banded = app.trade ? this.formerRows.filter(r => r.home) : this.formerRows;
    d3.select(this.g.former).selectAll('path').data(banded, r => r.c.id).join('path')
      .attr('class', r => `pl-former-band${r.home ? ' is-home' : ''}`)
      .attr('data-former', r => r.pid).attr('data-id', r => r.c.id)
      .attr('clip-path', r => `url(#pl-fclip-${r.c.id})`)
      .attr('d', r => path(r.c.feature))
      .style('stroke', r => formerInk(r.pid, app, r.homeId).home);
    this.placeChips(ctx);
  },
  placeChips(ctx) {
    const app = ctx.app;
    app.labelSel.filter(function () { return !!this.dataset.former; }).each(function () {
      const chip = this.querySelector('.pl-chip'), text = this.querySelector('text');
      let w = 0; try { w = text.getComputedTextLength(); } catch (_) { /* not laid out */ }
      if (!w) w = (text.textContent || '').length * 6;
      chip.setAttribute('x', (-w / 2 - 12).toFixed(1));
      chip.style.fill = formerInk(chip.dataset.former, app, chip.dataset.home).home;
    });
  },

  drawLabels(ctx) {
    const { projection, layers } = ctx;
    const g = layers.maplabels, rg = d3.select(this.g.regionLabels);
    g.selectAll('*').remove(); rg.selectAll('*').remove();
    const s = this.mapScale || 1;
    const fs = Math.max(6, 11.5 * s);     // the note step at desktop world scale, then it scales with the map
    // Region names: straight engraved caps, one size, long names on two lines.
    ctx.regions.filter(r => r.legacy || r.countries.some(c => c.region === r.id)).forEach(r => {
      const cfg = REGION_LABELS[r.id] || { at: r.label };
      const pc = projection(cfg.at); if (!pc) return;
      const lines = cfg.lines || [r.name];
      const lg = rg.append('g').datum(r.id).attr('class', 'pl-region-label').attr('data-region', r.id);
      const t = lg.append('text').attr('x', pc[0]).attr('y', pc[1]).attr('font-size', fs.toFixed(2)).style('stroke-width', `${(fs * 0.26).toFixed(2)}px`);
      lines.forEach((line, li) => t.append('tspan').attr('x', pc[0]).attr('dy', li ? '1.18em' : `${(-(lines.length - 1) * 0.59).toFixed(2)}em`).text(line.toUpperCase()));
    });
    // keep every name inside the screen at world view (the phone plate is cropped at the sides)
    const W = ctx.width;
    rg.selectAll('.pl-region-label text').each(function () {
      let b; try { b = this.getBBox(); } catch (_) { return; }
      const dx = b.x < 6 ? 6 - b.x : b.x + b.width > W - 6 ? W - 6 - (b.x + b.width) : 0;
      if (dx) { const x = +this.getAttribute('x') + dx; this.setAttribute('x', x); this.querySelectorAll('tspan').forEach(t => t.setAttribute('x', x)); }
    });
    // Oceans and seas, Fell italic, set on the water.
    SEAS.forEach(sea => {
      const p = projection(sea.at); if (!p) return;
      const f = sea.big ? Math.max(8, sea.fs * s) : sea.fs * Math.max(0.6, s);
      g.append('text').attr('class', `pl-sea-label${sea.big ? ' is-ocean' : ''}`)
        .attr('x', p[0]).attr('y', p[1]).style('--fs', f.toFixed(2)).text(sea.t);
    });
  },

  // Degree numbers just inside the Equal Earth oval: latitudes on the curved sides,
  // longitudes along the flat polar edges.
  drawDegrees(ctx) {
    const { projection } = ctx;
    const items = [];
    const lat = l => (l === 0 ? '0°' : `${Math.abs(l)}°${l > 0 ? 'N' : 'S'}`);
    const lon = l => (l === 0 || Math.abs(l) === 180 ? `${Math.abs(l)}°` : `${Math.abs(l)}°${l > 0 ? 'E' : 'W'}`);
    for (const l of [-60, -30, 0, 30, 60]) {
      items.push({ xy: projection([-179.999, l]), t: lat(l), dx: 7, dy: 0, a: 'start', cls: 'is-side' });
      items.push({ xy: projection([179.999, l]), t: lat(l), dx: -7, dy: 0, a: 'end', cls: 'is-side' });
    }
    // longitudes only along the southern edge: the northern edge is crowded with Arctic coasts
    for (let l = -150; l <= 150; l += 30) items.push({ xy: projection([l, -89.999]), t: lon(l), dx: 0, dy: -9, a: 'middle', cls: l % 60 === 0 ? 'is-60' : '' });
    this.degSel = d3.select(this.degG).selectAll('text').data(items.filter(d => d.xy)).join('text')
      .attr('class', d => d.cls).attr('text-anchor', d => d.a).attr('dx', d => d.dx).attr('dy', d => d.dy).text(d => d.t);
    this.placeDegrees(ctx.app.transform || d3.zoomIdentity);
    requestAnimationFrame(() => this.cullDegrees(ctx.app));
  },
  // at world view, drop the few numbers that would sit under a panel
  cullDegrees(app) {
    if (!this.degSel || app.state.view !== 'world') return;
    const boxes = ['.mod-header', '.mod-year', '.mod-acts', '.mod-legend', '.mod-legend-toggle', '.mod-scene-note', '.mod-world-hint', '.mod-timeline']
      .map(s => app.root.querySelector(s)).filter(Boolean).map(n => n.getBoundingClientRect()).filter(r => r.width);
    this.degSel.each(function () {
      this.classList.remove('is-covered');
      const r = this.getBoundingClientRect();
      if (r.width && boxes.some(b => !(r.right < b.left - 4 || r.left > b.right + 4 || r.bottom < b.top - 4 || r.top > b.bottom + 4))) this.classList.add('is-covered');
    });
  },
  placeDegrees(t) {
    if (this.degSel) this.degSel.attr('transform', d => `translate(${t.applyX(d.xy[0]).toFixed(1)},${t.applyY(d.xy[1]).toFixed(1)})`);
  },

  // ── Spotlight ────────────────────────────────────────────────────────────
  setLight(ctx, id) {
    const P = this.p; if (!P || !this.rimD) return;
    const d = id ? this.rimD.get(id) || '' : '';
    this._lightId = id || null;
    P.hole.setAttribute('d', d ? this.bigRect + d : '');
    P.soft.forEach(p => p.setAttribute('d', d));
    P.wash.setAttribute('d', d);
    P.rim.forEach(p => p.setAttribute('d', d));
  },
  // restart the rim's draw-in without showing the previous state
  resetRim(root) {
    root.classList.add('pl-rim-reset');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('pl-rim-reset')));
  },
  light(ctx) {
    const root = ctx.root;
    if (!root.classList.contains('pl-lit')) {
      // the staggered arrival of the marks applies to this moment only
      root.classList.add('pl-arrive');
      clearTimeout(this._arriveT);
      this._arriveT = setTimeout(() => root.classList.remove('pl-arrive'), 1800);
    }
    root.classList.add('pl-veil', 'pl-lit');
  },

  renderMarker(sel, ctx) {
    const idx = new Map();
    const counts = {};
    ctx.events.forEach(e => { counts[e.regionId] = counts[e.regionId] || 0; idx.set(e.id, counts[e.regionId]++); });
    sel.each(function (d) { d._n = idx.get(d.id); });
    sel.style('--i', d => d._n);
    sel.append('circle').attr('class', 'marker-hit').attr('r', 22);
    sel.append('circle').attr('class', 'pl-pulse').attr('r', 10);
    const mark = sel.append('g').attr('class', 'pl-mark');
    mark.append('circle').attr('class', 'pl-mark-ring').attr('r', 10.5);
    mark.append('circle').attr('class', 'pl-mark-disc').attr('r', 8.6);
    mark.append('text').attr('class', 'pl-mark-num').attr('y', 0.5).text(d => d._n + 1);
    const tag = sel.append('g').attr('class', 'pl-tag');
    tag.append('text').attr('class', 'pl-tag-text').text(d => d.short);
    tag.append('text').attr('class', 'pl-tag-date').text(d => d.date);
    // an event point previews its region's rim at world view, like the land does
    sel.on('pointerenter.pl', (e, d) => { if (ctx.app.state.view === 'world' && e.pointerType !== 'touch') ctx.app.setHover(d.regionId); })
      .on('pointerleave.pl', () => { if (ctx.app.state.view === 'world') ctx.app.setHover(null); });
    this.layoutTags(ctx);
  },

  // Name + date beside each mark; choose the side that avoids neighbouring marks.
  layoutTags(ctx, T) {
    const app = ctx.app;
    const t = T || app.transform || d3.zoomIdentity;
    const narrow = app.root.classList.contains('is-narrow');
    const local = [];
    app.markerSel.each(function (d) {
      const g = d3.select(this);
      let tw = 0, dw = 0;
      try { tw = g.select('.pl-tag-text').node().getComputedTextLength(); dw = g.select('.pl-tag-date').node().getComputedTextLength(); } catch (_) { /* not laid out */ }
      if (!tw) tw = d.short.length * 7;
      if (!dw) dw = d.date.length * 6;
      d._tw = Math.max(tw, narrow ? 0 : dw);
      if (d.xy) local.push({ d, g, x: t.applyX(d.xy[0]), y: t.applyY(d.xy[1]), local: g.classed('is-local') });
    });
    const marks = local.filter(m => m.local);
    const placed = [];
    const hTag = narrow ? 18 : 30;
    for (const m of local) {
      let side = 'right';
      if (m.local) {
        const w = m.d._tw;
        const box = s => s === 'right' ? [m.x + 15, m.y - 13, m.x + 15 + w, m.y - 13 + hTag]
          : s === 'left' ? [m.x - 15 - w, m.y - 13, m.x - 15, m.y - 13 + hTag]
            : s === 'below' ? [m.x - w / 2, m.y + 15, m.x + w / 2, m.y + 15 + hTag] : [m.x - w / 2, m.y - 15 - hTag, m.x + w / 2, m.y - 15];
        const cost = s => {
          const b = box(s); let c = s === 'right' ? 0 : s === 'left' ? 1 : 3;
          for (const o of marks) if (o !== m && o.x > b[0] - 14 && o.x < b[2] + 14 && o.y > b[1] - 14 && o.y < b[3] + 14) c += 10;
          for (const p of placed) if (!(p[2] < b[0] || p[0] > b[2] || p[3] < b[1] || p[1] > b[3])) c += 6;
          if (b[0] < 10 || b[2] > app.width - 10) c += 14;
          return c;
        };
        side = ['right', 'left', 'below', 'above'].reduce((best, s) => cost(s) < cost(best) ? s : best, 'right');
        placed.push(box(side));
      }
      const anchor = side === 'right' ? 'start' : side === 'left' ? 'end' : 'middle';
      const x = side === 'right' ? 15 : side === 'left' ? -15 : 0;
      const y0 = side === 'below' ? 27 : side === 'above' ? (narrow ? -19 : -31) : 1;
      m.g.attr('data-tag', side);
      m.g.select('.pl-tag-text').attr('x', x).attr('y', y0).attr('text-anchor', anchor);
      m.g.select('.pl-tag-date').attr('x', x).attr('y', y0 + 13).attr('text-anchor', anchor);
    }
  },

  renderLegend(act, ctx) {
    const P = theme.palette;
    if (act === 1) {
      return `
        <div class="lg-head"><span class="lg-act">Act I · Formal Independence</span><span class="lg-title">Who administers the territory</span></div>
        <ul class="lg-list lg-powers">
          ${ctx.powers.map(p => `<li class="lg-row" data-power="${p.id}">${swatch(WASH[p.id].colony, `<rect x="1.5" y="1.5" width="19" height="11" fill="none" stroke="${WASH[p.id].edge}" stroke-width="2.4" stroke-opacity=".5"/><rect x="15" width="7" height="14" fill="${WASH[p.id].home}"/>`)}<span>${p.name}</span></li>`).join('')}
          <li class="lg-row">${swatch(BUFF)}<span>Other administrator</span></li>
          <li class="lg-row lg-independent">${swatch(PAPER)}<span>Independent</span></li>
          <li class="lg-row lg-settler">${swatch(PAPER, SETTLER_LINES)}<span>Settler-colonial state</span></li>
        </ul>
        <div class="lg-lines">
          <span><svg viewBox="0 0 26 8"><path d="M1 4H25" stroke="${INK}" stroke-width="2.2"/></svg>Realm frontier</span>
          <span><svg viewBox="0 0 26 8"><path d="M1 4H25" stroke="${INK}" stroke-opacity=".55" stroke-width=".8" stroke-dasharray="2 1.6"/></svg>Within a realm</span>
        </div>
        <div class="lg-foot">Deeper band: the homeland · Demo data, invented powers</div>`;
    }
    if (ctx.app.trade) return this.tradeLegend(ctx);
    const uid = `pl${++uidSeq}`;
    const Wr = 200;
    const stops = d3.range(0, 1.0001, 0.1).map(t => `<stop offset="${t.toFixed(1)}" stop-color="${RAMP(t)}"/>`).join('');
    const hp = [6, 4, 2.6].map((s, i) => `<pattern id="${uid}-h${i + 1}" patternUnits="userSpaceOnUse" width="${s}" height="${s}"><line x1="0" y1="0" x2="${s}" y2="0" class="pl-hatch-line"/></pattern>`).join('');
    const bands = HATCH_BANDS.map((t, i) => `<rect x="${t * Wr}" width="${((HATCH_BANDS[i + 1] || 1) - t) * Wr}" height="12" fill="url(#${uid}-h${i + 1})"/>`).join('');
    const ticks = [[0, '>0%'], [25, '25'], [50, '50'], [75, '75'], [100, '100%']].map(([v, l]) => `<span style="left:${v}%">${l}</span>`).join('');
    return `
      <div class="lg-head"><span class="lg-act">Act II · Trade Dependence</span><span class="lg-title">Share of exports going to the former colonial power</span></div>
      <div class="lg-ramp pl-ramp"><svg viewBox="0 0 ${Wr} 12" preserveAspectRatio="none"><defs><linearGradient id="${uid}-g">${stops}</linearGradient>${hp}</defs>
        <rect width="${Wr}" height="12" fill="url(#${uid}-g)"/>${bands}<rect x=".5" y=".5" width="${Wr - 1}" height="11" class="pl-sw-rule"/>
        ${HATCH_BANDS.map(t => `<line x1="${t * Wr}" x2="${t * Wr}" y1="0" y2="12" class="pl-sw-tick"/>`).join('')}</svg>
        <div class="lg-ramp-ticks">${ticks}</div>
        <div class="pl-ramp-note">One ink, paper to deep sepia; engraved lines from 25%</div></div>
      <ul class="lg-list">
        <li class="lg-row lg-zero">${ZERO_SW}<span>Exactly 0%</span></li>
        <li class="lg-row lg-nodata">${swatch(PAPER, NODATA_LINES)}<span>No data</span></li>
        <li class="lg-row">${swatch(P.na)}<span>Not in scope</span></li>
        <li class="lg-row lg-settler">${swatch(P.na, SETTLER_LINES)}<span>Settler-colonial state</span></li>
      </ul>
      <div class="lg-lines"><span><svg viewBox="0 0 26 8"><path d="M1 4H25" stroke="#6e2418" stroke-width="2.2" stroke-dasharray="5 2.6"/></svg>Former imperial frontier</span></div>
      <section class="pl-former-key" aria-label="Former colonial power, demo">
        <div class="pl-former-head"><span>Former colonial power</span><em>outline &amp; name chip · demo</em></div>
        <ul class="pl-former-list">${ctx.powers.filter(p => FORMER[p.id]).map(p => {
          // One outlined swatch per homeland (Power E: Netherlands mauve and Spain gamboge).
          const sws = FORMER[p.id].map(h => {
            const ink = formerInk(p.id, ctx.app, h);
            return `<span class="lg-swatch" data-home="${h}"><svg viewBox="0 0 22 14" aria-hidden="true"><rect width="22" height="14" fill="${P.na}"/><rect x="1.6" y="1.6" width="18.8" height="10.8" fill="none" stroke="${ink.home}" stroke-width="2.2"/><rect x=".5" y=".5" width="21" height="13" class="pl-sw-rule"/></svg></span>`;
          }).join('');
          return `<li data-former="${p.id}">${sws}<span>${ctx.esc(p.name)}</span></li>`;
        }).join('')}</ul>
        <div class="pl-former-note">Each homeland keeps its Act I colour · not a trade value</div>
      </section>
      <div class="lg-foot">Demo data · invented shares and powers</div>`;
  },

  // Act II legend with the author's data: the workbook's six classes, the other states, lines,
  // and the former powers' colours (chips beside names, bands inside homelands).
  tradeLegend(ctx) {
    const trade = ctx.app.trade, esc = ctx.esc;
    // Classes the data never uses are left out (no year has a verified 0 %).
    const usedBins = new Set(Object.values(trade.rows).flatMap(r => [...r.bin]));
    const bins = trade.data.bins.filter(b => usedBins.has(b.key));
    const lines = n => { let d = ''; const gap = n === 1 ? 4 : 2.6; for (let y = gap / 2; y < 14; y += gap) d += `M0,${y.toFixed(1)}H22`; return `<path d="${d}" stroke="rgba(30,18,8,.5)" stroke-width=".6"/>`; };
    const cell = b => {
      const extra = b.key === '0' ? '<rect x="3.5" y="3.5" width="15" height="7" fill="none" class="pl-sw-dotted"/>' : BIN_HATCH[b.key] ? lines(BIN_HATCH[b.key]) : '';
      return `<li class="a2-bin" data-bin="${b.key}" title="${esc(b.name ? `${b.name}: ${b.label}` : b.label)}">${swatch(b.key === '0' ? PAPER : BIN_FILL[b.key], extra)}<span>${BIN_SHORT[b.key] || esc(b.label)}</span></li>`;
    };
    const dots = '<g class="pl-before-dots">' + d3.range(0, 5).map(i => d3.range(0, 3).map(j => `<circle cx="${2.2 + i * 4.4 + (j % 2) * 2.2}" cy="${2.6 + j * 4.4}" r=".55"/>`).join('')).join('') + '</g>';
    // Every power named in the data that has a colour, so each homeland band has a key entry
    // (Italy, for one, is only ever a second former power, of Somalia).
    const used = [...new Set(Object.values(trade.rows).flatMap(r => r.former))].filter(c => HOME_INK[c]);
    const order = ['GBR', 'FRA', 'ESP', 'PRT', 'BEL', 'NLD', 'USA', 'ITA', 'DNK', 'JPN', 'AUS', 'NZL', 'ZAF'];
    used.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return `
      <div class="lg-head"><span class="lg-act">Act II · Trade Dependence</span><span class="lg-title">Share of exports going to the former colonial power</span></div>
      <ul class="a2-bins">${bins.map(cell).join('')}</ul>
      <div class="pl-ramp-note">Percent of goods exports${bins.some(b => b.key === '0') ? ' · 0 means a verified zero' : ' · very low to very high'}</div>
      <ul class="lg-list a2-states">
        <li class="lg-row lg-nodata">${swatch(PAPER, NODATA_LINES)}<span>No data</span></li>
        <li class="lg-row a2-before-key">${swatch(BEFORE_BG, dots)}<span>Not yet counted: before the first full year of independence</span></li>
        <li class="lg-row">${swatch(NA)}<span>Not in scope</span></li>
        <li class="lg-row lg-settler">${swatch(NA, SETTLER_LINES)}<span>Settler-colonial state</span></li>
        <li class="lg-row a2-nsgt-key"><span class="lg-swatch"><svg viewBox="0 0 22 14" aria-hidden="true"><circle cx="11" cy="7" r="4.4" class="a2-nsgt-ring"/><circle cx="11" cy="7" r="1.6" class="a2-nsgt-dot"/></svg></span><span>UN Non-Self-Governing Territory (2025)</span></li>
      </ul>
      <div class="lg-lines"><span><svg viewBox="0 0 26 8"><path d="M1 4H25" stroke="#6e2418" stroke-width="2.2" stroke-dasharray="5 2.6"/></svg>Former imperial frontier</span></div>
      <section class="pl-former-key" aria-label="Former colonial power">
        <div class="pl-former-head"><span>Former colonial power</span><em>chip by the name · band in the homeland</em></div>
        <ul class="pl-former-list a2-former-list">${used.map(code => {
          const ink = formerInk(code, ctx.app);
          return `<li data-former="${code}"><span class="a2-chip" style="background:${ink.home}"></span><span>${esc(trade.powerName(code))}</span></li>`;
        }).join('')}</ul>
      </section>
      <div class="lg-foot">${esc(trade.data.source.label)} · goods exports, current US$</div>`;
  },

  renderCard(ev, region, ctx) {
    const n = ctx.events.filter(e => e.regionId === ev.regionId).findIndex(e => e.id === ev.id);
    const kind = ev.kind ? ev.kind.charAt(0).toUpperCase() + ev.kind.slice(1) : '';
    const esc = ctx.esc;
    return `
      <button type="button" class="pl-close" data-close aria-label="Close card">${CLOSE_ICON}</button>
      <div class="pl-scroll">
        <div class="pl-kicker"><span class="pl-no" aria-label="Entry ${n + 1}">${n + 1}</span><span class="pl-region">${esc(region.name)}</span></div>
        <h2 class="pl-title">${esc(ev.title)}</h2>
        <div class="pl-meta"><span class="pl-date">${esc(ev.date)}</span><span class="pl-sep" aria-hidden="true">·</span><span class="pl-place">${esc(ev.place)}</span>${kind ? `<span class="pl-kind">${esc(kind)}</span>` : ''}</div>
        <div class="pl-rule" aria-hidden="true"></div>
        <div class="pl-body">${ev.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <div class="pl-foot"><span class="pl-source">${esc(ev.source || '')}</span>${ev.demo ? '<span class="pl-stamp">Demo data</span>' : ''}</div>
      </div>`;
  },

  // Act II, author's data: the line-tint follows the year's class (25 % and over).
  onColors(act, year, ctx) {
    const trade = ctx.app.trade;
    if (!trade || !this.g || act !== 2) return;
    d3.select(this.g.hatch).selectAll('path').attr('fill', r => {
      const st = trade.status(r.c, year);
      return st.kind === 'share' && BIN_HATCH[st.bin] ? `url(#pl-hatch-${BIN_HATCH[st.bin]})` : 'none';
    });
  },

  onCardPosition(info, ctx) {
    const d = ctx.root.querySelector('.mod-connector-path').getAttribute('d') || '';
    this.connUnder.setAttribute('d', d);
  },

  onZoom(t, ctx) {
    // Keep engraved patterns at a constant on-screen density (stepped, so it stays cheap).
    const k = t.k;
    if (!this._patK || Math.abs(Math.log(k / this._patK)) > 0.12 || (k === 1 && this._patK !== 1)) this.scalePatterns(ctx, k);
    this.placeDegrees(t);
    // user pan / wheel at rest: re-run label culling once the motion settles
    if (!ctx.app.state.flying && ctx.app.state.view === 'region') {
      clearTimeout(this._cullT);
      this._cullT = setTimeout(() => { this.layoutTags(ctx); this.cullLabels(ctx); }, 140);
    }
  },
  scalePatterns(ctx, k) {
    this._patK = k;
    const s = (1 / k).toFixed(4);
    ctx.defs.selectAll('.pl-zpat').each(function () { this.setAttribute('patternTransform', `scale(${s}) ${this.dataset.extra || ''}`); });
  },

  onFlyStart(info, ctx) {
    const root = ctx.root, app = ctx.app;
    clearTimeout(this._litT);
    clearTimeout(this._incoming);
    if (this.tip) this.tip.classList.remove('is-on');
    this.showHover(ctx, null);
    if (info.isBack) { root.classList.remove('pl-lit', 'pl-veil', 'pl-arrive'); return; }
    // the veil is already down (it drops on the click); the light comes in the last
    // fifth of the flight: rim draws in, the region brightens, then marks appear
    root.classList.remove('pl-lit', 'pl-arrive');
    root.classList.add('pl-veil');
    this.resetRim(root);
    root.classList.add('pl-incoming');
    this._incoming = setTimeout(() => root.classList.remove('pl-incoming'), info.duration * 0.55);
    this.layoutTags(ctx, info.to);
    this._litT = setTimeout(() => { if (app.state.flying && app.state.view === 'region') this.light(ctx); }, info.duration * 0.8);
  },

  onFlyEnd(info, ctx) {
    const root = ctx.root, app = ctx.app;
    clearTimeout(this._litT);
    clearTimeout(this._incoming);
    root.classList.remove('pl-incoming');
    this.scalePatterns(ctx, app.transform.k);
    this.layoutTags(ctx);
    if (!info.isBack && app.state.view === 'region') { this.light(ctx); this.cullLabels(ctx); }
    if (info.isBack) this.cullDegrees(app);
  },

  onState(evt, ctx) {
    const { app, root } = ctx;
    if (evt.type === 'year' || evt.type === 'act') this.applySea(root, app.state.year, true);
    if (evt.type === 'region') {
      clearTimeout(this._darkT);
      const id = evt.state.regionId;
      const keep = this._lightId === id && root.classList.contains('pl-lit');
      if (!keep) {
        root.classList.remove('pl-lit', 'pl-arrive');
        this.resetRim(root);
        this.setLight(ctx, id);
      }
      root.classList.add('pl-veil');     // the veil drops on the click
      // instant landings (URL ?region=…) and same-region clicks have no flight
      setTimeout(() => { if (!app.state.flying && app.state.view === 'region' && app.state.regionId === id) { this.light(ctx); this.layoutTags(ctx); this.cullLabels(ctx); } }, 40);
    }
    if (evt.type === 'world') {
      clearTimeout(this._litT);
      root.classList.remove('pl-lit', 'pl-veil', 'pl-arrive');   // veil and rim leave together
      this._darkT = setTimeout(() => { if (app.state.view === 'world') this.setLight(ctx, null); }, 700);
    }
    if (evt.type === 'region' || evt.type === 'world' || evt.type === 'act') {
      const r = app.state.view === 'region' && app.regionById.get(app.state.regionId);
      const evs = r ? ctx.events.filter(e => app.isLocalEvent(e, r)) : [];
      // numbered as on the markers and cards (within the event's own demo region)
      const no = e => ctx.events.filter(o => o.regionId === e.regionId).indexOf(e) + 1;
      this.key.innerHTML = evs.map(e => `<button type="button" data-ev="${e.id}"><b>${no(e)}</b>${ctx.esc(e.short)}</button>`).join('');
    }
    if (evt.type === 'card-open' || evt.type === 'card-close') {
      this.key.querySelectorAll('[data-ev]').forEach(b => b.classList.toggle('is-current', b.dataset.ev === app.state.cardId));
    }
    // phone: once the sheet is closed, settle the map back onto the landing frame
    // (the sheet had pushed the marker up); same region, same zoom, year and act untouched
    // A pinch or pan before the card opened is kept too: the camera returns to the frame the
    // reader had when the card opened (the landing frame if they had not moved).
    const moved = this._cardMoved, back = this._preCard;
    if (evt.type === 'card-close' || evt.type === 'region' || evt.type === 'world') { this._cardMoved = false; this._preCard = null; }
    if (evt.type === 'card-close' && !moved && app.isSheet() && app.state.view === 'region' && !app.state.flying) {
      app.stopCamera();
      app.svg.transition('nudge').duration(app.cfg.camera.cardPanDuration).ease(d3.easeCubicInOut)
        .call(app.zoom.transform, back || app.regionTransform(app.state.regionId, app.lastFocus))
        .on('end', () => { this.layoutTags(ctx); this.cullLabels(ctx); });
    }
  },
};

export default theme;
