// ─────────────────────────────────────────────────────────────────────────────
// Style 2 · GAZETTEER — a Victorian printed atlas plate.
// One printer's ink system for both acts:
//   Act I  = hand-tinted watercolour washes of five inks over bare paper, each wash
//            pooling darker along its boundary (border tinting), fine engraved lines.
//   Act II = the same plate re-printed in a single sepia ink: paper → deep ink, with
//            engraved line-tint (hatch density) reinforcing the value.
// Mercator plate cropped 57°S–80°N, neatline with alternating degree bars, a title
// cartouche, numbered engraved symbols and gazetteer-entry cards on leader lines.
// All drawing is original (inline SVG / canvas-generated paper).
// ─────────────────────────────────────────────────────────────────────────────
import { statusFor, SETTLER } from '../../shared/demo-data.js';

const d3 = window.d3;

const INK = '#2a1f16';
const CARMINE = '#9b2d24';
const PAPER = '#f4ecd6';
const LAT_N = 80, LAT_S = -57;          // the plate as fitted on desktop
const CLIP_N = 85, CLIP_S = -84;        // printed sea runs on past the fit (fills the phone frame)
const Y = phi => Math.log(Math.tan(Math.PI / 4 + phi * Math.PI / 360));

// Five watercolour inks: colony wash, home (deeper) wash, pooled edge.
const WASH = {
  A: { colony: '#e6b0a0', home: '#c97a66', edge: '#b4604c' },   // rose madder
  B: { colony: '#a9bfce', home: '#7393ab', edge: '#5b7d97' },   // Prussian wash
  C: { colony: '#e8cd85', home: '#cda44f', edge: '#b88f35' },   // gamboge
  D: { colony: '#b4c697', home: '#86a06b', edge: '#6e8a55' },   // sap green
  E: { colony: '#c6afcb', home: '#9a7fa5', edge: '#82668e' },   // mauve
};
// Act II: one sepia ink, paper → deep ink.
const RAMP = d3.scaleLinear()
  .domain([0, 0.25, 0.5, 0.75, 1])
  .range(['#e5c992', '#d4ab74', '#b08354', '#764b2c', '#3b2414'])
  .interpolate(d3.interpolateLab);
const HATCH_BANDS = [0.25, 0.5, 0.75]; // engraved line-tint begins at 25 %, densifies at 50 / 75 %

const SEA_LABELS = [
  { t: 'North Atlantic Ocean', ll: [-42, 31] },
  { t: 'South Atlantic Ocean', ll: [-12, -34] },
  { t: 'Pacific Ocean', ll: [-135, 8] },
  { t: 'Pacific Ocean', ll: [168, 18] },
  { t: 'Indian Ocean', ll: [76, -22] },
];
const LINES = [
  { t: 'Tropic of Cancer', lat: 23.44, at: -52 },
  { t: 'Equator', lat: 0, at: -28 },
  { t: 'Tropic of Capricorn', lat: -23.44, at: -24 },
];

// World-view region names: placed clear of the engraved event marks, long names set on two lines.
const LABEL_AT = {
  'east-africa': [62, -4], 'central-southern-africa': [25, -29], 'north-africa-west-asia': [14, 25],
  'caribbean': [-104, 14], 'south-asia': [79, 21], 'southeast-asia': [125, 14], 'oceania': [139, -31],
  'west-africa': [-4, 11], 'south-america': [-62, -24], 'europe': [20, 54], 'north-america': [-98, 43],
};
const LABEL_LINES = {
  'east-africa': ['East Africa &', 'Indian Ocean'], 'central-southern-africa': ['Central &', 'Southern Africa'],
  'north-africa-west-asia': ['North Africa &', 'West Asia'], 'caribbean': ['Caribbean &', 'Central America'],
  'north-east-asia': ['Russia, Central', '& East Asia'],
};
const KIND_SYM = {
  independence: 'star', revolution: 'star',
  conflict: 'tri', protest: 'tri',
  partition: 'sq', dissolution: 'sq', settler: 'sq',
};
const symOf = kind => KIND_SYM[kind] || 'dot';
function symSvg(kind, r = 7) {
  const s = symOf(kind);
  if (s === 'star') {
    const pts = d3.range(10).map(i => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r * 1.05; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
    return `<path class="gz-sym-shape" d="M${pts.map(p => p.map(v => v.toFixed(2)).join(',')).join('L')}Z"/>`;
  }
  if (s === 'tri') return `<path class="gz-sym-shape" d="M0,${-r * 1.05}L${r * 0.95},${r * 0.72}L${-r * 0.95},${r * 0.72}Z"/><circle class="gz-sym-pip" r="${r * 0.22}" cy="${r * 0.12}"/>`;
  if (s === 'sq') return `<rect class="gz-sym-shape" x="${-r * 0.8}" y="${-r * 0.8}" width="${r * 1.6}" height="${r * 1.6}"/><rect class="gz-sym-pip" x="${-r * 0.25}" y="${-r * 0.25}" width="${r * 0.5}" height="${r * 0.5}"/>`;
  return `<circle class="gz-sym-shape" r="${r}"/><circle class="gz-sym-ring" r="${r * 0.6}"/><circle class="gz-sym-pip" r="${r * 0.22}"/>`;
}
const KIND_NAME = k => k.charAt(0).toUpperCase() + k.slice(1);

function dms(v, pos, neg) {
  const a = Math.abs(v), d = Math.floor(a), m = Math.round((a - d) * 60);
  return `${d}°${String(m).padStart(2, '0')}′ ${v >= 0 ? pos : neg}`;
}
const degLon = l => (l === 0 || Math.abs(l) === 180) ? `${Math.abs(l)}°` : `${Math.abs(l)}°${l > 0 ? 'E' : 'W'}`;
const degLat = l => l === 0 ? '0°' : `${Math.abs(l)}°${l > 0 ? 'N' : 'S'}`;

// ── Paper: generated once on a canvas, tiled as a CSS background ──────────────
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function makePaper() {
  const S = 360, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); const r = rng(11);
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  g.filter = 'blur(16px)';
  for (let i = 0; i < 46; i++) {
    const x = r() * S, y = r() * S, rad = 12 + r() * 40, a = 0.012 + r() * 0.03;
    g.fillStyle = `rgba(${110 + r() * 30 | 0},${80 + r() * 20 | 0},40,${a})`;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.beginPath(); g.arc(x + dx, y + dy, rad, 0, 7); g.fill(); }
  }
  g.filter = 'none';
  g.strokeStyle = 'rgba(90,60,30,.07)'; g.lineWidth = 0.6;
  for (let i = 0; i < 70; i++) {
    const x = r() * S, y = r() * S, l = 4 + r() * 12, a = r() * Math.PI;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + r() * 2, y + Math.sin(a) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.85; }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

