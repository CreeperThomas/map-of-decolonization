// Atlas of Realms — procedural textures, generated once in the browser.
// Everything here is original: seeded value noise turned into a painted relief
// tile and an aged-paper tile. No external images.

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Periodic value noise: lattice of `period` cells that wraps around the tile.
function makeLattice(period, rand) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return g;
}
const fade = t => t * t * (3 - 2 * t);

function heightField(N, seed, octaves) {
  const rand = rng(seed);
  const h = new Float32Array(N * N);
  for (const { period, amp, ridged } of octaves) {
    const g = makeLattice(period, rand);
    const cell = N / period;
    for (let y = 0; y < N; y++) {
      const fy = y / cell, iy = Math.floor(fy), ty = fade(fy - iy);
      const y0 = (iy % period) * period, y1 = ((iy + 1) % period) * period;
      for (let x = 0; x < N; x++) {
        const fx = x / cell, ix = Math.floor(fx), tx = fade(fx - ix);
        const x0 = ix % period, x1 = (ix + 1) % period;
        const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
        let v = (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
        if (ridged) v = 1 - Math.abs(2 * v - 1), v = v * v;
        h[y * N + x] += v * amp;
      }
    }
  }
  return h;
}

// Painted relief: hill-shaded ridged noise, encoded as transparent dark/light ink
// so it can sit on top of any political or trade colour without a blend mode.
export function reliefTile(N = 640) {
  const h = heightField(N, 1763, [
    { period: 5, amp: 1.0 }, { period: 10, amp: 0.7, ridged: true }, { period: 20, amp: 0.45, ridged: true },
    { period: 40, amp: 0.25, ridged: true }, { period: 80, amp: 0.12 }, { period: 160, amp: 0.06 },
  ]);
  const mott = heightField(N, 1960, [{ period: 4, amp: 1 }, { period: 16, amp: 0.4 }, { period: 64, amp: 0.15 }]);
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(N, N);
  const L = [-0.62, -0.62, 0.48]; // light from the north-west
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = (h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N]) * 7;
      const dy = (h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x]) * 7;
      const len = Math.hypot(dx, dy, 1);
      const shade = (-dx * L[0] - dy * L[1] + L[2]) / len - L[2]; // 0 on flat ground
      const m = (mott[i] - 0.78) * 0.5;
      const v = shade * 0.9 - m * 0.6;
      const o = i * 4;
      if (v < 0) { img.data[o] = 52; img.data[o + 1] = 34; img.data[o + 2] = 18; img.data[o + 3] = Math.min(150, -v * 330); }
      else { img.data[o] = 255; img.data[o + 1] = 246; img.data[o + 2] = 222; img.data[o + 3] = Math.min(110, v * 260); }
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}

// Aged paper for UI panels: soft mottling plus fibre speckle.
export function paperTile(N = 256) {
  const h = heightField(N, 1826, [{ period: 4, amp: 1 }, { period: 16, amp: 0.5 }, { period: 64, amp: 0.3 }, { period: 128, amp: 0.2 }]);
  const rand = rng(1914);
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = (h[i] - 1.0) * 0.5 + (rand() - 0.5) * 0.18;
    const o = i * 4;
    img.data[o] = 96; img.data[o + 1] = 66; img.data[o + 2] = 30;
    img.data[o + 3] = Math.max(0, Math.min(60, 18 + v * 70));
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}

