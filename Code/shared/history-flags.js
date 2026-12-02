// Flag watermarks for the core powers' homelands in Act I (AI-assisted; every entry is review: true).
// FLAGS[powerId] = [{ from?, to?, review: true, at?, blend?, opacity?, note?, shapes: [...] }], drawn in a
// 60 x 40 box. at = [lon, lat] puts the flag's centre there (else the middle of the largest homeland
// polygon); blend defaults to multiply, opacity to .3.
// Every flag is the one in use on the frame's date (2026-12-02, author: "all flags must be of their
// time"), simplified to bands, crosses, stars and a few plain shields. A power with no flag for a date
// gets none: Japan before 1870 (Tokugawa, no national flag), Russia 1917-11 to 1923-11, Germany
// 1933-1949, Spain's arms-only Franco variant is shown as the plain rojigualda.
// Shapes: rect { x, y, w, h, f, rot? } (rot in degrees about the centre), circle { x, y, r, f },
// poly { pts, f }, path { d, f }.
const W = 60, H = 40;
const r = (x, y, w, h, f, rot) => ({ t: 'rect', x, y, w, h, f, rot });
const c = (x, y, rad, f) => ({ t: 'circle', x, y, r: rad, f });
const pth = (d, f) => ({ t: 'path', d, f });
const star = (cx, cy, R, f) => ({ t: 'poly', f, pts: Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? R * .4 : R; return `${(cx + k * Math.cos(a)).toFixed(2)},${(cy + k * Math.sin(a)).toFixed(2)}`; }).join(' ') });
const hs = (...cols) => cols.map((f, i) => r(0, i * H / cols.length, W, H / cols.length + .3, f));
const vs = (...cols) => cols.map((f, i) => r(i * W / cols.length, 0, W / cols.length + .3, H, f));
const cross = (t, f) => [r(0, 20 - t / 2, W, t, f), r(30 - t / 2, 0, t, H, f)];
const diag = (t, f) => [r(-8, 20 - t / 2, 76, t, f, 33.7), r(-8, 20 - t / 2, 76, t, f, -33.7)];
const field = f => r(0, 0, W, H, f);
// Plain shields (no heraldic detail): Savoy (red, white cross, blue border) and Portugal (white
// escutcheon with five blue quinas on a red border).
const savoy = (x, y, s) => [r(x - s * .6, y - s * .7, s * 1.2, s * 1.4, '#1f3a8a'), r(x - s * .5, y - s * .6, s, s * 1.2, '#c8102e'),
  r(x - s * .5, y - s * .12, s, s * .24, '#fff'), r(x - s * .12, y - s * .6, s * .24, s * 1.2, '#fff')];
const quinas = (x, y, s) => [r(x - s * .6, y - s * .7, s * 1.2, s * 1.4, '#c8102e'), r(x - s * .45, y - s * .55, s * .9, s * 1.1, '#fff'),
  ...[[0, -.3], [-.25, 0], [0, 0], [.25, 0], [0, .3]].map(([dx, dy]) => r(x + dx * s - s * .09, y + dy * s - s * .11, s * .18, s * .22, '#1f3a8a'))];
// US stars: rows x cols in the canton (24 in 1826, 48 from 1912, 50 from 1960).
const usFlag = rows => [
  ...Array.from({ length: 13 }, (_, i) => r(0, i * H / 13, W, H / 13 + .3, i % 2 ? '#fff' : '#b22234')),
  r(0, 0, 24, 21.5, '#3c3b6e'),
  ...rows.flatMap((n, j) => Array.from({ length: n }, (_, i) => star((i + .5) * 24 / n, (j + .5) * 21.5 / rows.length, 1.1, '#fff'))),
];
// Soviet hammer, sickle and star in the canton (gold on red).
const sovietEmblem = [
  star(11, 5.5, 2.4, '#f2c230'),
  pth('M6.5 16.5 A6 6 0 1 0 15.5 11 L14.2 12 A4.4 4.4 0 1 1 7.6 15.6 Z', '#f2c230'),
  r(8, 13.2, 9, 1.4, '#f2c230', -45), r(12.6, 8.6, 3.2, 2.2, '#f2c230', -45),
];