// ── Plate geometry helpers ───────────────────────────────────────────────────
const S = { frame: null, band: 9, lens: null, patK: 0, regionNo: new Map() };
function frameRect(W, H, narrow) {
  return narrow ? { x0: 6, y0: 6, x1: W - 6, y1: H - 66 } : { x0: 16, y0: 16, x1: W - 16, y1: H - 86 };
}
function bandOf(narrow) { return narrow ? 7 : 9; }

function zpat(id, w, h, inner, extra = '') {
  return `<pattern id="${id}" class="gz-zpat" data-extra="${extra}" patternUnits="userSpaceOnUse" width="${w}" height="${h}" patternTransform="${extra}">${inner}</pattern>`;
}
function patternDefs(prefix = '', zoomable = true) {
  const P = id => prefix + id;
  const mk = zoomable ? zpat : (id, w, h, inner, extra = '') => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}" patternTransform="${extra}">${inner}</pattern>`;
  return [
    // settler-colonial: fine carmine diagonal engraving (both acts)
    mk(P('pat-settler'), 5, 5, `<line x1="0" y1="0" x2="0" y2="5" class="gz-pl-settler"/>`, 'rotate(45)'),
    // no data: engraved cross-hatch on bare paper
    mk(P('pat-nodata'), 5, 5, `<rect width="5" height="5" class="gz-pl-paper"/><line x1="0" y1="0" x2="0" y2="5" class="gz-pl-cross"/><line x1="0" y1="0" x2="5" y2="0" class="gz-pl-cross"/>`, 'rotate(45)'),
    // line-tint for Act II density bands
    mk(P('gz-hatch-1'), 6, 6, `<line x1="0" y1="0" x2="6" y2="0" class="gz-pl-hatch"/>`),
    mk(P('gz-hatch-2'), 4, 4, `<line x1="0" y1="0" x2="4" y2="0" class="gz-pl-hatch"/>`),
    mk(P('gz-hatch-3'), 2.6, 2.6, `<line x1="0" y1="0" x2="2.6" y2="0" class="gz-pl-hatch"/>`),
  ].join('');
}

