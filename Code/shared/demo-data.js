// ─────────────────────────────────────────────────────────────────────────────
// DEMO DATA — every value in this file is a placeholder for design comparison.
// Political assignments, power names, trade shares and events are invented.
// The author will replace them with researched maps, event texts and CEPII values.
// Geometry: Natural Earth 50m admin-0 map units (public domain), dissolved by ADM0_A3.
// ─────────────────────────────────────────────────────────────────────────────

export const DEMO_LABEL = 'Demo data';
export const SCENE_YEAR = 1960;

// Keyframes from the project plan. "Present" is stored as 2025 for ordering only.
export const KEYFRAMES = [
  { year: 1763, label: '1763' },
  { year: 1826, label: '1826' },
  { year: 1914, label: '1914' },
  { year: 1923, label: '1923' },
  { year: 1945, label: '1945' },
  { year: 1950, label: '1950' },
  { year: 1960, label: '1960' },
  { year: 1975, label: '1975' },
  { year: 1991, label: '1991' },
  { year: 2025, label: 'Present' },
];
export const ACT2_START = 1960;

export const ACTS = {
  1: { id: 1, short: 'Act I', title: 'Formal Independence', range: '1763 – Present' },
  2: { id: 2, short: 'Act II', title: 'Trade Dependence', range: '1960 – Present' },
};

// Invented administering powers. Homelands sit on real European outlines only so the
// map reads like a map; names are deliberately neutral.
export const POWERS = [
  { id: 'A', name: 'Power A', homes: ['GBR'] },
  { id: 'B', name: 'Power B', homes: ['FRA'] },
  { id: 'C', name: 'Power C', homes: ['PRT'] },
  { id: 'D', name: 'Power D', homes: ['BEL'] },
  { id: 'E', name: 'Power E', homes: ['NLD', 'ESP'] },
];

// Demo 1960 administration: country id → power id. Everything else is independent,
// except ids listed in OTHER_ADMIN (administered by a power outside the A–E legend).
export const ADMIN_1960 = {
  // Power A
  KEN: 'A', UGA: 'A', TZA: 'A', ZMB: 'A', ZWE: 'A', MWI: 'A', SLE: 'A', GMB: 'A',
  BWA: 'A', LSO: 'A', SWZ: 'A', GUY: 'A', BLZ: 'A', JAM: 'A', TTO: 'A', BHS: 'A',
  BRB: 'A', FJI: 'A', SLB: 'A', HKG: 'A', MUS: 'A', SYC: 'A', MLT: 'A', BMU: 'A',
  FLK: 'A', VGB: 'A', CYM: 'A', TCA: 'A', MSR: 'A', AIA: 'A', KNA: 'A', LCA: 'A',
  VCT: 'A', GRD: 'A', DMA: 'A', ATG: 'A', SHN: 'A', MDV: 'A', QAT: 'A', ARE: 'A', BHR: 'A', BRN: 'A',
  // Power B
  DZA: 'B', DJI: 'B', COM: 'B', REU: 'B', MYT: 'B', NCL: 'B', PYF: 'B', GUF: 'B',
  MTQ: 'B', GLP: 'B', SPM: 'B', WLF: 'B', VUT: 'B',
  // Power C
  AGO: 'C', MOZ: 'C', GNB: 'C', CPV: 'C', STP: 'C', TLS: 'C', MAC: 'C',
  // Power D
  RWA: 'D', BDI: 'D',
  // Power E
  SUR: 'E', CUW: 'E', ABW: 'E', SXM: 'E', SAH: 'E', GNQ: 'E',
};
export const OTHER_ADMIN = ['PRI', 'GUM', 'VIR', 'ASM', 'MNP', 'PNG', 'NAM', 'NRU', 'GRL', 'FRO', 'OMN'];

// Settler-colonial states, shown with a shared texture in both acts.
export const SETTLER = ['USA', 'CAN', 'AUS', 'NZL'];