export const FLAGS = {
  'gw-200': [
    { to: '1800-12-31', review: true, note: 'Union Flag of Great Britain (1606/1707-1800)', shapes: [field('#1f3a7a'), ...diag(9, '#fff'), ...cross(13, '#fff'), ...cross(7, '#c8102e')] },
    { from: '1801-01-01', review: true, note: 'Union Flag with the saltire of St Patrick (1801-)', shapes: [field('#1f3a7a'), ...diag(9, '#fff'), ...diag(4, '#c8102e'), ...cross(13, '#fff'), ...cross(7, '#c8102e')] },
  ],
  'gw-220': [
    { to: '1830-07-28', review: true, note: 'Bourbon white flag (fleurs-de-lis omitted)', shapes: [field('#f6f3ea')] },
    { from: '1830-07-29', review: true, note: 'Tricolour (1830-)', shapes: vs('#0055a4', '#f6f3ea', '#ef4135') },
  ],
  'gw-230': [
    { to: '1785-05-27', review: true, note: 'Cross of Burgundy (Habsburg/Bourbon Spain to 1785)', shapes: [field('#f6f3ea'), ...diag(4, '#b3122e')] },
    { from: '1785-05-28', to: '1931-04-13', review: true, note: 'Rojigualda (1785-1931; arms omitted)', shapes: [field('#aa151b'), r(0, 10, W, 20, '#f1bf00')] },
    { from: '1931-04-14', to: '1939-03-31', review: true, note: 'Second Republic red-yellow-purple', shapes: hs('#aa151b', '#f1bf00', '#6c2c7e') },
    { from: '1939-04-01', review: true, note: 'Rojigualda (Franco-era and 1981 arms omitted)', shapes: [field('#aa151b'), r(0, 10, W, 20, '#f1bf00')] },
  ],
  'gw-235': [
    { to: '1830-08-17', review: true, note: 'Kingdom: white field with the royal arms (simplified shield)', shapes: [field('#f6f3ea'), ...quinas(30, 20, 11)] },
    { from: '1830-08-18', to: '1910-10-04', review: true, note: 'Constitutional monarchy: blue-white with arms (simplified)', shapes: [r(0, 0, 30, H, '#1f3a7a'), r(30, 0, 30, H, '#fff'), ...quinas(30, 20, 11)] },
    { from: '1910-10-05', review: true, note: 'Republic: green-red with armillary sphere and shield (simplified)', shapes: [r(0, 0, 24, H, '#046a38'), r(24, 0, 36, H, '#da291c'), c(24, 20, 8, '#f6c400'), ...quinas(24, 20, 7)] },
  ],
  'gw-210': [{ review: true, note: 'Red-white-blue (Dutch Republic statenvlag onward)', shapes: hs('#ae1c28', '#f6f3ea', '#21468b') }],
  'gw-211': [{ from: '1831-01-23', review: true, note: 'Black-yellow-red (1831-)', shapes: vs('#111', '#fdda24', '#ef3340') }],
  'gw-255': [
    { to: '1870-12-31', review: true, note: 'Prussia black-white', shapes: hs('#111', '#f6f3ea') },
    { from: '1871-01-01', to: '1918-11-09', review: true, note: 'German Empire black-white-red', shapes: hs('#111', '#f6f3ea', '#c8102e') },
    { from: '1919-08-11', to: '1933-03-12', review: true, note: 'Weimar Republic national flag: black-red-gold (Weimar constitution art. 3; the merchant flag was black-white-red with a black-red-gold canton)', shapes: hs('#111', '#dd0000', '#ffce00') },
    { from: '1990-10-03', review: true, note: 'Federal Republic black-red-gold', shapes: hs('#111', '#dd0000', '#ffce00') },
  ],
  'gw-325': [
    { to: '1848-03-22', review: true, note: 'Savoy / Kingdom of Sardinia: red with white cross', shapes: [field('#c8102e'), ...cross(7, '#f6f3ea')] },
    { from: '1848-03-23', to: '1946-06-18', review: true, note: 'Kingdom of Sardinia, then of Italy: tricolour with the Savoy shield', shapes: [...vs('#009246', '#f6f3ea', '#ce2b37'), ...savoy(30, 20, 9)] },
    { from: '1946-06-19', review: true, note: 'Republic: plain tricolour', shapes: vs('#009246', '#f6f3ea', '#ce2b37') },
  ],
  'gw-390': [{ review: true, note: 'Dannebrog', shapes: [field('#c8102e'), r(16, 0, 7, H, '#fff'), r(0, 16.5, W, 7, '#fff')] }],
  'gw-2': [
    { from: '1822-07-04', to: '1836-07-03', review: true, note: '24 stars (1822-1836)', shapes: usFlag([6, 6, 6, 6]) },
    { from: '1912-07-04', to: '1959-07-03', review: true, note: '48 stars (1912-1959)', shapes: usFlag([8, 8, 8, 8, 8, 8]) },
    { from: '1960-07-04', review: true, note: '50 stars (1960-)', shapes: usFlag([6, 5, 6, 5, 6, 5, 6, 5, 6]) },
  ],
  'gw-740': [{ from: '1870-02-27', review: true, note: 'Hinomaru (merchant flag 1870, national flag in use thereafter)', shapes: [field('#f6f3ea'), c(30, 20, 12, '#bc002d')] }],
  'gw-365': [
    { to: '1917-11-06', review: true, note: 'Russian white-blue-red (civil flag; imperial black-yellow-white 1858-1883 not on any frame)', shapes: hs('#f6f3ea', '#0039a6', '#d52b1e') },
    // Soviet flag (1923-11-12 onward; 1922-12-30 kept so the 1923 frame shows it): a full red flag
    // with the gold emblem in the canton, set to one side (European Russia) like the US flag, so the
    // centred name stays clear. Normal blend: multiply cannot lighten a red ground.
    { from: '1922-12-30', to: '1991-12-26', review: true, at: [52, 57], blend: 'normal', opacity: .5, note: 'USSR red flag with hammer, sickle and star', shapes: [field('#d3261c'), ...sovietEmblem] },
    { from: '1991-12-27', review: true, note: 'Russian Federation white-blue-red', shapes: hs('#f6f3ea', '#0039a6', '#d52b1e') },
  ],
};

