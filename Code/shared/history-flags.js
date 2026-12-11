// Flag watermarks for the core powers' homelands in Act I (AI-assisted; every entry is review: true).
// Artwork sources are indexed in Code/data/flags/README.md.
// The remaining 60 × 40 drawings are schematics for author review.
const W = 60, H = 40;
const r = (x, y, w, h, f, rot) => ({ t: 'rect', x, y, w, h, f, rot });
const hs = (...cols) => cols.map((f, i) => r(0, i * H / cols.length, W, H / cols.length + .3, f));
const cross = (t, f) => [r(0, 20 - t / 2, W, t, f), r(30 - t / 2, 0, t, H, f)];
const diag = (t, f) => [r(-8, 20 - t / 2, 76, t, f, 33.7), r(-8, 20 - t / 2, 76, t, f, -33.7)];
const field = f => r(0, 0, W, H, f);
// Simplified shield of Portugal (white escutcheon with five blue quinas).
const quinas = (x, y, s) => [r(x - s * .6, y - s * .7, s * 1.2, s * 1.4, '#c8102e'), r(x - s * .45, y - s * .55, s * .9, s * 1.1, '#fff'),
  ...[[0, -.3], [-.25, 0], [0, 0], [.25, 0], [0, .3]].map(([dx, dy]) => r(x + dx * s - s * .09, y + dy * s - s * .11, s * .18, s * .22, '#1f3a8a'))];