// Places that were never colonised by the demo powers (Act II: "Not in scope").
const NOT_FORMER_COLONY = [
  'CHN', 'JPN', 'THA', 'MNG', 'TUR', 'IRN', 'AFG', 'SAU', 'NPL', 'BTN', 'PRK', 'KOR', 'TWN',
  'ETH', 'LBR', 'RUS', 'USA', 'CAN', 'AUS', 'NZL',
];
const IN_SCOPE_CONTINENTS = ['Africa', 'Asia', 'South America', 'North America', 'Oceania'];

// Deterministic pseudo-random from an id so every reload shows the same demo values.
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0);
}

/**
 * Status of a country in a given act.
 * Act I  → { kind: 'home'|'colony'|'other'|'independent', power? }
 * Act II → { kind: 'share'|'zero'|'nodata'|'na', value? }  value ∈ [0,1]
 */
export function statusFor(country, act) {
  const id = country.id;
  const homePower = POWERS.find(p => p.homes.includes(id));
  if (act === 1) {
    if (homePower) return { kind: 'home', power: homePower.id };
    if (ADMIN_1960[id]) return { kind: 'colony', power: ADMIN_1960[id] };
    if (OTHER_ADMIN.includes(id)) return { kind: 'other' };
    return { kind: 'independent' };
  }
  // Act II
  if (homePower || ADMIN_1960[id] || OTHER_ADMIN.includes(id)) return { kind: 'na' };
  if (NOT_FORMER_COLONY.includes(id) || !IN_SCOPE_CONTINENTS.includes(country.continent)) return { kind: 'na' };
  const h = hash(id);
  if (h % 9 === 0) return { kind: 'nodata' };
  if (h % 11 === 0) return { kind: 'zero', value: 0 };
  return { kind: 'share', value: 0.04 + ((h >>> 8) % 1000) / 1000 * 0.74 };
}

// ── Regions ──────────────────────────────────────────────────────────────────
// bbox: [west, south, east, north] in degrees — the camera frame when flying in.
// subregions: Natural Earth SUBREGION values that belong to the region.
export const REGIONS = [
  { id: 'africa', name: 'All Africa', bbox: [-26, -38, 60, 38], label: [18, 4], overview: 'Africa', subregions: [] },
  { id: 'north-africa', name: 'North Africa', bbox: [-18, 12, 38, 38], label: [12, 25],
    subregions: ['Northern Africa'] },
  { id: 'west-africa', name: 'West Africa', bbox: [-26, 3, 16, 25], label: [-5, 14],
    subregions: ['Western Africa'] },
  { id: 'central-africa', name: 'Central Africa', bbox: [7, -19, 33, 24], label: [20, 1],
    subregions: ['Middle Africa'] },
  { id: 'southern-africa', name: 'Southern Africa', bbox: [11, -35, 34, -16], label: [24, -25],
    subregions: ['Southern Africa'] },
  { id: 'central-southern-africa', name: 'Central & Southern Africa', bbox: [6, -35, 36, 20], label: [20, -8], legacy: true,
    subregions: ['Middle Africa', 'Southern Africa'] },
  { id: 'east-africa', name: 'East Africa & Indian Ocean', bbox: [22, -27, 60, 16], label: [38, -4],
    subregions: ['Eastern Africa'] },
  { id: 'west-asia', name: 'West Asia', bbox: [25, 12, 62, 43], label: [43, 30], subregions: ['Western Asia'] },
  { id: 'north-africa-west-asia', name: 'North Africa & West Asia', bbox: [-18, 12, 62, 43], label: [20, 27], legacy: true,
    subregions: ['Northern Africa', 'Western Asia'] },
  { id: 'south-asia', name: 'South Asia', bbox: [44, 4, 98, 39], label: [76, 22],
    subregions: ['Southern Asia'] },
  { id: 'southeast-asia', name: 'Southeast Asia', bbox: [91, -12, 142, 22], label: [112, 4],
    subregions: ['South-Eastern Asia'] },
  { id: 'caribbean', name: 'Caribbean & Central America', bbox: [-118, 6, -58, 32], label: [-82, 18],
    subregions: ['Caribbean', 'Central America'] },
  { id: 'south-america', name: 'South America', bbox: [-84, -56, -32, 13], label: [-60, -15],
    subregions: ['South America'] },
  { id: 'north-america', name: 'North America', bbox: [-140, 22, -52, 72], label: [-100, 50],
    subregions: ['Northern America'] },
  { id: 'europe', name: 'Europe', bbox: [-25, 34, 42, 71], label: [12, 50],
    subregions: ['Northern Europe', 'Western Europe', 'Southern Europe', 'Eastern Europe'], exclude: ['RUS'] },
  // Russia + Central Asia (+ Mongolia: Inner Asia, a Soviet satellite 1924–1991).
  { id: 'russia-central-asia', name: 'Russia & Central Asia', bbox: [26, 35, 180, 78], label: [88, 57],
    subregions: ['Central Asia'], include: ['RUS', 'MNG'] },
  // East Asia including Vietnam: the traditional Sinosphere.
  { id: 'east-asia', name: 'East Asia', bbox: [97, 8, 147, 54], label: [108, 33],
    subregions: ['Eastern Asia'], include: ['VNM'] },
  { id: 'oceania', name: 'Oceania', bbox: [110, -48, 180, 2], label: [140, -24],
    subregions: ['Australia and New Zealand', 'Melanesia', 'Micronesia', 'Polynesia'] },
];