// Non-repeating painted relief for the whole map, in the frame of a reference
// projection. Mountains are raised along hand-placed belts (`ranges`, lon/lat
// polylines); elsewhere a low, worn texture keeps the parchment from looking flat.
// Returns { url, bounds } where bounds are the reference projection's sphere bounds.
export function reliefWorld(projection, ranges, land, W = 2000) {
  const d3 = window.d3;
  const path = d3.geoPath(projection);
  const [[x0, y0], [x1, y1]] = path.bounds({ type: 'Sphere' });
  const s = W / (x1 - x0);
  const H = Math.round((y1 - y0) * s);
  const degPx = projection.scale() * Math.PI / 180 * s; // ≈ pixels per degree at the equator

  // 1. mountain mask: thick blurred strokes along the belts
  const mc = document.createElement('canvas'); mc.width = W; mc.height = H;
  const m = mc.getContext('2d');
  m.filter = `blur(${Math.round(degPx * 0.8)}px)`;
  m.strokeStyle = '#fff'; m.lineCap = 'round'; m.lineJoin = 'round';
  for (const line of ranges) {
    m.lineWidth = degPx * 2.0;
    m.beginPath();
    line.forEach((ll, i) => { const p = projection(ll); if (!p) return; const X = (p[0] - x0) * s, Y = (p[1] - y0) * s; i ? m.lineTo(X, Y) : m.moveTo(X, Y); });
    m.stroke();
  }
  const mask = m.getImageData(0, 0, W, H).data;

  // land mask (slightly eroded) so the image needs no clip-path at runtime
  const lc = document.createElement('canvas'); lc.width = W; lc.height = H;
  const l = lc.getContext('2d');
  const tp = d3.geoTransform({ point(x, y) { const p = projection([x, y]); if (p) this.stream.point((p[0] - x0) * s, (p[1] - y0) * s); } });
  const lp = d3.geoPath(tp, l);
  l.fillStyle = '#fff'; l.beginPath(); lp(land); l.fill();
  l.globalCompositeOperation = 'destination-out'; l.lineWidth = 1.6; l.strokeStyle = '#000'; l.beginPath(); lp(land); l.stroke();
  const lm = l.getImageData(0, 0, W, H).data;

  // 2. height: low worn texture + ridged noise where the mask is strong
  const rand = rng(1945);
  const octave = (cell, ridged) => {
    const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2;
    const g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = rand();
    return { cell, ridged, g, gw };
  };
  const base = [octave(260, false), octave(110, false), octave(44, false), octave(18, false)];
  const ridge = [octave(48, true), octave(22, true), octave(11, true), octave(6, true)];
  const sample = (o, x, y) => {
    const fx = x / o.cell, fy = y / o.cell, ix = fx | 0, iy = fy | 0, tx = fade(fx - ix), ty = fade(fy - iy);
    const g = o.g, w = o.gw, a = g[iy * w + ix], b = g[iy * w + ix + 1], c = g[(iy + 1) * w + ix], d = g[(iy + 1) * w + ix + 1];
    let v = a + (b - a) * tx + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
    if (o.ridged) { v = 1 - Math.abs(2 * v - 1); v *= v; }
    return v;
  };
  const h = new Float32Array(W * H);
  const BA = [0.6, 0.4, 0.26, 0.14], RA = [0.9, 0.5, 0.26, 0.12];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const mk = mask[i * 4] / 255;
      let v = 0;
      for (let k = 0; k < 4; k++) v += sample(base[k], x, y) * BA[k];
      v *= 0.55;
      if (mk > 0.02) { let r = 0; for (let k = 0; k < 4; k++) r += sample(ridge[k], x, y) * RA[k]; v += r * mk * 1.9; }
      h[i] = v;
    }
  }
  // 3. hill-shade to transparent ink / light
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const L = [-0.6, -0.65, 0.46];
  const Z = 9;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const dx = (h[i + 1] - h[i - 1]) * Z, dy = (h[i + W] - h[i - W]) * Z;
      const len = Math.hypot(dx, dy, 1);
      const shade = (-dx * L[0] - dy * L[1] + L[2]) / len - L[2];
      const mk = mask[i * 4] / 255;
      const v = shade * (0.55 + mk * 0.6);
      const o = i * 4;
      const a = lm[o + 3] / 255;
      if (!a) continue;
      if (v < 0) { img.data[o] = 58; img.data[o + 1] = 38; img.data[o + 2] = 20; img.data[o + 3] = a * Math.min(120, -v * 240 + mk * 10); }
      else { img.data[o] = 255; img.data[o + 1] = 247; img.data[o + 2] = 226; img.data[o + 3] = a * Math.min(100, v * 200); }
    }
  }
  ctx.putImageData(img, 0, 0);
  return { url: cv.toDataURL('image/png'), bounds: [[x0, y0], [x1, y1]] };
}