export const FLAGS = {
  'gw-200': [
    { to: '1800-12-31', review: true, note: 'Union Flag of Great Britain (1707–1800)', file: 'great-britain-union-1707.svg' },
    { from: '1801-01-01', review: true, note: 'Union Flag with the saltire of St Patrick (1801–)', file: 'uk-1801.svg' },
  ],
  'gw-220': [
    { to: '1792-09-21', review: true, note: 'Bourbon royal ensign, schematic from the 1762 flag plate', file: 'fr-bourbon-1763.svg' },
    { from: '1815-07-07', to: '1830-07-31', review: true, note: 'Bourbon Restoration white flag', file: 'fr-white.svg' },
    { from: '1830-08-01', review: true, note: 'Tricolour (1830–)', file: 'fr-tri.svg' },
  ],
  'gw-230': [
    { to: '1785-05-27', review: true, note: 'Cross of Burgundy (Habsburg/Bourbon Spain to 1785)', shapes: [field('#f6f3ea'), ...diag(4, '#b3122e')] },
    { from: '1785-05-28', to: '1931-04-13', review: true, note: 'Rojigualda (1785-1931; arms omitted)', shapes: [field('#aa151b'), r(0, 10, W, 20, '#f1bf00')] },
    { from: '1931-04-14', to: '1939-03-31', review: true, note: 'Second Republic red-yellow-purple', shapes: hs('#aa151b', '#f1bf00', '#6c2c7e') },
    { from: '1939-04-01', to: '1945-10-11', review: true, note: 'Rojigualda (arms omitted)', shapes: [field('#aa151b'), r(0, 10, W, 20, '#f1bf00')] },
    { from: '1945-10-12', to: '1977-07-20', review: true, note: 'Spanish state flag under the 1945 regulation', file: 'spain-state-1945.svg' },
    { from: '1977-07-21', to: '1981-12-18', review: true, note: 'Rojigualda (arms omitted)', shapes: [field('#aa151b'), r(0, 10, W, 20, '#f1bf00')] },
    { from: '1981-12-19', review: true, note: 'Spanish national flag with the current coat of arms', file: 'spain-royal-1981.svg' },
  ],
  'gw-235': [
    { to: '1830-08-17', review: true, note: 'Kingdom: white field with the royal arms (simplified shield)', shapes: [field('#f6f3ea'), ...quinas(30, 20, 11)] },
    { from: '1830-08-18', to: '1910-10-04', review: true, note: 'Constitutional monarchy: blue-white with arms (simplified)', shapes: [r(0, 0, 30, H, '#1f3a7a'), r(30, 0, 30, H, '#fff'), ...quinas(30, 20, 11)] },
    { from: '1911-06-19', review: true, note: 'Republic: green-red with armillary sphere and shield', file: 'portugal-republic-1911.svg' },
  ],
  'gw-210': [{ review: true, note: 'Red-white-blue (Dutch Republic statenvlag onward)', file: 'nl-staten.svg' }],
  'gw-211': [{ from: '1831-01-23', review: true, note: 'Black-yellow-red (1831–)', file: 'be.svg' }],
  'gw-255': [
    { to: '1870-12-31', review: true, note: 'Prussia black-white', shapes: hs('#111', '#f6f3ea') },
    { from: '1871-01-01', to: '1918-11-09', review: true, note: 'German Empire black-white-red', file: 'de-emp.svg' },
    { from: '1919-08-11', to: '1933-03-12', review: true, note: 'Weimar Republic national flag: black-red-gold (Weimar constitution art. 3; the merchant flag was black-white-red with a black-red-gold canton)', shapes: hs('#111', '#dd0000', '#ffce00') },
    { from: '1990-10-03', review: true, note: 'Federal Republic black-red-gold', shapes: hs('#111', '#dd0000', '#ffce00') },
  ],
  'gw-325': [
    { to: '1848-03-22', review: true, note: 'Savoy / Kingdom of Sardinia: red with white cross', shapes: [field('#c8102e'), ...cross(7, '#f6f3ea')] },
    { from: '1848-03-23', to: '1946-06-18', review: true, note: 'Kingdom of Sardinia, then of Italy: tricolour with the Savoy shield', file: 'italy-kingdom-savoy-shield.svg' },
    { from: '1946-06-19', review: true, note: 'Republic: plain tricolour', file: 'it-rep.svg' },
  ],
  'gw-390': [
    { to: '1854-07-06', review: true, note: 'Dannebrog (rectangular merchant form, shown schematically)', shapes: [field('#c8102e'), r(16, 0, 7, H, '#fff'), r(0, 16.5, W, 7, '#fff')] },
    { from: '1854-07-07', review: true, note: 'Dannebrog, rectangular civil flag', file: 'dk-civil.svg' },
  ],
  'gw-2': [
    { from: '1822-07-04', to: '1836-07-03', review: true, note: '24 stars (1822–1836)', file: 'us-24.svg' },
    { from: '1912-07-04', to: '1959-07-03', review: true, note: '48 stars (1912–1959)', file: 'us-48.svg' },
    { from: '1960-07-04', review: true, note: '50 stars (1960–)', file: 'us-50.svg' },
  ],
  'gw-740': [
    { from: '1870-02-27', to: '1999-08-12', review: true, note: 'Hinomaru, 1870 design', file: 'jp-1870.svg' },
    { from: '1999-08-13', review: true, note: 'Hinomaru under the 1999 national flag law', file: 'jp-1999.svg' },
  ],
  'gw-698': [{ from: '1820-01-01', to: '1969-12-31', review: true, note: 'Muscat and Oman plain red ensign', shapes: [field('#c01b2a')] }],
  'gw-900': [{ from: '1908-12-08', review: true, note: 'Australian Commonwealth Blue Ensign (seven-point Commonwealth Star)', file: 'australia-1908.svg' }],
  'gw-560': [
    { from: '1910-05-31', to: '1928-05-30', review: true, note: 'Union Jack in official use before adoption of the Union of South Africa flag', file: 'uk-1801.svg' },
    { from: '1928-05-31', to: '1994-04-26', review: true, note: 'Historic South African national flag adopted in 1928', file: 'south-africa-1928.svg' },
  ],
  'gw-920': [{ from: '1902-06-12', review: true, note: 'New Zealand Blue Ensign', file: 'new-zealand-1902.svg' }],
  'gw-300': [
    { from: '1914-12-31', to: '1914-12-31', review: true, note: 'Austro-Hungarian civil ensign (1869–1918)', file: 'austria-hungary-civil-1869.svg', excludeOutline: 'habsburg-bosnia-1914' },
  ],
  'gw-640': [
    { from: '1914-12-31', to: '1914-12-31', review: true, note: 'Late Ottoman flag with a five-pointed star', file: 'ottoman-late-five-point.svg' },
  ],
  'gw-365': [
    { to: '1917-11-06', review: true, note: 'Russian white-blue-red: merchant flag in 1763 and 1826; national flag in 1914', file: 'ru-merchant.svg' },
    { from: '1923-12-31', to: '1923-12-31', review: true, note: 'Schematic based on the 12 November 1923 decree', file: 'ussr-1923-november-decree-schematic.svg' },
    { from: '1936-12-05', to: '1955-08-18', review: true, note: 'Soviet Union, 1936–1955 design', file: 'ussr-1936.svg' },
    { from: '1955-08-19', to: '1980-08-14', review: true, note: 'Soviet Union, 1955–1980 design', file: 'ussr-1955.svg' },
    { from: '1991-12-27', review: true, note: 'Russian Federation white-blue-red', shapes: hs('#f6f3ea', '#0039a6', '#d52b1e') },
  ],
};

