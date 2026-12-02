// ─────────────────────────────────────────────────────────────────────────────
// Style 6 — "Lantern". A night map where attention is light.
// Dim land on an indigo sea; events glow like lanterns. Flying in, a spotlight
// settles on the region (map-space radial gradient, so it follows the camera for
// free), the region warms up, and the lanterns light one by one after landing.
// The card is a warm-lit caption with a beam of light from its lantern.
// Everything here is original artwork (inline SVG); no external assets.
// ─────────────────────────────────────────────────────────────────────────────
const d3 = window.d3;

// Act II ramp: light intensity = share of exports flowing to the former power.
const RAMP = d3.interpolateRgbBasis(['#8a3a6c', '#b03c4c', '#d8612c', '#f4a443', '#fff1c4']);

// View-size cache for the camera interpolator (k never drops below 1 mid-flight).
let viewMax = 1440;
let litTimer = null;
let patK = 1;

function zoomInterp(a, b) {
  const i = d3.interpolateZoom.rho(1.6)(a, b);
  const f = t => { const v = i(t); if (v[2] > viewMax) v[2] = viewMax; return v; };
  f.duration = i.duration;
  return f;
}

// Original lantern glyph, drawn around (0,0) = the event point.
const LAMP = `
  <circle class="lt-lamp-ring" cx="0" cy="-12.2" r="1.9"></circle>
  <path class="lt-lamp-cap" d="M-4.2,-9.6 L4.2,-9.6 L6.6,-6.4 L-6.6,-6.4 Z"></path>
  <rect class="lt-lamp-body" x="-5.6" y="-6.4" width="11.2" height="11.6" rx="3.6"></rect>
  <path class="lt-lamp-bars" d="M-1.9,-6 V4.8 M1.9,-6 V4.8"></path>
  <ellipse class="lt-lamp-flame" cx="0" cy="0.2" rx="2.1" ry="3.1"></ellipse>
  <rect class="lt-lamp-base" x="-4.4" y="5.2" width="8.8" height="2.4" rx="1.1"></rect>`;

const LAMP_ICON = (cls = '') => `<svg class="lt-ico ${cls}" viewBox="-9 -15 18 24" aria-hidden="true">${LAMP}</svg>`;

const KIND = {
  independence: 'Independence', negotiation: 'Negotiation', protest: 'Protest', conflict: 'Conflict',
  partition: 'Partition', conference: 'Conference', revolution: 'Revolution', debate: 'Debate', vote: 'Vote',
  settler: 'Settler colonialism', resolution: 'Resolution', dissolution: 'Dissolution', council: 'Council',
};

// ── Spotlight geometry ───────────────────────────────────────────────────────
function regionEllipse(app, regionId) {
  const r = app.regionById.get(regionId);
  if (!r) return null;
  const [w, s, e, n] = r.bbox;
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const lon = w + (e - w) * i / 12, lat = s + (n - s) * i / 12;
    pts.push([lon, s], [lon, n], [w, lat], [e, lat]);
  }
  const xy = pts.map(p => app.projection(p)).filter(Boolean);
  const x0 = d3.min(xy, p => p[0]), x1 = d3.max(xy, p => p[0]);
  const y0 = d3.min(xy, p => p[1]), y1 = d3.max(xy, p => p[1]);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2 };
}

function aimLight(app, regionId) {
  const el = regionEllipse(app, regionId);
  if (!el) return;
  const R = Math.max(el.rx, el.ry) * 1.0;
  const sx = (el.rx * 1.0) / R, sy = (el.ry * 1.08) / R;
  const tf = `translate(${el.cx} ${el.cy}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(${-el.cx} ${-el.cy})`;
  ['#lt-spot-grad'].forEach(id => {
    app.defs.select(id).attr('cx', el.cx).attr('cy', el.cy).attr('fx', el.cx).attr('fy', el.cy).attr('r', R).attr('gradientTransform', tf);
  });
}

