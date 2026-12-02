// Atlas Plate — procedural paper grain, generated once in the browser.
// Original: seeded value noise turned into a soft aged-paper tile (transparent
// brown mottling + fibre speckle) that sits over any paper colour.
// (The baked hill-shade relief of style 1 has been removed.)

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
  for (const { period, amp } of octaves) {
    const g = makeLattice(period, rand);
    const cell = N / period;
    for (let y = 0; y < N; y++) {
      const fy = y / cell, iy = Math.floor(fy), ty = fade(fy - iy);
      const y0 = (iy % period) * period, y1 = ((iy + 1) % period) * period;
      for (let x = 0; x < N; x++) {
        const fx = x / cell, ix = Math.floor(fx), tx = fade(fx - ix);
        const x0 = ix % period, x1 = (ix + 1) % period;
        const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
        h[y * N + x] += ((a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty) * amp;
      }
    }
  }
  return h;
}

// Aged paper for the plate and its panels: soft mottling plus fibre speckle.
// `strength` scales the ink alpha (1 = panels, lower = a quieter background).
export function paperTile(N = 256, strength = 1) {
  const h = heightField(N, 1826, [{ period: 4, amp: 1 }, { period: 16, amp: 0.5 }, { period: 64, amp: 0.3 }, { period: 128, amp: 0.2 }]);
  const rand = rng(1914);
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = (h[i] - 1.0) * 0.5 + (rand() - 0.5) * 0.18;
    const o = i * 4;
    img.data[o] = 96; img.data[o + 1] = 66; img.data[o + 2] = 30;
    img.data[o + 3] = Math.max(0, Math.min(60, (18 + v * 70) * strength));
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}