export const REGION_GROUPS = {
  Africa: ['africa', 'north-africa', 'west-africa', 'central-africa', 'east-africa', 'southern-africa'],
  Asia: ['west-asia', 'south-asia', 'southeast-asia', 'east-asia', 'russia-central-asia'],
  Americas: ['north-america', 'caribbean', 'south-america'],
  'Europe & Oceania': ['europe', 'oceania'],
};

export function regionOf(country) {
  for (const r of REGIONS) {
    if (r.legacy) continue;
    if (r.include && r.include.includes(country.id)) return r.id;
  }
  for (const r of REGIONS) {
    if (r.exclude && r.exclude.includes(country.id)) continue;
    if (r.subregions.includes(country.subregion)) return r.id;
  }
  return null;
}

// ── Events ───────────────────────────────────────────────────────────────────
// Invented placeholder events. Names are fictional; the author supplies the real 14.
const BODY = [
  'Placeholder text. The finished card will hold the author\'s researched account of about 150 words: what happened, who took part, and why it matters for the story of formal independence.',
  'This paragraph only shows how a card of typical length sits beside its marker, how it scrolls on a small screen, and where the date, place and citation will go.',
];
const SOURCE = 'Source: to be supplied by the author.';

function ev(id, regionId, title, short, date, place, lon, lat, kind) {
  return { id, regionId, title, short, date, place, lon, lat, kind, body: BODY, source: SOURCE, demo: true };
}