// ── Lantern labels: greedy placement so tags never sit on another lantern ─────
function layoutTags(app, T) {
  const rid = app.state.regionId;
  if (!rid) return;
  const t = T || app.transform || d3.zoomIdentity;
  const W = app.width, H = app.height;
  const local = [];
  app.markerSel.each(function (d) { if (d.regionId === rid && d.xy) local.push({ d, node: this, x: t.applyX(d.xy[0]), y: t.applyY(d.xy[1]) }); });
  const boxes = [];
  // the banner and the Back button are obstacles too (their boxes are never drawn over)
  const st = app.el.stage.getBoundingClientRect();
  [app.el.banner, app.el.back].forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width) boxes.push({ x: r.left - st.left, y: r.top - st.top, w: r.width, h: r.height });
  });
  const inside = b => b.x > 8 && b.y > 8 && b.x + b.w < W - 8 && b.y + b.h < H - 8;
  local.forEach(p => {
    const tag = d3.select(p.node).select('.lt-tag');
    const w = p.d.__tagW || tagWidth(p.node);
    const h = 38;
    const c = [
      { dx: 17, dy: -h / 2 }, { dx: -17 - w, dy: -h / 2 },
      { dx: -w / 2, dy: 14 }, { dx: -w / 2, dy: -20 - h },
      { dx: 17, dy: 6 }, { dx: 17, dy: -h - 6 }, { dx: -17 - w, dy: 6 }, { dx: -17 - w, dy: -h - 6 },
    ];
    // score every candidate: overlap with placed tags, other lanterns, and the screen edge
    const self = local.indexOf(p);
    const others = local.filter((_, i) => i !== self);
    const ov = (a, o) => Math.max(0, Math.min(a.x + a.w, o.x + o.w) - Math.max(a.x, o.x)) * Math.max(0, Math.min(a.y + a.h, o.y + o.h) - Math.max(a.y, o.y));
    let pick = null, best = Infinity;
    c.forEach((o, n) => {
      const b = { x: p.x + o.dx, y: p.y + o.dy, w, h };
      let cost = n * 0.5;
      others.forEach(q => { cost += ov({ x: b.x - 16, y: b.y - 18, w: b.w + 32, h: b.h + 32 }, { x: q.x, y: q.y, w: 1, h: 1 }) ? 4000 : 0; });
      boxes.forEach(o2 => { cost += ov({ x: b.x - 6, y: b.y - 4, w: b.w + 12, h: b.h + 8 }, o2) * 3; });
      if (!inside(b)) cost += 2500 + (Math.max(0, 8 - b.x) + Math.max(0, b.x + b.w - W + 8) + Math.max(0, 8 - b.y) + Math.max(0, b.y + b.h - H + 8)) * 40;
      if (cost < best) { best = cost; pick = { ...o, b }; }
    });
    boxes.push(pick.b);
    tag.attr('transform', `translate(${pick.dx.toFixed(1)},${pick.dy.toFixed(1)})`);
    tag.select('.lt-tag-bg').attr('width', w).attr('height', h);
    tag.select('.lt-tag-edge').attr('height', h - 12);
    // leader: from the lantern's rim to the nearest point of its tag
    const bx = Math.max(pick.dx, Math.min(pick.dx + w, 0)), by = Math.max(pick.dy, Math.min(pick.dy + h, 0));
    const len = Math.hypot(bx, by) || 1, r0 = 10;
    d3.select(p.node).select('.lt-leader').attr('x1', (bx / len * r0).toFixed(1)).attr('y1', (by / len * r0).toFixed(1)).attr('x2', bx.toFixed(1)).attr('y2', by.toFixed(1));
  });
}

function tagWidth(node) {
  const g = d3.select(node);
  let w = 120;
  try {
    w = Math.ceil(Math.max(...['.lt-tag-title', '.lt-tag-sub', '.lt-tag-fly'].map(c => g.select(c).node().getComputedTextLength()))) + 26;
  } catch (_) { /* not rendered */ }
  return w;
}
function sizeTags(app) {
  app.markerSel.each(function (d) {
    d.__tagW = tagWidth(this);
    const tag = d3.select(this).select('.lt-tag');
    tag.select('.lt-tag-bg').attr('width', d.__tagW);
  });
}

// ── Region outlines (merged, so only the outer edge glows) ──────────────────
function regionShapes(app) {
  if (app.__ltShapes) return app.__ltShapes;
  const geoms = app.topo.objects.countries.geometries;
  const out = new Map();
  app.regions.forEach(r => {
    const ids = new Set(r.countries.map(c => c.id));
    const gs = geoms.filter(g => ids.has(g.properties && g.properties.id));
    if (gs.length) out.set(r.id, window.topojson.merge(app.topo, gs));
  });
  return (app.__ltShapes = out);
}