// ── Theme ─────────────────────────────────────────────────────────────────────
export default {
  id: 'gazetteer',
  name: 'Gazetteer',
  tagline: 'Victorian printed map: paper, engraved type, one ink system for rule and trade.',

  projection() {
    const p = d3.geoMercator();
    // Fit the cropped plate (57°S – 80°N) rather than the sphere, and clip to it.
    p.fitExtent = function ([[x0, y0], [x1, y1]]) {
      const yn = Y(LAT_N), ys = Y(LAT_S);
      const s = Math.min((x1 - x0) / (2 * Math.PI), (y1 - y0) / (yn - ys));
      const tx = (x0 + x1) / 2, ty = (y0 + y1) / 2 + s * (yn + ys) / 2;
      p.scale(s).translate([tx, ty]);
      p.clipExtent([[tx - Math.PI * s, ty - s * Y(CLIP_N)], [tx + Math.PI * s, ty - s * Y(CLIP_S)]]);
      return p;
    };
    return p;
  },

  palette: {
    admin: Object.fromEntries(Object.entries(WASH).map(([k, v]) => [k, v.colony])),
    home: Object.fromEntries(Object.entries(WASH).map(([k, v]) => [k, v.home])),
    other: '#d9d2c0',
    independent: PAPER,
    trade: t => RAMP(t),
    zero: '#faf5e8',
    nodata: 'url(#pat-nodata)',
    na: '#d3cdbd',
  },

  worldInsets: (W, H, n) => {
    const f = frameRect(W, H, n), b = bandOf(n) + 3;
    if (n) return { top: 150, left: f.x0 + b, right: W - f.x1 + b, bottom: Math.max(H - f.y1 + b, H - 150 - (W - 2 * (f.x0 + b)) / 1.74 - 40) };
    return { top: f.y0 + b, left: f.x0 + b, right: W - f.x1 + b, bottom: H - f.y1 + b };
  },
  regionInsets: (W, H, n) => n
    ? { top: 212, right: 26, bottom: 66 + 70, left: 26 }
    : { top: 128, right: 300, bottom: 86 + 44, left: 70 },
  // desktop: keep the whole entry (with its double rule) inside the neatline
  cardInsets: (W, H, n) => n ? { top: 10, right: 0, bottom: 0, left: 0 } : { top: 30, right: 30, bottom: 102, left: 30 },

  camera: {
    duration: 'auto', speed: 0.75, minDuration: 1300, maxDuration: 1950,
    ease: d3.easeSinInOut, rho: 1.0, maxScale: 9, clickBias: 0.3,
    backDuration: 1350, cardPanDuration: 650,
  },
  card: { connector: 'line', gap: 58, sides: ['right', 'left', 'top', 'bottom'], sheetMaxRatio: 0.54 },
  labels: { countries: true, regions: true, minArea: 7 },
  timing: { playStep: 1200, finaleHold: 2600, rewind: 1500 },
  text: {
    title: 'Map of Decolonization',
    worldHint: 'Click any territory or engraved mark to bring the plate closer.',
    regionHint: 'Click a numbered mark to read its gazetteer entry.',
    emptyRegionHint: 'No demo entries engraved on this plate.',
    back: 'Back to world',
    sceneNote: 'Demo data · every year shows the same 1960 demo layer',
    finale: 'Is it over?',
  },

  defs(defs) {
    defs.selectAll('#pat-settler, #pat-nodata').remove();
    defs.node().insertAdjacentHTML('beforeend', patternDefs());
  },

  mount(ctx) {
    const { root, app } = ctx;
    root.style.setProperty('--gz-paper', `url(${makePaper()})`);
    // paper grain over everything printed (multiply), plus a soft foxed vignette
    root.insertAdjacentHTML('beforeend', '<div class="gz-grain" aria-hidden="true"></div><div class="gz-vignette" aria-hidden="true"></div>');
    // neatline (screen space)
    const stage = root.querySelector('.mod-stage');
    const neat = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    neat.setAttribute('class', 'gz-neat'); neat.setAttribute('aria-hidden', 'true');
    neat.innerHTML = '<path class="gz-neat-paper"/><path class="gz-neat-bars"/><path class="gz-neat-rules"/><g class="gz-neat-labels"></g>';
    stage.insertBefore(neat, root.querySelector('.mod-connector'));
    S.neat = d3.select(neat);
    // cartouche content
    root.querySelector('.mod-subtitle').innerHTML = '<span class="gz-sub-a">A Gazetteer of Rule &amp; Trade</span><span class="gz-sub-b">Plate drawn for comparison · Style 2</span>';
    root.querySelector('.mod-header').insertAdjacentHTML('afterbegin', '<span class="gz-orn gz-orn-l" aria-hidden="true"></span><span class="gz-orn gz-orn-r" aria-hidden="true"></span>');
    // scale of years caption
    root.querySelector('.mod-timeline').insertBefore(Object.assign(document.createElement('span'), { className: 'gz-scale-cap', innerHTML: 'Scale<br>of Years' }), root.querySelector('.mod-track'));
    // leader line draws itself
    root.querySelector('.mod-connector-path').setAttribute('pathLength', '1');
    // index to the plate (desktop)
    root.insertAdjacentHTML('beforeend', '<nav class="gz-index" aria-label="Index to this plate"><div class="gz-index-cap">Index to the Plate</div><div class="gz-index-region"></div><ol class="gz-index-list"></ol><div class="gz-index-foot">Entries are demo data</div></nav>');
    S.index = root.querySelector('.gz-index');
    S.index.addEventListener('click', e => {
      const b = e.target.closest('button[data-id]'); if (!b) return;
      e.stopPropagation();
      if (app.state.flying) return;
      app.openCard(b.dataset.id);
    });
    S.index.addEventListener('pointerover', e => { const b = e.target.closest('button[data-id]'); app.markerSel.classed('is-hint', d => !!b && d.id === b.dataset.id); });
    S.index.addEventListener('pointerout', () => app.markerSel.classed('is-hint', false));

    // Landing frame: keep every local mark clear of the cartouche, banner and index.
    // (Wraps the engine's regionTransform on this instance; see report: wished-for hook.)
    const baseRT = app.regionTransform.bind(app);
    app.regionTransform = (id, focus) => {
      let T = baseRT(id, focus);
      const xys = [];
      app.markerSel.each(d => { if (d.regionId === id && d.xy) xys.push(d.xy); });
      if (!xys.length) return T;
      const W = app.width, H = app.height, n = root.classList.contains('is-narrow');
      const compact = !n && W <= 1200;
      const safe = n ? [30, 214, W - 30, H - 156] : [70, 170, W - 330, H - 140];
      const proj = TT => xys.map(p => [TT.applyX(p[0]), TT.applyY(p[1])]);
      let pts = proj(T);
      // Phone: the region frame is far wider than its marks; bring the plate closer so
      // clustered marks (e.g. the Antilles) spread out and their names have room.
      if (n && pts.length > 1) {
        const padX = 70, padY = 46;
        const ew = d3.max(pts, p => p[0]) - d3.min(pts, p => p[0]), eh = d3.max(pts, p => p[1]) - d3.min(pts, p => p[1]);
        const f = Math.min((safe[2] - safe[0] - 2 * padX) / Math.max(ew, 1), (safe[3] - safe[1] - 2 * padY) / Math.max(eh, 1));
        const k2 = Math.min(12, T.k * Math.max(1, Math.min(f, 2.2)));
        if (k2 > T.k * 1.04) {
          const cx = (d3.min(pts, p => p[0]) + d3.max(pts, p => p[0])) / 2, cy = (d3.min(pts, p => p[1]) + d3.max(pts, p => p[1])) / 2;
          const [mx, my] = T.invert([cx, cy]);
          T = d3.zoomIdentity.translate((safe[0] + safe[2]) / 2 - k2 * mx, (safe[1] + safe[3]) / 2 - k2 * my).scale(k2);
          pts = proj(T);
        }
      }
      const shift = (lo, hi, a, b) => (hi - lo > b - a) ? ((a + b) - (lo + hi)) / 2 : lo < a ? a - lo : hi > b ? b - hi : 0;
      let dx = shift(d3.min(pts, p => p[0]), d3.max(pts, p => p[0]), safe[0], safe[2]);
      let dy = shift(d3.min(pts, p => p[1]), d3.max(pts, p => p[1]), safe[1], safe[3]);
      // Desktop: keep marks out from under the open Explanation panel (bottom-left)
      if (!n && !compact) {
        const lg = [20, H - 116 - (app.el.legend.offsetHeight || 200) - 16, 36 + (app.el.legend.offsetWidth || 268) + 24, H];
        const under = pts.map(p => [p[0] + dx, p[1] + dy]).filter(p => p[0] > lg[0] && p[0] < lg[2] && p[1] > lg[1]);
        if (under.length) {
          const maxX = d3.max(pts, p => p[0]) + dx;
          const room = safe[2] - maxX, need = lg[2] - d3.min(under, p => p[0]);
          if (need <= room) dx += need; else { const minY = d3.min(pts, p => p[1]) + dy; dy -= Math.min(d3.max(under, p => p[1]) - lg[1], Math.max(0, minY - safe[1])); }
        }
      }
      return d3.zoomIdentity.translate(T.x + dx, T.y + dy).scale(T.k);
    };

    // Card placement: of the sides that fit, choose the one that hides the fewest other
    // marks, labels and plate furniture (wraps the engine method on this instance).
    const basePC = app.positionCard.bind(app);
    app.positionCard = (measure) => {
      basePC(measure);
      if (!measure || !app.cardEl || app.isSheet() || S.cardPan) return;
      const best = bestCardSide(app);
      if (!best) return;
      if (best.dx || best.dy) {
        // the entry rides on its side while the plate slides to make room for it
        const t = app.transform, saved = app.cfg.card.sides;
        app.cfg.card.sides = [best.s]; app.cardSide = best.s; S.cardPan = true;
        basePC(false);
        app.stopCamera();
        const done = () => { app.cfg.card.sides = saved; S.cardPan = false; };
        app.svg.transition('nudge').duration(app.cfg.camera.cardPanDuration).ease(d3.easeSinInOut)
          .call(app.zoom.transform, d3.zoomIdentity.translate(t.x + best.dx, t.y + best.dy).scale(t.k))
          .on('end', done).on('interrupt', done);
      } else if (best.s !== app.cardSide) { app.cardSide = best.s; basePC(false); }
    };

    // Hover: engraved name slip that follows the pointer in world view
    const tip = document.createElement('div');
    tip.className = 'gz-tip'; tip.setAttribute('aria-hidden', 'true');
    root.appendChild(tip);
    const hideTip = () => tip.classList.remove('is-on');
    ctx.svg.on('pointermove.gz', e => {
      if (e.pointerType === 'touch' || app.state.view !== 'world' || app.state.flying || root.classList.contains('is-narrow')) { hideTip(); return; }
      const m = e.target.closest && e.target.closest('.marker');
      const md = m && d3.select(m).datum();
      const rid = md ? md.regionId : app.hoverRegion;
      if (!rid) { hideTip(); return; }
      const r = app.regionById.get(rid);
      tip.innerHTML = md
        ? `<span class="gz-tip-k">${ctx.esc(md.date)}</span><span class="gz-tip-n">${ctx.esc(md.title)}</span><span class="gz-tip-h">Click to bring ${ctx.esc(r.name)} closer</span>`
        : `<span class="gz-tip-n gz-tip-sc">${ctx.esc(r.name)}</span><span class="gz-tip-h">Click to bring this plate closer</span>`;
      const sr = app.el.stage.getBoundingClientRect();
      const x = e.clientX - sr.left, y = e.clientY - sr.top;
      const flip = x > app.width - 260;
      tip.style.transform = `translate(${Math.round(flip ? x - 16 : x + 16)}px, ${Math.round(y + 18)}px) translateX(${flip ? '-100%' : '0'})`;
      tip.classList.add('is-on');
      app.markerSel.classed('is-hint', d => !!md && d.id === md.id);
    }).on('pointerleave.gz', () => { hideTip(); app.markerSel.classed('is-hint', false); });
    ctx.on(evt => { if (['region', 'world'].includes(evt.type)) hideTip(); });

    // "Key" chip: re-opens the Explanation where it is folded away (phone region view, compact desktop)
    const keyBtn = document.createElement('button');
    keyBtn.type = 'button'; keyBtn.className = 'gz-keybtn'; keyBtn.setAttribute('aria-expanded', 'false');
    keyBtn.innerHTML = '<svg viewBox="0 0 16 12" aria-hidden="true"><rect x=".5" y=".5" width="6" height="4" /><rect x=".5" y="7.5" width="6" height="4" class="is-h"/><path d="M9 2.5h7M9 9.5h7"/></svg><span>Key</span>';
    root.appendChild(keyBtn);
    const setKey = on => { root.classList.toggle('gz-key-open', on); keyBtn.setAttribute('aria-expanded', String(on)); keyBtn.querySelector('span').textContent = on ? 'Hide key' : 'Key'; };
    keyBtn.addEventListener('click', e => { e.stopPropagation(); setKey(!root.classList.contains('gz-key-open')); });
    ctx.on(evt => { if (['region', 'world', 'card-open'].includes(evt.type)) setKey(false); });

    // table of regions (phone world view, where the plate is small)
    root.insertAdjacentHTML('beforeend', `<nav class="gz-table" aria-label="Table of regions"><div class="gz-table-cap">Tap the plate, or choose a region</div><ol>${ctx.regions.map((r, i) => `<li><button type="button" data-region="${r.id}"><span class="gz-tb-no">${['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][i] || i + 1}</span>${ctx.esc(r.name)}</button></li>`).join('')}</ol></nav>`);
    root.querySelector('.gz-table').addEventListener('click', e => { const b = e.target.closest('button[data-region]'); if (b) { e.stopPropagation(); app.flyToRegion(b.dataset.region, null); } });

    // screen-space overlay: sea names, line names, magnifier lens
    const ov = ctx.layers.overlayCustom;
    S.sea = ov.append('g').attr('class', 'gz-sea-labels').selectAll('text')
      .data([...SEA_LABELS.map(d => ({ ...d, kind: 'sea' })), ...LINES.map(d => ({ t: d.t, ll: [d.at, d.lat], kind: 'line' }))])
      .join('text').attr('class', d => `gz-sea gz-sea-${d.kind}`).text(d => d.t);
    const lens = ov.append('g').attr('class', 'gz-lens');
    lens.append('circle').attr('class', 'gz-lens-ticks').attr('pathLength', 360);
    lens.append('circle').attr('class', 'gz-lens-outer');
    lens.append('circle').attr('class', 'gz-lens-inner');
    lens.append('path').attr('class', 'gz-lens-cross');
    S.lensSel = lens;
  },

  decorate(ctx) {
    const { app, path, projection, width: W, height: H, layers } = ctx;
    const narrow = root(ctx).classList.contains('is-narrow');
    const f = frameRect(W, H, narrow), b = bandOf(narrow);
    S.frame = f; S.band = b; S.W = W; S.H = H; S.narrow = narrow;
    ctx.svg.style('clip-path', `inset(${f.y0 + b}px ${W - f.x1 + b}px ${H - f.y1 + b}px ${f.x0 + b}px)`);
    S.neat.attr('viewBox', `0 0 ${W} ${H}`);
    const sphere = path({ type: 'Sphere' });

    // sea wash + waterlining (concentric coast lines, constant screen width)
    const u = layers.under;
    // open sea beyond the plate's printed extent, so the phone frame is sea from top to bottom
    // and the camera reads as one continuous plate when it moves in
    u.append('rect').attr('class', 'gz-sea-wash gz-sea-open').attr('x', -W * 3).attr('y', -H * 3).attr('width', W * 7).attr('height', H * 7);
    u.append('path').attr('class', 'gz-sea-wash').attr('d', sphere);
    const coast = path(app.coast);
    [[17, 15.6], [11, 9.7], [6, 4.8]].forEach(([w, w2], i) => {
      u.append('path').attr('class', `gz-wl gz-wl-ink gz-wl-${i}`).attr('d', coast).style('stroke-width', `${w}px`);
      u.append('path').attr('class', 'gz-wl gz-wl-sea').attr('d', coast).style('stroke-width', `${w2}px`);
    });
    // equator & tropics (straight on Mercator)
    const [x0] = projection([-179.999, 0]), [x1] = projection([179.999, 0]);
    LINES.forEach(l => { const y = projection([0, l.lat])[1]; u.append('path').attr('class', `gz-line ${l.lat === 0 ? 'is-eq' : ''}`).attr('d', `M${x0},${y}H${x1}`); });

    // Act II engraved line-tint, one overlay per band (shown only in Act II)
    let hatch = layers.settler.select('g.gz-hatch');
    if (hatch.empty()) hatch = layers.settler.insert('g', ':first-child').attr('class', 'gz-hatch');
    const rows = ctx.countries.map(c => ({ c, st: statusFor(c, 2) })).filter(r => r.st.kind === 'share' && r.st.value >= HATCH_BANDS[0]);
    hatch.selectAll('path').data(rows, r => r.c.id).join('path')
      .attr('d', r => path(r.c.feature))
      .attr('fill', r => `url(#gz-hatch-${HATCH_BANDS.filter(t => r.st.value >= t).length})`);

    // region halos: a broad wash band along the region boundary (border tinting)
    if (!S.merged) {
      const geoms = ctx.topo.objects.countries.geometries;
      S.merged = new Map(ctx.regions.map(r => { const ids = new Set(r.countries.map(c => c.id)); return [r.id, ctx.topojson.merge(ctx.topo, geoms.filter(g => ids.has(g.properties.id)))]; }));
    }
    ['gz-halo', 'gz-rrule'].forEach(cls => layers.custom.selectAll(`path.${cls}`).data(ctx.regions, r => r.id).join('path')
      .attr('class', cls).attr('data-region', r => r.id)
      .attr('d', r => path(S.merged.get(r.id)))
      .classed('is-active', r => r.id === ctx.state.regionId));

    // nudge a few world-view region names apart (engine places them at one anchor each)
    app.labelSel.filter(d => d.kind === 'region').each(function (d) {
      if (LABEL_AT[d.id]) d.xy = projection(LABEL_AT[d.id]);
      const lines = LABEL_LINES[d.id], tx = d3.select(this).select('text');
      if (lines && !tx.attr('data-split')) {
        tx.attr('data-split', 1).text(null);
        lines.forEach((l, i) => tx.append('tspan').attr('x', 0).attr('dy', i ? '1.15em' : '-0.55em').text(l));
      }
    });

    S.sea.each(d => { d.xy = projection(d.ll); });
    S.patK = 0;
    placeWorldLabels(ctx);
  },

  renderMarker(sel, ctx) {
    // number every event within its region (the numbered key)
    const count = {};
    ctx.events.forEach(e => { count[e.regionId] = (count[e.regionId] || 0) + 1; S.regionNo.set(e.id, count[e.regionId]); });
    sel.append('circle').attr('class', 'marker-hit').attr('r', 22);
    sel.append('circle').attr('class', 'gz-invite').attr('r', 12);
    sel.append('circle').attr('class', 'gz-invite gz-invite-2').attr('r', 12);
    sel.append('circle').attr('class', 'gz-sym-halo').attr('r', 8.5);
    sel.append('g').attr('class', 'gz-sym').attr('data-sym', d => symOf(d.kind)).html(d => symSvg(d.kind));
    const key = sel.append('g').attr('class', 'gz-key');
    key.append('circle').attr('r', 8.5);
    key.append('text').attr('dy', '0.35em').text(d => S.regionNo.get(d.id) || '');
    const lab = sel.append('g').attr('class', 'gz-mlabel');
    lab.append('text').attr('class', 'marker-label gz-mlabel-t').text(d => d.short);
    lab.append('text').attr('class', 'gz-mlabel-d').text(d => d.date);
    sel.each(d => { d.labSide = 'right'; });
    placeMarkerLabels(sel, 'right');
  },

  renderCard(ev, region, ctx) {
    const no = S.regionNo.get(ev.id) || '';
    const esc = ctx.esc;
    return `
      <span class="gz-card-key" aria-hidden="true">${no}</span>
      <button type="button" class="gz-close" data-close aria-label="Close entry"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5L15 15M15 5L5 15"/></svg><span>Close</span></button>
      <div class="gz-scroll">
        <div class="gz-entry-head">
          <span class="gz-no">No. ${no}</span>
          <svg class="gz-card-sym" viewBox="-10 -10 20 20" aria-hidden="true">${symSvg(ev.kind, 7)}</svg>
          <span class="gz-kind">${esc(KIND_NAME(ev.kind))}</span>
        </div>
        <h2 class="gz-title">${esc(ev.title)}</h2>
        <div class="gz-meta"><span class="gz-date">${esc(ev.date)}</span><span class="gz-sep">·</span><span>${esc(ev.place)}</span></div>
        <div class="gz-coords">${dms(ev.lat, 'N', 'S')} &nbsp; ${dms(ev.lon, 'E', 'W')} &nbsp;·&nbsp; ${esc(region.name)}</div>
        <div class="gz-rule" aria-hidden="true"></div>
        <div class="gz-body">${ev.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <div class="gz-foot"><span class="gz-src">${esc(ev.source)}</span><span class="gz-stamp">Demo data</span></div>
      </div>`;
  },

  renderLegend(act, ctx) {
    const P = this.palette;
    const uid = Math.random().toString(36).slice(2, 7);
    const pid = id => `lg${uid}-${id}`;
    const defs = `<svg class="gz-lg-defs" width="0" height="0" aria-hidden="true"><defs>${patternDefs(`lg${uid}-`, false)}</defs></svg>`;
    const sw = (inner, cls = '') => `<span class="lg-swatch gz-sw ${cls}"><svg viewBox="0 0 26 16">${inner}<rect x=".5" y=".5" width="25" height="15" class="gz-sw-rule"/></svg></span>`;
    // swatch base = what settler states actually sit on in this act (paper in I, not-in-scope grey in II)
    const settler = `<li class="lg-row lg-settler">${sw(`<rect width="26" height="16" fill="${act === 1 ? PAPER : P.na}"/><rect width="26" height="16" fill="url(#${pid('pat-settler')})"/>`)}<span>Settler-colonial state</span></li>`;
    if (act === 1) {
      return `
        ${defs}<div class="lg-head"><span class="lg-act">Explanation · Plate I</span><span class="lg-title">Who administers the territory</span></div>
        <ul class="lg-list lg-powers">
          ${ctx.powers.map(p => `<li class="lg-row" data-power="${p.id}">${sw(`<rect width="26" height="16" fill="${WASH[p.id].colony}"/><rect x="2" y="2" width="22" height="12" fill="none" stroke="${WASH[p.id].edge}" stroke-width="3" stroke-opacity=".55"/><rect x="18" y="0" width="8" height="16" fill="${WASH[p.id].home}"/>`)}<span>${p.name}</span></li>`).join('')}
          <li class="lg-row">${sw(`<rect width="26" height="16" fill="${P.other}"/>`)}<span>Other administrator</span></li>
          <li class="lg-row lg-independent">${sw(`<rect width="26" height="16" fill="${PAPER}"/>`)}<span>Independent</span></li>
          ${settler}
        </ul>
        <div class="lg-foot">Deeper tint (right) = home territory · Demo data, invented powers</div>`;
    }
    const W = 200;
    const stops = d3.range(0, 1.0001, 0.1).map(t => `<stop offset="${t}" stop-color="${RAMP(t)}"/>`).join('');
    const bands = HATCH_BANDS.map((t, i) => `<rect x="${t * W}" y="0" width="${((HATCH_BANDS[i + 1] || 1) - t) * W}" height="14" fill="url(#${pid(`gz-hatch-${i + 1}`)})"/>`).join('');
    return `
      ${defs}<div class="lg-head"><span class="lg-act">Explanation · Plate II</span><span class="lg-title">Share of exports going to the former colonial power</span></div>
      <div class="lg-ramp gz-ramp"><svg viewBox="0 0 ${W} 14" preserveAspectRatio="none"><defs><linearGradient id="${pid('ramp')}">${stops}</linearGradient></defs>
        <rect width="${W}" height="14" fill="url(#${pid('ramp')})"/>${bands}<rect x=".5" y=".5" width="${W - 1}" height="13" class="gz-sw-rule"/>
        ${[0.25, 0.5, 0.75].map(t => `<line x1="${t * W}" x2="${t * W}" y1="0" y2="14" class="gz-sw-tick"/>`).join('')}</svg>
        <div class="lg-ramp-ticks"><span>0%</span><span>25</span><span>50</span><span>75</span><span>100%</span></div>
        <div class="gz-ramp-note">one ink, paper → deep sepia; engraved lines from 25 %</div></div>
      <ul class="lg-list">
        <li class="lg-row lg-zero">${sw(`<rect width="26" height="16" fill="${P.zero}"/><rect x="3" y="3" width="20" height="10" fill="none" class="gz-sw-dotted"/>`)}<span>Exactly 0%</span></li>
        <li class="lg-row lg-nodata">${sw(`<rect width="26" height="16" fill="url(#${pid('pat-nodata')})"/>`)}<span>No data</span></li>
        <li class="lg-row">${sw(`<rect width="26" height="16" fill="${P.na}"/>`)}<span>Not in scope</span></li>
        ${settler}
      </ul>
      <div class="lg-foot">Demo data · invented shares</div>`;
  },

  onZoom(t, ctx) {
    const app = ctx.app;
    // keep engraved patterns at constant screen size
    if (Math.abs(t.k - S.patK) > 0.002) {
      S.patK = t.k;
      ctx.defs.selectAll('.gz-zpat').each(function () { this.setAttribute('patternTransform', `scale(${(1 / t.k).toFixed(4)}) ${this.dataset.extra || ''}`); });
    }
    S.sea.attr('transform', d => d.xy ? `translate(${t.applyX(d.xy[0])},${t.applyY(d.xy[1])})` : null);
    drawNeatline(t, ctx);
    if (S.lens) {
      const p = S.lens.p, r = S.lens.R * t.k / S.lens.k;
      S.lensSel.attr('transform', `translate(${t.applyX(p[0])},${t.applyY(p[1])})`);
      S.lensSel.select('.gz-lens-outer').attr('r', r);
      S.lensSel.select('.gz-lens-inner').attr('r', Math.max(2, r - 5));
      S.lensSel.select('.gz-lens-ticks').attr('r', r + 4);
      const c = Math.min(14, r * 0.15);
      S.lensSel.select('.gz-lens-cross').attr('d', `M${-c},0H${c}M0,${-c}V${c}`);
    }
    if (app.state.view === 'region') layoutLabels(ctx, t);
  },

  onFlyStart(info, ctx) {
    const { app } = ctx;
    const ins = app.insets('regionInsets');
    const cx = ins.left + (ctx.width - ins.left - ins.right) / 2, cy = ins.top + (ctx.height - ins.top - ins.bottom) / 2;
    const ref = info.isBack ? info.from : info.to;
    if (ref.k < 1.2) { S.lens = null; return; }
    const p = ref.invert([cx, cy]);
    const R = 0.47 * Math.min(ctx.width - ins.left - ins.right, ctx.height - ins.top - ins.bottom);
    S.lens = { p, R, k: ref.k };
    S.lensSel.classed('is-on', true).classed('is-back', !!info.isBack);
  },

  onFlyEnd(info, ctx) {
    S.lensSel.classed('is-on', false);
    setTimeout(() => { if (!ctx.app.state.flying) S.lens = null; }, 800);
    if (ctx.app.state.view === 'region') layoutLabels(ctx, ctx.app.transform);
  },

  onState(evt, ctx) {
    const { app } = ctx;
    if (['region', 'world'].includes(evt.type)) {
      ctx.layers.custom.selectAll('path.gz-halo, path.gz-rrule').classed('is-active', r => r.id === app.state.regionId);
      const r = app.state.regionId && app.regionById.get(app.state.regionId);
      const evs = r ? app.events.filter(e => e.regionId === r.id) : [];
      S.index.querySelector('.gz-index-region').textContent = r ? r.name : '';
      S.index.querySelector('.gz-index-list').innerHTML = evs.map(e => `
        <li><button type="button" data-id="${e.id}"><span class="gz-ix-no">${S.regionNo.get(e.id)}</span><span class="gz-ix-t">${ctx.esc(e.title)}</span><span class="gz-ix-dots" aria-hidden="true"></span><span class="gz-ix-d">${ctx.esc(e.date)}</span></button></li>`).join('');
      S.index.dataset.count = evs.length;
    }
    // phone: once the sheet is closed, settle the plate back onto the region frame
    if (evt.type === 'card-close' && app.isSheet() && app.state.view === 'region' && !app.state.flying) {
      const T = app.regionTransform(app.state.regionId, app.lastFocus);
      app.stopCamera();
      app.svg.transition('nudge').duration(650).ease(d3.easeSinInOut).call(app.zoom.transform, T);
    }
    if (evt.type === 'card-open' || evt.type === 'card-close' || evt.type === 'region' || evt.type === 'world') {
      S.index.querySelectorAll('button[data-id]').forEach(b => b.classList.toggle('is-on', b.dataset.id === app.state.cardId));
    }
  },
};

function root(ctx) { return ctx.root; }

// World view: nudge region names off the engraved marks, the ocean names and each other.
function placeWorldLabels(ctx) {
  const app = ctx.app;
  if (S.narrow) return;
  const obstacles = [];
  app.markerSel.each(d => { if (d.xy) obstacles.push([d.xy[0] - 13, d.xy[1] - 13, d.xy[0] + 13, d.xy[1] + 13, 3]); });
  S.sea.each(function (d) {
    if (!d.xy) return; const b = this.getBBox();
    if (b.width) obstacles.push([d.xy[0] - b.width / 2, d.xy[1] - b.height / 2 - 4, d.xy[0] + b.width / 2, d.xy[1] + b.height / 2 - 4]);
  });
  const hit = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const offs = [];
  for (const dy of [0, -7, 7, -14, 14, -21, 21, -28, 28]) for (const dx of [0, -18, 18, -36, 36]) offs.push([dx, dy]);
  app.labelSel.filter(d => d.kind === 'region').each(function (d) {
    if (!d.xy) return;
    if (!d.xy0) d.xy0 = d.xy.slice();
    const tb = this.querySelector('text').getBBox(); // local box around the anchor
    if (!tb.width) return;
    let best = null;
    for (const [dx, dy] of offs) {
      const x = d.xy[0] + dx, y = d.xy[1] + dy;
      const box = [x + tb.x - 2, y + tb.y - 1, x + tb.x + tb.width + 2, y + tb.y + tb.height + 1];
      const sc = obstacles.reduce((s, o) => s + hit(box, o) * (o[4] || 1), 0) + Math.hypot(dx, dy) * 0.6;
      if (!best || sc < best.sc) best = { sc, x, y, box };
    }
    d.xy = [best.x, best.y];
    obstacles.push(best.box);
  });
}

// ── Card side scoring (desktop) ──────────────────────────────────────────────
function bestCardSide(app) {
  const id = app.state.cardId; if (!id || !app.cardSize) return null;
  const [mx, my] = app.markerScreen(id);
  const W = app.width, H = app.height, ins = app.insets('cardInsets'), gap = app.cfg.card.gap;
  const [cw, ch] = app.cardSize;
  const sr = app.el.stage.getBoundingClientRect();
  const rectOf = el => { const r = el.getBoundingClientRect(); return [r.left - sr.left, r.top - sr.top, r.right - sr.left, r.bottom - sr.top]; };
  const mapThings = [];   // move with the camera
  app.markerSel.filter('.is-local').each(function (d) {
    if (d.id === id) return;
    const [x, y] = app.markerScreen(d.id);
    mapThings.push({ p: [x - 16, y - 16, x + 16, y + 16], w: 4 });
    const lab = this.querySelector('.gz-mlabel');
    if (lab) mapThings.push({ p: rectOf(lab), w: 1.5 });
  });
  const chrome = [];      // fixed plate furniture
  const vis = el => el && getComputedStyle(el).opacity > 0.05 && getComputedStyle(el).display !== 'none';
  ['.mod-header', '.mod-region-banner', '.mod-back', '.mod-year', '.mod-acts', '.gz-index', '.mod-legend', '.gz-keybtn'].forEach(s => {
    const el = app.root.querySelector(s); if (vis(el)) chrome.push({ p: rectOf(el), w: 1 });
  });
  const inter = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const place = (s, mxx, myy) => {
    let cx, cy;
    if (s === 'right') { cx = mxx + gap; cy = myy - ch * 0.3; }
    if (s === 'left') { cx = mxx - gap - cw; cy = myy - ch * 0.3; }
    if (s === 'bottom') { cx = mxx - cw / 2; cy = myy + gap; }
    if (s === 'top') { cx = mxx - cw / 2; cy = myy - gap - ch; }
    if (s === 'right' || s === 'left') cy = Math.max(ins.top, Math.min(H - ins.bottom - ch, cy));
    else cx = Math.max(ins.left, Math.min(W - ins.right - cw, cx));
    const ok = cx >= ins.left - 0.5 && cx + cw <= W - ins.right + 0.5 && cy >= ins.top - 0.5 && cy + ch <= H - ins.bottom + 0.5;
    return { ok, R: [cx - 8, cy - 8, cx + cw + 8, cy + ch + 8] };
  };
  const score = (s, dx, dy, order) => {
    const { ok, R } = place(s, mx + dx, my + dy);
    if (!ok) return null;
    let sc = order * 0.2 + (dx || dy ? 1 + Math.hypot(dx, dy) / H : 0);
    for (const o of mapThings) {
      const q = [o.p[0] + dx, o.p[1] + dy, o.p[2] + dx, o.p[3] + dy];
      if (inter(R, q)) sc += o.w;
      else if (o.w > 2 && (q[0] < 20 || q[2] > W - 20 || q[1] < 20 || q[3] > H - 90)) sc += 2; // mark pushed off the plate
    }
    for (const o of chrome) { const a = inter(R, o.p); if (a) sc += 3 * a / ((o.p[2] - o.p[0]) * (o.p[3] - o.p[1]) || 1); }
    return sc;
  };
  let best = null;
  const consider = (s, dx, dy, order) => { const sc = score(s, dx, dy, order); if (sc != null && (!best || sc < best.score)) best = { s, dx, dy, score: sc }; };
  app.cfg.card.sides.forEach((s, i) => consider(s, 0, 0, i));
  // Every side hides another mark: slide the plate so the entry can sit in clear space.
  if (!best || best.score >= 3) {
    const lim = (v, m) => Math.abs(v) >= 4 && Math.abs(v) <= m;
    const cand = [
      ['left', Math.max(0, ins.left + cw + gap + 6 - mx), 0],
      ['right', Math.min(0, W - ins.right - cw - gap - 6 - mx), 0],
      ['bottom', 0, H - ins.bottom - ch - gap - my],
      ['top', 0, ins.top + ch + gap - my],
    ];
    cand.forEach(([s, dx, dy], i) => {
      if (!lim(dx || dy, (dx ? W : H) * 0.42)) return;
      const nx = mx + dx, ny = my + dy;
      if (nx < ins.left + 20 || nx > W - ins.right - 20 || ny < ins.top + 20 || ny > H - ins.bottom - 20) return;
      consider(s, Math.round(dx), Math.round(dy), 1 + i * 0.5);
    });
  }
  return best;
}

// ── Neatline: alternating degree bars & graticule numbers on the frame ───────
function drawNeatline(t, ctx) {
  const f = S.frame; if (!f) return;
  const b = S.band, proj = ctx.projection;
  const ix0 = f.x0 + b, iy0 = f.y0 + b, ix1 = f.x1 - b, iy1 = f.y1 - b;
  const sx = lon => t.applyX(proj([lon, 0])[0]);
  const sy = lat => t.applyY(proj([0, lat])[1]);
  const pxDeg = Math.abs(sx(1) - sx(0));
  const steps = [[30, 10], [10, 5], [5, 1], [2, 1], [1, 0.5]];
  const [lab, bar] = steps.find(([l]) => l * pxDeg <= 260 && l * pxDeg >= (S.narrow ? 70 : 90)) || (30 * pxDeg > 260 ? [1, 0.5] : [30, 10]);
  const inv = (x, y) => proj.invert([t.invertX(x), t.invertY(y)]);
  const lonL = Math.max(-180, inv(ix0, iy0)[0]), lonR = Math.min(180, inv(ix1, iy0)[0]);
  const latT = Math.min(CLIP_N, inv(ix0, iy0)[1]), latB = Math.max(CLIP_S, inv(ix0, iy1)[1]);
  let bars = '';
  for (let lon = Math.floor(lonL / bar) * bar; lon < lonR; lon += bar) {
    if (Math.round(lon / bar) % 2 !== 0) continue;
    const a = Math.max(ix0, sx(Math.max(lon, -180))), z = Math.min(ix1, sx(Math.min(lon + bar, 180)));
    if (z - a <= 0.2) continue;
    bars += `M${a},${f.y0}H${z}V${iy0}H${a}ZM${a},${iy1}H${z}V${f.y1}H${a}Z`;
  }
  for (let lat = Math.floor(latB / bar) * bar; lat < latT; lat += bar) {
    if (Math.round(lat / bar) % 2 !== 0) continue;
    const a = Math.min(iy1, sy(Math.max(lat, CLIP_S))), z = Math.max(iy0, sy(Math.min(lat + bar, CLIP_N)));
    if (a - z <= 0.2) continue;
    bars += `M${f.x0},${z}H${ix0}V${a}H${f.x0}ZM${ix1},${z}H${f.x1}V${a}H${ix1}Z`;
  }
  const W = S.W, H = S.H;
  S.neat.select('.gz-neat-paper').attr('d', `M0,0H${W}V${H}H0ZM${ix0},${iy0}V${iy1}H${ix1}V${iy0}Z`);
  S.neat.select('.gz-neat-bars').attr('d', bars);
  S.neat.select('.gz-neat-rules').attr('d', `M${f.x0},${f.y0}H${f.x1}V${f.y1}H${f.x0}ZM${ix0},${iy0}H${ix1}V${iy1}H${ix0}Z M${f.x0 - 4},${f.y0 - 4}H${f.x1 + 4}V${f.y1 + 4}H${f.x0 - 4}Z`);
  const labels = [];
  for (let lon = Math.ceil(lonL / lab) * lab; lon <= lonR; lon += lab) {
    const x = sx(lon); if (x < ix0 + 14 || x > ix1 - 14) continue;
    labels.push({ k: `x${lon}`, t: degLon(lon), x, y: iy0 + 4, a: 'middle', b: 'hanging' });
    if (!S.narrow) labels.push({ k: `xb${lon}`, t: degLon(lon), x, y: iy1 - 4, a: 'middle', b: 'alphabetic' });
  }
  for (let lat = Math.ceil(latB / lab) * lab; lat <= latT; lat += lab) {
    const y = sy(lat); if (y < iy0 + 18 || y > iy1 - 18) continue;
    labels.push({ k: `y${lat}`, t: degLat(lat), x: ix0 + 4, y, a: 'start', b: 'middle' });
    labels.push({ k: `yr${lat}`, t: degLat(lat), x: ix1 - 4, y, a: 'end', b: 'middle' });
  }
  S.neat.select('.gz-neat-labels').selectAll('text').data(labels, d => d.k).join('text')
    .attr('x', d => d.x).attr('y', d => d.y).attr('text-anchor', d => d.a).attr('dominant-baseline', d => d.b).text(d => d.t);
}

// ── Marker label placement: avoid neighbours (few markers, cheap) ────────────
function placeMarkerLabels(sel) {
  sel.each(function (d) {
    const g = d3.select(this).select('.gz-mlabel');
    const side = d.labSide || 'right';
    const L = { right: [24, -2, 'start'], left: [-24, -2, 'end'], below: [0, 26, 'middle'], above: [0, -30, 'middle'] }[side];
    g.attr('transform', `translate(${L[0]},${L[1]})`).attr('data-side', side);
    g.selectAll('text').attr('text-anchor', L[2]);
    g.select('.gz-mlabel-d').attr('y', 13);
    d3.select(this).select('.gz-key').attr('transform', side === 'left' ? 'translate(-11,-12)' : 'translate(11,-12)');
  });
}
function layoutLabels(ctx, t) {
  const app = ctx.app;
  const local = app.markerSel.filter('.is-local');
  const items = [];
  local.each(function (d) {
    const p = d.xy; if (!p) return;
    // measure the printed name once (falls back to an estimate before fonts settle)
    if (!d.labW) {
      const tt = this.querySelector('.gz-mlabel-t'), td = this.querySelector('.gz-mlabel-d');
      const w = Math.max(tt ? tt.getComputedTextLength() : 0, td ? td.getComputedTextLength() : 0);
      if (w > 0) d.labW = w + 6;
    }
    items.push({ d, x: t.applyX(p[0]), y: t.applyY(p[1]), w: d.labW || 8 + d.short.length * 7 });
  });
  items.sort((a, b) => a.x - b.x);
  const boxes = [];
  // label box + where its number disc sits for that side
  const boxFor = (it, side) => side === 'right' ? [it.x + 18, it.y - 16, it.x + 24 + it.w, it.y + 16]
    : side === 'left' ? [it.x - 24 - it.w, it.y - 16, it.x - 18, it.y + 16]
      : side === 'below' ? [it.x - it.w / 2, it.y + 12, it.x + it.w / 2, it.y + 44]
        : [it.x - it.w / 2, it.y - 46, it.x + it.w / 2, it.y - 14];
  const keyFor = (it, side) => { const kx = it.x + (side === 'left' ? -11 : 11), ky = it.y - 12; return [kx - 9, ky - 9, kx + 9, ky + 9]; };
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  items.forEach(it => boxes.push([it.x - 13, it.y - 13, it.x + 13, it.y + 13]));
  const W = ctx.width, H = ctx.height;
  const bounds = S.narrow ? [14, 196, W - 14, H - 70] : [30, 30, W - 296, H - 100];
  const outside = bx => Math.max(0, bounds[0] - bx[0]) + Math.max(0, bx[2] - bounds[2]) + Math.max(0, bounds[1] - bx[1]) + Math.max(0, bx[3] - bounds[3]);
  for (const it of items) {
    let pick = 'right', bestScore = Infinity;
    ['right', 'left', 'below', 'above'].forEach((s, i) => {
      const bx = boxFor(it, s), kb = keyFor(it, s);
      let sc = i * 2 + outside(bx) * 40;
      for (const b of boxes) sc += (over(b, bx) + over(b, kb) * 2) * 0.5;
      if (sc < bestScore) { bestScore = sc; pick = s; }
    });
    boxes.push(boxFor(it, pick), keyFor(it, pick));
    it.d.labSide = pick;
  }
  placeMarkerLabels(local);
  // country names give way to the numbered entries
  app.labelSel.filter('.label-country').each(function (d) {
    let hide = false;
    if (d.region === app.state.regionId && d.xy) {
      const x = t.applyX(d.xy[0]), y = t.applyY(d.xy[1]), w = d.text.length * 3.4;
      const bx = [x - w, y - 8, x + w, y + 8];
      hide = boxes.some(b => hit(b, bx));
    }
    this.classList.toggle('gz-yield', hide);
  });
}