export const FLAG_BOX = { w: W, h: H };

// The flag of a power on an ISO date (YYYY-MM-DD), or null when there is none for that date.
export function flagFor(powerId, date) {
  return (FLAGS[powerId] || []).find(e => (!e.from || date >= e.from) && (!e.to || date <= e.to)) || null;
}

// Layer: drawFlagLayer(map, group, features) appends g.history-flags to a frame group (above washes and
// overlays, below labels and marks) and returns its d3 selection. Per core power with a coloured
// homeland: a blurred glow in the homeland colour, then the flag, clipped to the union of its homeland
// units, centred in the largest polygon of its largest unit, 90% of that unit's smaller bounds side wide,
// opacity .3, multiply, edges feathered by a radial-gradient mask.
let serial = 0;
const put = (p, s) => {
  if (s.t === 'rect') { const n = p.append('rect').attr('x', s.x).attr('y', s.y).attr('width', s.w).attr('height', s.h).attr('fill', s.f); if (s.rot) n.attr('transform', `rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})`); }
  else if (s.t === 'circle') p.append('circle').attr('cx', s.x).attr('cy', s.y).attr('r', s.r).attr('fill', s.f);
  else if (s.t === 'path') p.append('path').attr('d', s.d).attr('fill', s.f);
  else p.append('polygon').attr('points', s.pts).attr('fill', s.f);
};
export function drawFlagLayer(map, group, features) {
  const date = map.frameDate(), uid = `hf${++serial}`, { path, projection } = map.app;
  const layer = group.append('g').attr('class', 'history-flags').attr('aria-hidden', 'true').style('pointer-events', 'none');
  const defs = layer.append('defs');
  defs.append('filter').attr('id', `${uid}-blur`).attr('x', '-30%').attr('y', '-30%').attr('width', '160%').attr('height', '160%')
    .append('feGaussianBlur').attr('stdDeviation', 3);
  const fade = defs.append('radialGradient').attr('id', `${uid}-fade`);
  for (const [o, c] of [[0, '#fff'], [.55, '#fff'], [1, '#000']]) fade.append('stop').attr('offset', o).attr('stop-color', c);
  const ok = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
  for (const reg of map.registry.values()) {
    const entry = reg.core && flagFor(reg.id, date);
    const homes = entry ? map.homeFeatures(reg.id).filter(f => map.isColouredHome(f.properties)) : [];
    if (!homes.length) continue;
    const big = homes.reduce((a, f) => (map.pathFor(f).area > map.pathFor(a).area ? f : a), homes[0]);
    // Centre: the middle of the largest polygon (a label point can sit near an edge, e.g. Moscow
    // for Russia), else the label point, else the centroid.
    const [[x0, y0], [x1, y1]] = path.bounds(big), anchor = map.labelAt(big);
    const mid = map.altLabelPoints(big)[0], at = ok(entry.at) ? projection(entry.at) : null;
    const c = ok(at) ? at : ok(mid) ? mid : ok(anchor) ? projection(anchor) : path.centroid(big);
    const w = .9 * Math.min(x1 - x0, y1 - y0);
    if (!(w > 0) || !ok(c)) continue;
    const h = w * FLAG_BOX.h / FLAG_BOX.w, id = `${uid}-${reg.id}`, d = f => map.pathFor(f).d;
    defs.append('clipPath').attr('id', `${id}-c`).selectAll('path').data(homes).join('path').attr('class', 'history-flag-clip').attr('d', d);
    defs.append('clipPath').attr('id', `${id}-b`).append('rect').attr('width', FLAG_BOX.w).attr('height', FLAG_BOX.h);
    defs.append('mask').attr('id', `${id}-m`).attr('maskUnits', 'userSpaceOnUse').append('rect')
      .attr('x', c[0] - w / 2).attr('y', c[1] - h / 2).attr('width', w).attr('height', h).attr('fill', `url(#${uid}-fade)`);
    layer.append('g').attr('class', 'history-flag-glow').attr('filter', `url(#${uid}-blur)`).style('opacity', .3)
      .selectAll('path').data(homes).join('path').attr('d', d).attr('fill', map.display(reg.id).home);
    const flag = layer.append('g').attr('class', 'history-flag').attr('data-power', reg.id).attr('clip-path', `url(#${id}-c)`)
      .style('opacity', entry.opacity ?? .3).style('mix-blend-mode', entry.blend || 'multiply');
    const art = flag.append('g').attr('mask', `url(#${id}-m)`).append('g')
      .attr('transform', `translate(${c[0] - w / 2} ${c[1] - h / 2}) scale(${w / FLAG_BOX.w})`).append('g').attr('clip-path', `url(#${id}-b)`);
    for (const s of entry.shapes) put(art, s);
  }
  return layer;
}