// ── Framing: keep every local lantern inside a safe rectangle (clear of banner,
//    Back button and legend); on phones, tighten onto the lanterns themselves.
function safeRect(app) {
  const W = app.width, H = app.height, narrow = app.isSheet();
  const st = app.el.stage.getBoundingClientRect();
  const rel = el => { const r = el.getBoundingClientRect(); return { x0: r.left - st.left, y0: r.top - st.top, x1: r.right - st.left, y1: r.bottom - st.top }; };
  const banner = rel(app.el.banner), back = rel(app.el.back), legend = rel(app.el.legend);
  const bannerBottom = Math.max(banner.y1, narrow ? 200 : 110);
  const top = bannerBottom + (narrow ? 40 : 46);
  const bottom = (narrow ? back.y0 : Math.min(back.y0, app.el.timeline.getBoundingClientRect().top - st.top)) - (narrow ? 26 : 30);
  return { x0: narrow ? 34 : 80, x1: W - (narrow ? 34 : 80), y0: top, y1: bottom, legend: narrow ? null : legend };
}

function adjustFrame(app, regionId, T) {
  const pts = app.events.filter(e => e.regionId === regionId).map(e => app.projection([e.lon, e.lat])).filter(Boolean);
  if (!pts.length) return T;
  const S = safeRect(app);
  const sw = S.x1 - S.x0, sh = S.y1 - S.y0;
  const mx0 = d3.min(pts, p => p[0]), mx1 = d3.max(pts, p => p[0]);
  const my0 = d3.min(pts, p => p[1]), my1 = d3.max(pts, p => p[1]);
  const spanX = Math.max(1e-6, mx1 - mx0), spanY = Math.max(1e-6, my1 - my0);
  let k = T.k;
  const kFit = Math.min(sw / spanX, sh / spanY);
  if (k > kFit) k = Math.max(1, kFit);
  if (app.isSheet() && pts.length > 1) {
    const kTight = Math.min(app.cfg.camera.maxScale * 1.25, sw * 0.6 / spanX, sh * 0.6 / spanY, T.k * 3.4);
    if (kTight > k) k = kTight;
  }
  // keep the map point at the centre of the safe area fixed while rescaling
  const cxs = (S.x0 + S.x1) / 2, cys = (S.y0 + S.y1) / 2;
  const mcx = (cxs - T.x) / T.k, mcy = (cys - T.y) / T.k;
  let tx = cxs - k * mcx, ty = cys - k * mcy;
  if (k !== T.k && app.isSheet()) { // on phones centre the lanterns themselves
    tx = cxs - k * (mx0 + mx1) / 2; ty = cys - k * (my0 + my1) / 2;
  }
  const fit = (a0, a1, lo, hi) => {
    if (a1 - a0 > hi - lo) return (lo + hi) / 2 - (a0 + a1) / 2;
    if (a0 < lo) return lo - a0;
    if (a1 > hi) return hi - a1;
    return 0;
  };
  tx += fit(k * mx0 + tx, k * mx1 + tx, S.x0, S.x1);
  ty += fit(k * my0 + ty, k * my1 + ty, S.y0, S.y1);
  // desktop: slide off the legend panel if a lantern would sit under it
  if (S.legend) {
    const L = S.legend;
    const under = pts.filter(p => { const x = k * p[0] + tx, y = k * p[1] + ty; return x < L.x1 + 26 && y > L.y0 - 30; });
    if (under.length) {
      const need = d3.max(under, p => L.x1 + 26 - (k * p[0] + tx));
      if (k * mx1 + tx + need <= S.x1) tx += need;
      else { const up = d3.max(under, p => (k * p[1] + ty) - (L.y0 - 30)); if (k * my0 + ty - up >= S.y0) ty -= up; }
    }
  }
  return d3.zoomIdentity.translate(tx, ty).scale(k);
}