// Suppress artwork for reviewed frames with no qualifying colonial administration.
// Use the snapshot year (Present uses Natural Earth's 2022 release). See the Act I territory audit.
const FLAG_HIDDEN_YEARS = {
  'gw-255': ['1763', '1826', '1923', '1945', '1950', '1960', '1975', '1991', '2022'],
  'gw-325': ['1763', '1826', '1945', '1960', '1975', '1991', '2022'],
  'gw-365': ['1991', '2022'],
};

// The displayed flag of a power on an ISO date (YYYY-MM-DD), if any.
export function flagFor(powerId, date) {
  if (FLAG_HIDDEN_YEARS[powerId]?.includes(date.slice(0, 4))) return null;
  return (FLAGS[powerId] || []).find(e => (!e.from || date >= e.from) && (!e.to || date <= e.to)) || null;
}

// Scale one flag across each landmass and use its silhouette as the edge of the paint.
let serial = 0;
const put = (p, s) => {
  if (s.t === 'rect') { const n = p.append('rect').attr('x', s.x).attr('y', s.y).attr('width', s.w).attr('height', s.h).attr('fill', s.f); if (s.rot) n.attr('transform', `rotate(${s.rot} ${s.x + s.w / 2} ${s.y + s.h / 2})`); }
};
export function drawFlagLayer(map, group) {
  const date = map.frameDate(), uid = `hf${++serial}`, { path } = map.app;
  const layer = group.append('g').attr('class', 'history-flags').attr('aria-hidden', 'true').style('pointer-events', 'none');
  const defs = layer.append('defs');
  const fade = defs.append('radialGradient').attr('id', `${uid}-fade`).attr('r', '73%');
  fade.append('stop').attr('offset', '55%').attr('stop-color', '#fff');
  fade.append('stop').attr('offset', '100%').attr('stop-color', '#999');
  const maskId = `${uid}-tone`;
  defs.append('mask').attr('id', maskId).attr('maskUnits', 'userSpaceOnUse')
    .attr('x', 0).attr('y', 0).attr('width', W).attr('height', H)
    .append('rect').attr('width', W).attr('height', H).attr('fill', `url(#${uid}-fade)`);
  for (const reg of map.registry.values()) {
    const entry = reg.core && flagFor(reg.id, date);
    const homes = entry ? map.homeFeatures(reg.id).filter(f => map.isColouredHome(f.properties)) : [];
    if (!homes.length) continue;
    const outline = entry.excludeOutline && map.ottoman.habsburgOutline(entry.excludeOutline);
    if (entry.excludeOutline && !outline) continue;
    const id = `${uid}-${reg.id}`;
    const pattern = defs.append('pattern').attr('id', id).attr('data-power', reg.id)
      .attr('patternUnits', 'objectBoundingBox').attr('width', 1).attr('height', 1)
      .attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'none');
    const art = pattern.append('g').attr('mask', `url(#${maskId})`);
    if (entry.file) {
      art.append('image').attr('href', new URL(`../data/flags/${entry.file}`, import.meta.url).href)
        .attr('width', W).attr('height', H).attr('preserveAspectRatio', 'none');
    } else {
      for (const shape of entry.shapes) put(art, shape);
    }
    // One silhouette per landmass (each gets the whole flag), cached with the unit's path.
    const silhouettes = homes.flatMap(home => map.homeParts(home));
    const flag = layer.append('g').attr('class', 'history-flag').attr('data-power', reg.id)
      .attr('fill', `url(#${id})`).style('opacity', .33);
    flag.selectAll('path').data(silhouettes).join('path').attr('d', d => d);
    if (outline) {
      const [[x0, y0], [x1, y1]] = path.bounds({ type: 'FeatureCollection', features: homes });
      const exclusion = flag.append('mask').attr('id', `${id}-homeland`).attr('maskUnits', 'userSpaceOnUse')
        .attr('x', x0).attr('y', y0).attr('width', x1 - x0).attr('height', y1 - y0);
      exclusion.append('rect').attr('x', x0).attr('y', y0).attr('width', x1 - x0).attr('height', y1 - y0).attr('fill', '#fff');
      exclusion.append('path').attr('d', outline).attr('fill', '#000');
      flag.attr('mask', `url(#${id}-homeland)`);
      // The joint territory stands on its own (author, 2026-12-10): Bosnia-Herzegovina in the
      // power's pale territory colour with its own ink border, apart from the dark homeland.
      layer.append('path').attr('class', 'history-joint-unit').attr('data-power', reg.id)
        .attr('d', outline).attr('fill', map.display(reg.id).color);
    }
    // Same art on the same outline: a switch keeps this flag steady instead of fading it.
    flag.node().__flagSig = `${entry.file || JSON.stringify(entry.shapes)}|${homes.map(h => h.sig).join('|')}${outline ? `|${outline}` : ''}`;
  }
  return layer;
}