export const EVENTS = [
  ev('wa-assembly', 'west-africa', 'The Coastal Assembly', 'Coastal Assembly', '1957', 'Gulf of Guinea coast', -0.2, 5.6, 'independence'),
  ev('wa-river', 'west-africa', 'Federation Talks at the River Port', 'River Port Talks', '1959', 'Atlantic river port', -17.4, 14.7, 'negotiation'),
  ev('wa-delta', 'west-africa', 'The Delta Dock Strike', 'Delta Strike', '1960', 'Lagoon delta', 3.4, 6.5, 'protest'),

  ev('cs-riverside', 'central-southern-africa', 'The Riverside Declaration', 'Riverside Declaration', '1960', 'Great river basin', 15.3, -4.3, 'independence'),
  ev('cs-harbour', 'central-southern-africa', 'The Harbour Uprising', 'Harbour Uprising', '1961', 'Southern Atlantic harbour', 13.2, -8.8, 'conflict'),
  ev('cs-plateau', 'central-southern-africa', 'Plateau Mandate Hearing', 'Mandate Hearing', '1960', 'Southern plateau', 17.1, -22.6, 'negotiation'),

  ev('ea-highland', 'east-africa', 'The Highland Land Commission', 'Land Commission', '1960', 'Central highlands', 36.8, -1.3, 'negotiation'),
  ev('ea-lakeside', 'east-africa', 'The Lakeside Congress', 'Lakeside Congress', '1958', 'Great Lakes shore', 32.6, 0.3, 'independence'),
  ev('ea-island', 'east-africa', 'The Island Assembly', 'Island Assembly', '1960', 'Indian Ocean island', 47.5, -18.9, 'independence'),

  ev('nw-ceasefire', 'north-africa-west-asia', 'The Casbah Ceasefire Talks', 'Ceasefire Talks', '1960', 'Mediterranean port city', 3.06, 36.75, 'conflict'),
  ev('nw-canal', 'north-africa-west-asia', 'The Canal Conference', 'Canal Conference', '1956', 'Canal zone', 32.3, 30.6, 'negotiation'),
  ev('nw-port', 'north-africa-west-asia', 'The Port Workers\' Union', 'Port Workers', '1959', 'Red Sea harbour', 45.0, 12.8, 'protest'),

  ev('sa-boundary', 'south-asia', 'The Boundary Commission', 'Boundary Commission', '1947', 'Northern plains', 75.0, 31.0, 'partition'),
  ev('sa-island', 'south-asia', 'The Island Charter', 'Island Charter', '1948', 'Southern island', 79.9, 6.9, 'independence'),

  ev('se-archipelago', 'southeast-asia', 'The Archipelago Congress', 'Archipelago Congress', '1955', 'Java Sea coast', 106.8, -6.2, 'conference'),
  ev('se-accord', 'east-asia', 'The Northern Accord', 'Northern Accord', '1954', 'Red River delta', 105.8, 21.0, 'negotiation'),
  ev('se-peninsula', 'southeast-asia', 'The Peninsula Charter', 'Peninsula Charter', '1957', 'Malay peninsula', 101.7, 3.1, 'independence'),

  ev('cb-mountain', 'caribbean', 'The Mountain Republic Anniversary', 'Mountain Republic', '1804 / 1960', 'Caribbean island', -72.3, 18.5, 'revolution'),
  ev('cb-department', 'caribbean', 'The Department Debate', 'Department Debate', '1946', 'Windward island', -61.1, 14.6, 'debate'),
  ev('cb-federation', 'caribbean', 'The Island Federation Vote', 'Federation Vote', '1958', 'Greater Antilles', -76.8, 18.0, 'vote'),

  ev('sm-sugar', 'south-america', 'The Sugar Coast Election', 'Sugar Coast Election', '1957', 'Northern coast', -58.2, 6.8, 'vote'),
  ev('sm-junta', 'south-america', 'The Southern Juntas', 'Southern Juntas', '1810 – 26', 'Andean capitals', -66.9, -17.0, 'revolution'),

  ev('na-treaty', 'north-america', 'The Treaty Lands Hearing', 'Treaty Lands Hearing', '1960', 'Northern plains', -106.6, 52.1, 'settler'),
  ev('na-assembly', 'north-america', 'The Assembly Hall Resolution', 'Assembly Resolution', '1960', 'Assembly hall', -73.97, 40.75, 'resolution'),

  ev('eu-roundtable', 'europe', 'The Round Table Conference', 'Round Table', '1960', 'Imperial capital', 4.35, 50.85, 'negotiation'),

  ev('ne-steppe', 'russia-central-asia', 'The Steppe Council', 'Steppe Council', '1991', 'Central Asian steppe', 76.9, 43.2, 'dissolution'),
  ev('ne-lease', 'east-asia', 'The Harbour Lease Talks', 'Harbour Lease', '1960', 'South China coast', 114.2, 22.3, 'negotiation'),

  ev('oc-station', 'oceania', 'The Station Lands Petition', 'Station Lands', '1960', 'Desert interior', 133.9, -23.7, 'settler'),
  ev('oc-highlands', 'oceania', 'The Highlands Council', 'Highlands Council', '1960', 'New Guinea highlands', 147.2, -9.4, 'council'),
];