// ── World labels: keep region labels clear of each other, of the lanterns and of the
//    screen edge — nudge up/down first, drop the label only if nothing fits.
function cullLabels(app) {
  const t = app.transform || d3.zoomIdentity;
  const W = app.width, narrow = app.isSheet();
  const pts = [];
  app.markerSel.each(d => { if (d.xy) pts.push([t.applyX(d.xy[0]), t.applyY(d.xy[1]) - 3]); });
  const rx = narrow ? 6 : 9, ry = narrow ? 7 : 10;
  const boxes = [];
  app.labelSel.filter(d => d.kind === 'region').each(function (d) {
    if (!d.xy) return;
    const text = this.querySelector('text');
    let bb;
    try { text.setAttribute('dy', 0); bb = text.getBBox(); } catch (_) { return; }
    const x = t.applyX(d.xy[0]), y = t.applyY(d.xy[1]);
    let keep = null, fallback = null;
    for (const dy of [0, 12, -12, 22, -22, 32, -32]) {
      const b = { x0: x + bb.x - 3, x1: x + bb.x + bb.width + 3, y0: y + dy + bb.y - 1, y1: y + dy + bb.y + bb.height + 1 };
      if (b.x0 < 4 || b.x1 > W - 4) break;
      const onLamp = pts.some(p => p[0] > b.x0 - rx && p[0] < b.x1 + rx && p[1] > b.y0 - ry && p[1] < b.y1 + ry);
      const onLabel = boxes.some(o => !(b.x1 < o.x0 || o.x1 < b.x0 || b.y1 < o.y0 || o.y1 < b.y0));
      if (!onLabel && !fallback) fallback = { dy, b };
      if (!onLamp && !onLabel) { keep = { dy, b }; break; }
    }
    keep = keep || fallback;
    this.classList.toggle('lt-cull', !keep);
    if (keep) { text.setAttribute('dy', keep.dy); boxes.push(keep.b); }
  });
}

function swatch(fill, extra = '') {
  return `<span class="lg-swatch"><svg viewBox="0 0 22 14">${extra}<rect width="22" height="14" rx="2" style="fill:${fill}"/></svg></span>`;
}
let legendSeq = 0;
function settlerSwatch(base) {
  const id = `lt-lg-set-${++legendSeq}`;
  return `<span class="lg-swatch"><svg viewBox="0 0 22 14"><defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="4.5" height="4.5" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4.5" class="pat-settler-line"/></pattern></defs>
    <rect width="22" height="14" rx="2" style="fill:${base}"/><rect width="22" height="14" rx="2" fill="url(#${id})"/></svg></span>`;
}
function nodataSwatch() {
  const id = `lt-lg-nd-${++legendSeq}`;
  return `<span class="lg-swatch"><svg viewBox="0 0 22 14"><defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="5" height="5">
    <rect width="5" height="5" class="pat-nodata-bg"/><circle cx="1.5" cy="1.5" r=".75" class="pat-nodata-dot"/><circle cx="4" cy="4" r=".5" class="pat-nodata-dot"/></pattern></defs>
    <rect width="22" height="14" rx="2" fill="url(#${id})"/></svg></span>`;
}

const theme = {
  id: 'lantern',
  name: 'Lantern',
  tagline: 'Night map: the region is lit by a spotlight, events glow like lanterns.',
  projection: () => d3.geoEqualEarth(),

  palette: {
    admin: { A: '#e0584c', B: '#4b8fe6', C: '#2db58d', D: '#ab7be8', E: '#eba23a' },
    home: { A: '#a93f39', B: '#356bb5', C: '#1f8768', D: '#7d58b0', E: '#b47c2c' },
    other: '#8a8299',
    independent: '#4c537a',
    trade: t => RAMP(Math.max(0, Math.min(1, t))),
    zero: '#3f86a3',
    nodata: 'url(#pat-nodata)',
    na: '#1f2340',
  },

  // phones: the world is drawn wider than the screen (Alaska / far Pacific crop) so Africa–Asia fill it
  worldInsets: (w, h, narrow) => narrow ? { top: 140, right: -40, bottom: 250, left: -80 } : { top: 96, right: 30, bottom: 130, left: 30 },
  regionInsets: (w, h, narrow) => narrow ? { top: 228, right: 22, bottom: 140, left: 22 } : { top: 128, right: 60, bottom: 150, left: 60 },
  cardInsets: (w, h, narrow) => narrow ? { top: 60, right: 0, bottom: 0, left: 0 } : { top: 84, right: 20, bottom: 150, left: 20 },

  camera: {
    duration: 1650,
    backDuration: 1400,
    ease: d3.easeSinInOut,
    rho: 1.6,
    interpolate: zoomInterp,
    maxScale: 8,
    clickBias: 0.4,
    cardPanDuration: 650,
  },
  card: { connector: 'line', gap: 52, sides: ['right', 'left', 'bottom', 'top'], sheetMaxRatio: 0.5 },
  labels: { countries: true, regions: true, minArea: 7 },
  timing: { playStep: 1100, finaleHold: 3400, rewind: 1500 },
  text: {
    title: 'Map of Decolonization',
    worldHint: 'Click a region or a glowing point to fly in.',
    regionHint: 'Click a glowing lantern to read its event.',
    emptyRegionHint: 'No lanterns lit in this region (demo).',
    back: 'Back to world',
    sceneNote: 'Demo data · every year shows the same 1960 demo layer',
    finale: 'Is it over?',
  },

  defs(defs) {
    defs.select('#pat-settler').remove();
    defs.select('#pat-nodata').remove();
    defs.append('pattern').attr('id', 'pat-settler').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 4.5).attr('height', 4.5).attr('patternTransform', 'rotate(45)')
      .html('<line x1="0" y1="0" x2="0" y2="4.5" class="pat-settler-line"></line>');
    defs.append('pattern').attr('id', 'pat-nodata').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 5).attr('height', 5)
      .html('<rect width="5" height="5" class="pat-nodata-bg"></rect><circle cx="1.5" cy="1.5" r=".75" class="pat-nodata-dot"></circle><circle cx="4" cy="4" r=".5" class="pat-nodata-dot"></circle>');
    defs.append('radialGradient').attr('id', 'lt-sea-grad').attr('cx', '50%').attr('cy', '45%').attr('r', '62%')
      .html('<stop offset="0" stop-color="#1b2363"/><stop offset=".6" stop-color="#121848"/><stop offset="1" stop-color="#090c2a"/>');
    defs.append('radialGradient').attr('id', 'lt-spot-grad').attr('gradientUnits', 'userSpaceOnUse')
      .html('<stop offset="0" stop-color="#03040e" stop-opacity="0"/><stop offset=".55" stop-color="#03040e" stop-opacity="0"/><stop offset=".88" stop-color="#03040e" stop-opacity=".6"/><stop offset="1" stop-color="#03040e" stop-opacity=".74"/>');
    defs.append('radialGradient').attr('id', 'lt-halo-grad')
      .html('<stop offset="0" stop-color="#fff1c6" stop-opacity=".95"/><stop offset=".22" stop-color="#ffc964" stop-opacity=".6"/><stop offset=".55" stop-color="#ff9b3d" stop-opacity=".18"/><stop offset="1" stop-color="#ff8a30" stop-opacity="0"/>');
    defs.append('radialGradient').attr('id', 'lt-flame-grad').attr('cy', '60%')
      .html('<stop offset="0" stop-color="#fffbe8"/><stop offset=".45" stop-color="#ffd477"/><stop offset="1" stop-color="#f08a2a"/>');
  },

  decorate(ctx) {
    const { app, layers, path, width, height } = ctx;
    viewMax = Math.max(width, height);
    // sphere rim glow (under the land)
    [[16, '.035'], [8, '.06'], [3, '.12']].forEach(([w, o]) => {
      layers.under.append('path').attr('class', 'lt-rim').attr('d', path({ type: 'Sphere' }))
        .style('stroke-width', w).style('stroke-opacity', o);
    });
    const g = app.svg.select('.lt-light');
    g.selectAll('rect').attr('x', -width * 4).attr('y', -height * 4).attr('width', width * 9).attr('height', height * 9);
    // region-shaped light: a veil with a region-shaped hole, a soft edge, a warm wash and a merged rim
    const shapes = regionShapes(app);
    const big = `M${-width * 4},${-height * 4}h${width * 9}v${height * 9}h${-width * 9}Z`;
    const rg = g.select('.lt-regions').html('');
    const rim = app.layers.custom.append('g').attr('class', 'lt-rims');
    shapes.forEach((geo, id) => {
      const d = path(geo);
      const one = rg.append('g').attr('class', 'lt-reg').attr('data-region', id);
      one.append('path').attr('class', 'lt-hole').attr('fill-rule', 'evenodd').attr('d', big + d);
      [18, 9, 4].forEach(w => one.append('path').attr('class', 'lt-soft').attr('d', d).style('stroke-width', w));
      one.append('path').attr('class', 'lt-wash').attr('d', d);
      rim.append('path').attr('class', 'lt-rim-path').attr('data-region', id).attr('d', d);
    });
    if (app.state.regionId) aimLight(app, app.state.regionId);
    setTimeout(() => { sizeTags(app); layoutTags(app); if (app.state.view === 'world') cullLabels(app); }, 0);
  },

  mount(ctx) {
    const { app, root } = ctx;
    // light layer between land and the region outline
    const g = app.viewport.insert('g', '.layer-region').attr('class', 'lt-light');
    g.append('rect').attr('class', 'lt-veil');
    g.append('rect').attr('class', 'lt-spot').attr('fill', 'url(#lt-spot-grad)');
    g.append('g').attr('class', 'lt-regions');
    g.append('rect').attr('class', 'lt-dim');
    // only the active (or hovered) region's light is shown
    const rules = app.regions.map(r => `[data-theme="lantern"][data-region="${r.id}"] .lt-reg[data-region="${r.id}"]{display:inline}`
      + `[data-theme="lantern"][data-region="${r.id}"] .lt-rim-path[data-region="${r.id}"]{display:inline}`
      + `[data-theme="lantern"][data-view="world"][data-hover="${r.id}"] .lt-rim-path[data-region="${r.id}"]{display:inline;stroke:rgba(255,226,170,.8)}`).join('\n');
    document.head.insertAdjacentHTML('beforeend', `<style id="lt-region-rules">${rules}</style>`);
    // camera: keep lanterns clear of the banner / back button / legend; phones frame the lanterns
    const baseFrame = app.regionTransform.bind(app);
    app.regionTransform = (rid, focus) => adjustFrame(app, rid, baseFrame(rid, focus));
    // phone sheet: park the lantern in the band between the header and the sheet
    const baseRoom = app.ensureCardRoom.bind(app);
    app.ensureCardRoom = () => {
      if (!app.isSheet() || !app.cardEl) return baseRoom();
      const [mx, my] = app.markerScreen(app.state.cardId);
      const free = app.height - app.cardSize[1];
      const band0 = 150, ty = band0 + Math.max(0, free - band0) * 0.5;
      const tx = Math.max(60, Math.min(app.width - 60, mx));
      if (Math.abs(my - ty) < 30 && tx === mx) return;
      const t = app.transform;
      app.stopCamera();
      app.svg.transition('nudge').duration(app.cfg.camera.cardPanDuration).ease(d3.easeCubicOut)
        .call(app.zoom.transform, d3.zoomIdentity.translate(t.x + (tx - mx), t.y + (ty - my)).scale(t.k));
    };
    root.querySelector('.mod-stage').insertAdjacentHTML('afterend', '<div class="lt-scrim" aria-hidden="true"></div>');
    // beam of light from lantern to card
    const conn = d3.select(root.querySelector('.mod-connector'));
    conn.insert('defs', ':first-child').html(`
      <linearGradient id="lt-beam-grad" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb04a" stop-opacity=".07"/></linearGradient>`);
    conn.insert('path', '.mod-connector-path').attr('class', 'lt-beam').attr('fill', 'url(#lt-beam-grad)');
    // banner: lantern count + icon
    const banner = root.querySelector('.mod-region-banner');
    const count = document.createElement('div');
    count.className = 'lt-count';
    banner.insertBefore(count, banner.querySelector('.mod-region-hint'));
    // world hint icon
    root.querySelector('.mod-world-hint').insertAdjacentHTML('afterbegin', '<span class="lt-dot-ico" aria-hidden="true"></span>');
    // finale: one lantern above the question
    root.querySelector('.mod-finale').insertAdjacentHTML('afterbegin', `<div class="lt-finale-glow"></div>`);
    const ft = root.querySelector('.mod-finale-text');
    ft.innerHTML = `<span class="lt-finale-lamp">${LAMP_ICON()}</span><span class="lt-finale-q">${ctx.esc(app.cfg.text.finale)}</span><span class="lt-finale-sub">The flags changed. Did the flows of trade?</span>`;
    // back icon
    root.querySelector('.mod-back-icon').innerHTML = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.2"/><path d="M1.8,8 H14.2 M8,1.8 C5,4.5 5,11.5 8,14.2 M8,1.8 C11,4.5 11,11.5 8,14.2"/></svg>';
  },

  renderMarker(sel, ctx) {
    const counters = {};
    sel.each(function (d) {
      counters[d.regionId] = (counters[d.regionId] || 0) + 1;
      d.__ltIndex = counters[d.regionId];
      this.style.setProperty('--i', counters[d.regionId] - 1);
    });
    sel.append('circle').attr('class', 'marker-hit').attr('r', 22);
    sel.append('circle').attr('class', 'lt-halo').attr('r', 26).attr('fill', 'url(#lt-halo-grad)');
    sel.append('circle').attr('class', 'marker-pulse').attr('r', 12);
    sel.append('circle').attr('class', 'marker-dot').attr('r', 2.6);
    sel.append('g').attr('class', 'lt-lamp').html(LAMP);
    sel.append('line').attr('class', 'lt-leader');
    const tag = sel.append('g').attr('class', 'lt-tag').attr('transform', 'translate(17,-19)');
    tag.append('rect').attr('class', 'lt-tag-bg').attr('rx', 6).attr('width', 130).attr('height', 38);
    tag.append('rect').attr('class', 'lt-tag-edge').attr('x', 0).attr('y', 6).attr('width', 2).attr('height', 26).attr('rx', 1);
    tag.append('text').attr('class', 'lt-tag-title').attr('x', 12).attr('y', 16).text(d => d.short);
    tag.append('text').attr('class', 'lt-tag-sub').attr('x', 12).attr('y', 30)
      .html(d => `${ctx.esc(d.date)} <tspan class="lt-tag-open" dx="3">· Open ›</tspan>`);
    tag.append('text').attr('class', 'lt-tag-fly').attr('x', 12).attr('y', 30)
      .html(d => `${ctx.esc(d.date)} <tspan class="lt-tag-open" dx="3">· Click to fly in ›</tspan>`);
    // world hover: bring the hovered lantern (and its preview tag) to the front
    sel.on('pointerenter.lt', function () { if (ctx.app.state.view === 'world') d3.select(this).raise(); });
  },

  renderCard(ev, region, ctx) {
    const e = ctx.esc;
    return `
      <button type="button" class="lt-close" data-close aria-label="Close card"><svg viewBox="0 0 16 16"><path d="M3.5,3.5 L12.5,12.5 M12.5,3.5 L3.5,12.5"/></svg></button>
      <div class="lt-card-light" aria-hidden="true"></div>
      <div class="lt-card-kicker">${LAMP_ICON('lt-kicker-ico')}<span>${e(ev.date)}</span><span class="lt-sep">·</span><span>${e(ev.place)}</span></div>
      <h2 class="lt-card-title">${e(ev.title)}</h2>
      <div class="lt-card-meta"><span>${e(region.name)}</span><span class="lt-chip">${e(KIND[ev.kind] || ev.kind)}</span></div>
      <div class="lt-card-body">${ev.body.map(p => `<p>${e(p)}</p>`).join('')}</div>
      <div class="lt-card-foot"><span>${e(ev.source)}</span><span class="lt-demo">Demo data</span></div>`;
  },

  renderLegend(act, ctx) {
    const P = theme.palette;
    if (act === 1) {
      return `
        <div class="lg-head"><span class="lg-act">Act I · Formal Independence</span><span class="lg-title">Who administers the territory</span></div>
        <ul class="lg-list lg-powers">
          ${ctx.powers.map(p => `<li class="lg-row" data-power="${p.id}">${swatch(P.admin[p.id])}<span>${p.name}</span></li>`).join('')}
          <li class="lg-row">${swatch(P.other)}<span>Other administrator</span></li>
          <li class="lg-row lg-independent">${swatch(P.independent)}<span>Independent</span></li>
          <li class="lg-row lg-settler">${settlerSwatch(P.independent)}<span>Settler-colonial state</span></li>
        </ul>
        <div class="lg-foot">Demo data · invented powers</div>`;
    }
    const stops = d3.range(0, 1.0001, 0.1).map(t => `${P.trade(t)} ${Math.round(t * 100)}%`).join(',');
    return `
      <div class="lg-head"><span class="lg-act">Act II · Trade Dependence</span><span class="lg-title">Share of exports going to the former colonial power</span></div>
      <div class="lg-ramp"><div class="lg-ramp-bar" style="background:linear-gradient(90deg,${stops})"></div>
        <div class="lg-ramp-ticks"><span>0%</span><span>dimmer · brighter</span><span>100%</span></div></div>
      <ul class="lg-list">
        <li class="lg-row lg-zero">${swatch(P.zero)}<span>Exactly 0%</span></li>
        <li class="lg-row lg-nodata">${nodataSwatch()}<span>No data</span></li>
        <li class="lg-row">${swatch(P.na)}<span>Not in scope</span></li>
        <li class="lg-row lg-settler">${settlerSwatch(P.na)}<span>Settler-colonial state</span></li>
      </ul>
      <div class="lg-foot">Demo data · invented shares</div>`;
  },

  onState(evt, ctx) {
    const { app, root } = ctx;
    if (evt.type === 'region' && evt.regionId) {
      aimLight(app, evt.regionId);
      setTimeout(() => { if (!app.state.flying && app.state.view === 'region') { layoutTags(app); root.classList.add('lt-lit'); } }, 40);
    }
    if (evt.type === 'world') { clearTimeout(litTimer); root.classList.remove('lt-lit'); }
    // phone: after the sheet closes, glide back to the region frame (the sheet had pushed the map up)
    if (evt.type === 'card-close' && root.classList.contains('is-narrow') && app.state.view === 'region' && !app.state.flying) {
      app.stopCamera();
      app.svg.transition('nudge').duration(650).ease(d3.easeCubicInOut)
        .call(app.zoom.transform, app.regionTransform(app.state.regionId, app.lastFocus))
        .on('end', () => layoutTags(app));
    }
    const r = app.state.regionId && app.regionById.get(app.state.regionId);
    const n = r ? app.events.filter(e => e.regionId === r.id).length : 0;
    const cnt = root.querySelector('.lt-count');
    if (cnt) cnt.innerHTML = r && n ? `${LAMP_ICON()}<span>${n} lantern${n > 1 ? 's' : ''} lit</span>` : '';
    const hint = root.querySelector('.mod-region-hint');
    if (hint && root.classList.contains('is-narrow')) hint.textContent = hint.textContent.replace(/^Click/, 'Tap');
  },

  // keep the settler hatching and no-data stars fine-grained when zoomed (stepped, so it stays cheap)
  onZoom(t, ctx) {
    const k = t.k;
    if (Math.abs(Math.log(k / patK)) < 0.14 && !(k === 1 && patK !== 1)) return;
    patK = k;
    const f = Math.pow(k, -0.8).toFixed(4);
    ctx.defs.select('#pat-settler').attr('patternTransform', `scale(${f}) rotate(45)`);
    ctx.defs.select('#pat-nodata').attr('patternTransform', `scale(${f})`);
  },

  onFlyStart(info, ctx) {
    const { app, root } = ctx;
    clearTimeout(litTimer);
    root.classList.remove('lt-lit');
    if (info.isBack) return;
    // the light arrives as the camera settles: lanterns start lighting in the last fifth of the flight
    litTimer = setTimeout(() => { layoutTags(app, info.to); root.classList.add('lt-lit'); }, info.duration * 0.8);
  },

  onFlyEnd(info, ctx) {
    if (info.isBack) { cullLabels(ctx.app); return; }
    layoutTags(ctx.app);
    ctx.root.classList.add('lt-lit');
  },

  onCardPosition({ marker, anchor, side, rect }, ctx) {
    const beam = ctx.root.querySelector('.lt-beam');
    const grad = ctx.root.querySelector('#lt-beam-grad');
    if (!beam) return;
    const [mx, my] = marker, [ax, ay] = anchor, [x, y, w, h] = rect;
    let a, b;
    if (side === 'right' || side === 'left') {
      const ex = side === 'right' ? x : x + w;
      const half = Math.min(70, h / 2 - 6);
      const c = Math.max(y + half + 4, Math.min(y + h - half - 4, ay));
      a = [ex, c - half]; b = [ex, c + half];
    } else {
      const ey = side === 'bottom' || side === 'sheet' ? y : y + h;
      const half = Math.min(side === 'sheet' ? 56 : 80, w / 2 - 6);
      const c = Math.max(x + half + 4, Math.min(x + w - half - 4, ax));
      a = [c - half, ey]; b = [c + half, ey];
    }
    beam.setAttribute('d', `M${mx},${my} L${a[0]},${a[1]} L${b[0]},${b[1]} Z`);
    if (grad) { grad.setAttribute('x1', mx); grad.setAttribute('y1', my); grad.setAttribute('x2', (a[0] + b[0]) / 2); grad.setAttribute('y2', (a[1] + b[1]) / 2); }
  },
};

export default theme;
