#!/usr/bin/env node
// Build the Act I source-review frames for 1763 and 1826 from Cliopatria v0.2.2.
//
// Run from Code/:
//   node --max-old-space-size=8192 tools/act1/build-cliopatria.mjs
// Options:
//   --clio <cliopatria.geojson>   use an already-extracted copy instead of unzipping the archive
//   --years 1763,1826             years to build
//
// Inputs (read-only): MapRefer/map-sources/cliopatria-v0.2.2/cliopatria.geojson.zip
//                     MapRefer/map-sources/natural-earth-50m/ne_50m_admin_0_map_units.zip (land mask only)
// Outputs:            Code/data/act1/<year>-cliopatria-review.geojson
//                     Code/data/act1/review/<year>.json
//
// Everything that is not read straight from a Cliopatria field comes from one of the
// explicit tables below (PARENTS, HOME, COMPANIES, NAME_HOLDINGS, POWER_NAMES) and is
// written to the review checklist for the author. Nothing is filled in from memory.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as d3 from 'd3-geo';

const require = createRequire(import.meta.url);
const mapshaper = require('mapshaper');
const polygonClipping = require('polygon-clipping');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(HERE, '../..');
const ROOT = path.resolve(CODE, '..');
const CLIO_ZIP_REL = 'MapRefer/map-sources/cliopatria-v0.2.2/cliopatria.geojson.zip';
const NE_ZIP_REL = 'MapRefer/map-sources/natural-earth-50m/ne_50m_admin_0_map_units.zip';
const OUT_DIR = path.join(CODE, 'data/act1');
const REVIEW_DIR = path.join(OUT_DIR, 'review');

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const YEARS = (opt('--years') || '1763,1826').split(',').map(Number);

const SOURCE = {
  label: 'Cliopatria v0.2.2 (Seshat)',
  url: 'https://github.com/Seshat-Global-History-Databank/cliopatria',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  file: CLIO_ZIP_REL,
  version: '0.2.2',
};

// ---------------------------------------------------------------------------
// Explicit tables. Every entry used in a frame produces a review item.
// ---------------------------------------------------------------------------

// Names of the CShapes powers the Cliopatria groupings are coloured as. These
// are the CShapes country names, so the legend matches the CShapes frames.
const POWER_NAMES = {
  'gw-200': 'United Kingdom',
  'gw-220': 'France',
  'gw-230': 'Spain',
  'gw-235': 'Portugal',
  'gw-210': 'Netherlands',
  'gw-390': 'Denmark',
  'gw-380': 'Sweden',
  'gw-365': 'Russia',
  'gw-640': 'Turkey (Ottoman Empire)',
  'gw-710': 'China',
  'gw-300': 'Austria-Hungary',
  'gw-698': 'Oman',
};

// CONTINUITY: aggregate parent records (names in parentheses).
//   kind 'empire'   → components are holdings of `power` unless listed in HOME.
//   kind 'grouping' → a grouping that is not read as colonial; components keep
//                     their own status. `power` only used for colour continuity notes.
const PARENTS = {
  '(British Empire)': { kind: 'empire', power: 'gw-200', label: 'British Empire' },
  '(Kingdom of France)': { kind: 'empire', power: 'gw-220', label: 'Kingdom of France' },
  '(Bourbon Kingdom of France)': { kind: 'empire', power: 'gw-220', label: 'Bourbon Kingdom of France' },
  '(Spanish Empire)': { kind: 'empire', power: 'gw-230', label: 'Spanish Empire' },
  '(Portuguese Empire)': { kind: 'empire', power: 'gw-235', label: 'Portuguese Empire' },
  '(Dutch Republic)': { kind: 'empire', power: 'gw-210', label: 'Dutch Republic' },
  '(Netherlands)': { kind: 'empire', power: 'gw-210', label: 'Netherlands' },
  '(Habsburg Monarchy)': { kind: 'grouping', power: null, label: 'Habsburg Monarchy' },
  '(Holy Roman Empire)': { kind: 'grouping', power: null, label: 'Holy Roman Empire' },
  '(Bahrain)': { kind: 'grouping', power: null, label: 'Bahrain' },
};

// CONTINUITY: home (metropolitan) records of a power. homeOf is written only if
// the power administers at least one other unit in the same frame.
const HOME = {
  'Kingdom of Great Britain': 'gw-200',
  'United Kingdom': 'gw-200',
  'Kingdom of France': 'gw-220',
  'Bourbon Kingdom of France': 'gw-220',
  'Kingdom of Spain': 'gw-230',
  'Kingdom of Portugal': 'gw-235',
  'Dutch Republic': 'gw-210',
  'Netherlands': 'gw-210',
  'Denmark-Norway': 'gw-390',
  'Denmark': 'gw-390',
  'Kingdom of Sweden': 'gw-380',
  'United Kingdoms of Sweden and Norway': 'gw-380',
  'Russian Empire': 'gw-365',
  'Ottoman Empire': 'gw-640',
  'Qing Dynasty': 'gw-710',
  'Habsburg Monarchy': 'gw-300',
  'Austrian Empire': 'gw-300',
  'Sultanate of Oman': 'gw-698',
};

// CONTINUITY: chartered companies, shown as administered by their home power.
const COMPANIES = {
  'British East India Company': 'gw-200',
  'Dutch East India Company': 'gw-210',
};

// Standalone records whose NAME marks them as a holding of a power (rule: from name).
const NAME_HOLDINGS = {
  'Dutch Ceylon': 'gw-210',
  'Dutch Cape Colony': 'gw-210',
  'Dutch Gold Coast': 'gw-210',
  'Dutch East Indies': 'gw-210',
  'Netherlands Antilles': 'gw-210',
  'Danish India': 'gw-390',
  'Danish Gold Coast': 'gw-390',
  'French India': 'gw-220',
  'First French colonial empire': 'gw-220',
  'English Colonial Empire': 'gw-200',
  'British Colonial Empire': 'gw-200',
  'British Cape Colony': 'gw-200',
  'Portuguese Colonies': 'gw-235',
  'Omani Slave Coast': 'gw-698',
};

// Words that suggest a holding; any record matching this but no rule above is flagged.
const HOLDING_HINT = /\b(British|English|French|Spanish|Portuguese|Dutch|Danish|Swedish|Russian|Omani|Netherlands|Company|Colon(y|ies|ial))\b/i;

// Names flagged for the author because they may be a name from another period or an
// unusual source label. Flag only: nothing in the data is changed.
const NAME_FLAGS = {
  'English Colonial Empire': 'Source uses "English" for a record dated 1763–1768; check whether this is a source label from an earlier period.',
  'Netherlands Antilles': 'Source uses "Netherlands Antilles" for 1820–1847; check whether a period name should be shown.',
  'Kingdom of Monaco': 'Source titles Monaco a kingdom for 1815–1847; check the period title.',
  'Bourbon Kingdom of France': 'Source dynasty-style label; check the display name for 1826.',
  'Río de la Plata': 'Short source name; check the period name of the state shown.',
  'Federated Republic of Mexico': 'Source name; check the period name.',
  'Burma': 'Source short name; check the period name.',
  'Cambodia': 'Source short name; check the period name.',
  'Tibet': 'Source short name; check the period name.',
  'Greenland': 'Source short name with no MemberOf; shown under the default "independent" rule. Check status and name.',
  'Jesuit Reducciones': 'Source record; shown under the default "independent" rule. Check status.',
  'Sultan of Yogyakarta': 'Source names the ruler rather than the polity; check the display name.',
};

const HOME_PART_KM2 = 500; // home records: parts above this are listed for review
const SMALL_KM2 = 3000; // units below this (Cliopatria Area field, km²) are drawn as dots in world view

// ---------------------------------------------------------------------------

const slug = s => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/['’ʻ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fmt = n => Math.round(n).toLocaleString('en-US');
const pct = x => `${(x * 100).toFixed(1)}%`;
const R2 = 6371.0088 ** 2;

function sphericalKm2(geom) {
  // Orientation-independent area: take the smaller of a polygon and its complement.
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let a = 0;
  for (const p of polys) {
    const s = d3.geoArea({ type: 'Polygon', coordinates: p });
    a += s > 2 * Math.PI ? 4 * Math.PI - s : s;
  }
  return a * R2;
}
const pcCoords = geom => (geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates);
const pcKm2 = multi => sphericalKm2({ type: 'MultiPolygon', coordinates: multi });

function bboxOf(geom) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pcCoords(geom)) for (const r of p) for (const [x, y] of r) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
const bboxHit = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

function loadCliopatria() {
  const local = opt('--clio');
  const text = local
    ? fs.readFileSync(local, 'utf8')
    : execFileSync('unzip', ['-p', path.join(ROOT, CLIO_ZIP_REL), 'cliopatria.geojson'], { maxBuffer: 1 << 30 }).toString('utf8');
  const data = JSON.parse(text);
  console.log(`Cliopatria: ${data.features.length} records${local ? ` (from ${local})` : ''}`);
  return data.features;
}

async function loadNaturalEarth() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ne50m-'));
  execFileSync('unzip', ['-q', '-o', path.join(ROOT, NE_ZIP_REL), '-d', dir]);
  const out = await mapshaper.applyCommands(
    `-i "${path.join(dir, 'ne_50m_admin_0_map_units.shp')}" -filter "CONTINENT !== 'Antarctica'" -o ne.json format=geojson`);
  fs.rmSync(dir, { recursive: true, force: true });
  const fc = JSON.parse(out['ne.json']);
  return fc.features.filter(f => f.geometry);
}

async function simplifyAndLabel(features) {
  // Cliopatria geometry is already coarser than the CShapes baseline (mean vertex spacing
  // ~29 km vs ~5.5 km), so simplification is a near no-op: 1 km Douglas-Peucker with
  // keep-shapes only drops redundant points. Coordinates use the baseline's 6 decimals.
  // No -clean: it would silently resolve the overlaps that we want to report.
  const input = { type: 'FeatureCollection', features: features.map(f => ({ type: 'Feature', properties: { _k: f._k }, geometry: f.geometry })) };
  // Label anchor: mapshaper inner point of the LARGEST part (by spherical area). Audit fix: before, the inner
  // point of the whole multi-part record was used, which put e.g. the 1826 Kingdom of Portugal label in Mozambique.
  const largestPart = g => g.type === 'Polygon' ? g : { type: 'Polygon', coordinates: g.coordinates
    .map(c => [c, sphericalKm2({ type: 'Polygon', coordinates: c })]).sort((a, b) => b[1] - a[1])[0][0] };
  const labelInput = { ...input, features: input.features.map(f => ({ ...f, geometry: largestPart(f.geometry) })) };
  const geo = await mapshaper.applyCommands(
    '-i in.json -simplify dp interval=1000 keep-shapes -o out.json format=geojson precision=0.000001',
    { 'in.json': input });
  const simplified = JSON.parse(geo['out.json']).features;
  const pts = await mapshaper.applyCommands('-i in.json -points inner -o pts.json format=geojson precision=0.0001',
    { 'in.json': labelInput });
  const labels = new Map(JSON.parse(pts['pts.json']).features.filter(f => f.geometry).map(f => [f.properties._k, f.geometry.coordinates]));
  return { geom: new Map(simplified.map(f => [f.properties._k, f.geometry])), labels };
}

function classify(rec, aliveNames) {
  // Returns {status, statusLabel, power, rule, parentName}
  const p = rec.properties;
  const memberOf = (p.MemberOf || '').split(';').map(s => s.trim()).filter(Boolean);
  const empireParent = memberOf.find(m => PARENTS[m]?.kind === 'empire');
  const groupingParents = memberOf.filter(m => PARENTS[m]?.kind === 'grouping');
  const unknownParents = memberOf.filter(m => !PARENTS[m]);
  const base = { memberOf, groupingParents, unknownParents };
  if (COMPANIES[p.Name]) {
    return { ...base, status: 'colony', power: COMPANIES[p.Name], rule: 'company',
      statusLabel: `Company territory: ${p.Name}${empireParent ? ` (part of the ${PARENTS[empireParent].label}, Cliopatria grouping)` : ''}` };
  }
  if (empireParent) {
    const parent = PARENTS[empireParent];
    if (HOME[p.Name] === parent.power) {
      return { ...base, status: 'independent', home: parent.power, rule: 'home', parentName: empireParent,
        statusLabel: `Home territory of the ${parent.label} (Cliopatria grouping)` };
    }
    return { ...base, status: 'colony', power: parent.power, rule: 'member', parentName: empireParent,
      statusLabel: `Part of the ${parent.label} (Cliopatria grouping)` };
  }
  if (NAME_HOLDINGS[p.Name]) {
    return { ...base, status: 'colony', power: NAME_HOLDINGS[p.Name], rule: 'name',
      statusLabel: `Holding named in the source: ${p.Name}` };
  }
  const label = groupingParents.length ? `Polity (Cliopatria) · grouped under ${groupingParents.join(', ')}` : 'Polity (Cliopatria)';
  return { ...base, status: 'independent', home: HOME[p.Name], rule: 'default', statusLabel: label };
}

async function buildYear(Y, all, ne) {
  const items = [];
  const add = (type, note, f) => items.push({ type, ...(f ? { id: f.id, name: f.name } : {}), note });

  const alive = all.filter(f => f.geometry && f.properties.FromYear <= Y && Y <= f.properties.ToYear);
  const noGeom = all.filter(f => !f.geometry && f.properties.FromYear <= Y && Y <= f.properties.ToYear);
  for (const f of noGeom) add('coverage-gap', `Cliopatria record "${f.properties.Name}" (${f.properties.FromYear}–${f.properties.ToYear}) has no geometry and is not shown.`);
  const names = new Set(alive.map(f => f.properties.Name));

  // 1. Aggregate parents.
  const kept = [];
  const dropped = [];
  for (const f of alive) {
    const p = f.properties;
    if (!p.Name.startsWith('(')) { kept.push(f); continue; }
    const listed = (p.Components || '').split(';').map(s => s.trim()).filter(Boolean);
    const members = alive.filter(g => g !== f && ((g.properties.MemberOf || '').split(';').map(s => s.trim()).includes(p.Name) || listed.includes(g.properties.Name)));
    if (members.length) {
      const sum = members.filter(g => !g.properties.Name.startsWith('(')).reduce((s, g) => s + g.properties.Area, 0);
      dropped.push({ name: p.Name, from: p.FromYear, to: p.ToYear, area: p.Area, componentArea: sum, components: members.map(g => g.properties.Name) });
      // Audit fix: the grouping itself can change in the snapshot year even though it is not drawn.
      if (p.FromYear === Y || p.ToYear === Y) {
        const prevP = all.filter(g => g.properties.Name === p.Name && g.properties.ToYear < p.FromYear)
          .sort((a, b) => b.properties.ToYear - a.properties.ToYear)[0];
        add('change-within-year', `Aggregate parent record "${p.Name}" runs ${p.FromYear}–${p.ToYear}; it ${p.FromYear === Y ? 'starts' : 'ends'} in ${Y}. `
          + (prevP ? `The previous record of this grouping runs ${prevP.properties.FromYear}–${prevP.properties.ToYear} (${fmt(prevP.properties.Area)} km²). ` : 'No earlier record of this grouping. ')
          + 'The parent is not drawn, but its membership sets the components\' status and power colour, so whether the snapshot is before or after this change matters (Cliopatria gives years only).',
          { id: `clio-parent-${slug(p.Name)}`, name: p.Name });
      }
      const missing = listed.filter(n => !names.has(n));
      const diff = Math.abs(p.Area - sum) / p.Area;
      add('other', `Aggregate parent "${p.Name}" (${p.FromYear}–${p.ToYear}) not drawn; its ${members.length} component record(s) are drawn instead: ${members.map(g => g.properties.Name).join('; ')}.`
        + (missing.length ? ` Listed components not alive in ${Y}: ${missing.join('; ')}.` : '')
        + (diff > 0.01 ? ` Parent Area ${fmt(p.Area)} km² differs from the components' sum ${fmt(sum)} km² by ${pct(diff)}; part of the parent may not be covered by a component.` : ` Parent Area matches the components' sum (${fmt(p.Area)} km²).`));
    } else {
      kept.push(f);
      add('other', `Aggregate parent "${p.Name}" has no component alive in ${Y}; drawn as a standalone record.`);
    }
  }

  // 2. Classify and build features.
  const seen = new Map();
  let feats = kept.map(rec => {
    const p = rec.properties;
    let id = `clio-${slug(p.Name)}`;
    if (seen.has(id)) id = `${id}-${p.FromYear}`;
    seen.set(id, true);
    const c = classify(rec, names);
    return { rec, c, id, _k: id, geometry: rec.geometry };
  });

  // homeOf only when the power administers something else in this frame.
  const administered = new Set(feats.map(f => f.c.power).filter(Boolean));

  const { geom, labels } = await simplifyAndLabel(feats);

  const features = feats.map(({ rec, c, id }) => {
    const p = rec.properties;
    const g = geom.get(id);
    const label = labels.get(id) || d3.geoCentroid(g);
    const homeOf = c.home && administered.has(c.home) ? c.home : undefined;
    const review = [];
    const props = {
      id,
      name: p.Name,
      status: c.status,
      statusLabel: c.statusLabel,
      administeringPower: c.power || null,
      ...(homeOf ? { homeOf } : {}),
      label: label.map(v => Math.round(v * 1e4) / 1e4),
      geomKey: `clio:${p.Name}:${p.FromYear}:${p.ToYear}`,
      sourceRecord: [`Cliopatria v0.2.2`, p.Name, `${p.FromYear}–${p.ToYear}`,
        p.MemberOf ? `MemberOf ${p.MemberOf}` : null, p.Wikidata ? `Wikidata ${p.Wikidata}` : null,
        `Area ${fmt(p.Area)} km²`].filter(Boolean).join(' · '),
      ...(p.Wikipedia ? { wikipedia: p.Wikipedia } : {}),
      ...(p.Wikidata ? { wikidata: p.Wikidata } : {}),
      ...(p.Area < SMALL_KM2 ? { small: true } : {}),
    };
    return { type: 'Feature', properties: props, geometry: g, _c: c, _rec: p, _review: review };
  });

  // 3. Review items per feature.
  const usedMappings = new Map();
  const noteMapping = (key, power, how) => {
    if (!usedMappings.has(key)) usedMappings.set(key, { power, how, n: 0 });
    usedMappings.get(key).n++;
  };
  const defaults = [];
  for (const f of features) {
    const p = f.properties, c = f._c, r = f._rec;
    if (c.rule === 'member') {
      add('status-inference', `Status "colony" and administering power ${c.power} (${POWER_NAMES[c.power]}) derived by rule from MemberOf "${c.parentName}"; the source has no status field.`, p);
      noteMapping(c.parentName, c.power, 'aggregate parent');
      f._review.push('status from MemberOf');
    } else if (c.rule === 'home') {
      add('status-inference', `Read as the home territory of ${c.home} (${POWER_NAMES[c.home]}) by the HOME table (component of "${c.parentName}")${p.homeOf ? '; homeOf set' : '; homeOf not set because this power administers nothing else in this frame'}.`, p);
      noteMapping(p.name, c.home, 'home record');
      noteMapping(c.parentName, c.home, 'aggregate parent');
      f._review.push('home territory by table');
    } else if (c.rule === 'company') {
      add('status-inference', `Company territory shown as administered by ${c.power} (${POWER_NAMES[c.power]}) by the COMPANIES table; status "colony" is a display convention, not a source field.`, p);
      noteMapping(p.name, c.power, 'company');
      f._review.push('company → home power');
    } else if (c.rule === 'name') {
      add('status-inference', `Status "colony" and administering power ${c.power} (${POWER_NAMES[c.power]}) derived from the record name (NAME_HOLDINGS table)${c.memberOf.length ? `; MemberOf is "${r.MemberOf}"` : '; the record has no MemberOf'}.`, p);
      noteMapping(p.name, c.power, 'name');
      f._review.push('status from name');
    } else {
      defaults.push(p.name);
      if (c.home) {
        if (p.homeOf) {
          add('status-inference', `Read as the home territory of ${c.home} (${POWER_NAMES[c.home]}) by the HOME table; homeOf set because that power administers other units in this frame.`, p);
        }
        noteMapping(p.name, c.home, p.homeOf ? 'home record' : 'home record (no holdings in frame; colour not used)');
      }
      if (HOLDING_HINT.test(p.name) && !HOME[p.name]) add('other', 'Name suggests a holding of another power, but no rule table covers it; shown as independent by the default rule.', p);
    }
    for (const g of c.groupingParents) add('other', `Source groups this record under "${g}" (MemberOf "${r.MemberOf}"); the grouping is not drawn and does not change status.`, p);
    for (const u of c.unknownParents) add('other', `MemberOf "${u}" is not in the PARENTS table; ignored.`, p);
    if (c.memberOf.length > 1) add('other', `Record has several MemberOf values: "${r.MemberOf}". The first empire parent in the table was used.`, p);
    const bb = bboxOf(f.geometry);
    if (f.geometry.type === 'MultiPolygon' && (bb[2] - bb[0] > 40 || bb[3] - bb[1] > 40)) {
      add('other', `Record has ${f.geometry.coordinates.length} parts spread over lon ${bb[0].toFixed(0)}…${bb[2].toFixed(0)}, lat ${bb[1].toFixed(0)}…${bb[3].toFixed(0)}; one label is placed at [${p.label.join(', ')}] (mapshaper inner point of the largest part by area). Check the parts and the label position.`, p);
    }
    // Audit fix: every home unit with more than one sizeable part is listed, with what the map does with it.
    const homePower = p.homeOf || c.home;
    if (homePower && f.geometry.type === 'MultiPolygon') {
      const parts = f.geometry.coordinates.map(c2 => {
        const g2 = { type: 'Polygon', coordinates: c2 };
        // Orientation-independent centroid: a ring wound the "wrong" way is read as its complement by d3.
        const flip = d3.geoArea(g2) > 2 * Math.PI ? { type: 'Polygon', coordinates: c2.map(r => r.slice().reverse()) } : g2;
        return { km2: sphericalKm2(g2), at: d3.geoCentroid(flip) };
      }).filter(x => x.km2 > HOME_PART_KM2).sort((a, b) => b.km2 - a.km2);
      if (parts.length > 1) {
        add('other', `Home record of ${homePower} (${POWER_NAMES[homePower] || homePower}) has ${parts.length} parts larger than ${fmt(HOME_PART_KM2)} km²: `
          + parts.map(x => `${fmt(x.km2)} km² at ${x.at[0].toFixed(1)}°, ${x.at[1].toFixed(1)}°`).join('; ') + '. '
          + (p.homeOf
            ? `All parts are drawn in the deeper homeland wash of ${homePower}, including any overseas or separate territories the record contains. The label (and the experimental homeland flag) sit at [${p.label.join(', ')}], in the largest part.`
            : 'homeOf is not set in this frame, so no homeland wash is drawn.')
          + ' The author decides which parts count as home.', p);
      }
    }
    if (p.small) add('small-territory', `Area ${fmt(r.Area)} km² (< ${fmt(SMALL_KM2)} km²); shown as a dot in world view.`, p);
    const prev = all.find(g => g.properties.Name === r.Name && g.properties.ToYear === r.FromYear - 1);
    if (r.FromYear === Y || r.ToYear === Y || (prev && r.FromYear === Y + 1)) {
      const prevNote = prev ? ` The previous record of the same name runs ${prev.properties.FromYear}–${prev.properties.ToYear} (${fmt(prev.properties.Area)} km²).` : ' No earlier record of the same name ends the year before.';
      add('change-within-year', `Source record runs ${r.FromYear}–${r.ToYear}; it ${r.FromYear === Y ? 'starts' : 'ends'} in ${Y}.${r.FromYear === Y ? prevNote : ''} Cliopatria gives years only, so whether the snapshot falls before or after this change is unknown.`, p);
    } else if (prev && r.FromYear === Y - 1) {
      add('change-within-year', `Source record starts in ${r.FromYear}, the year before the snapshot; the previous record of the same name runs ${prev.properties.FromYear}–${prev.properties.ToYear}.`, p);
    }
    if (NAME_FLAGS[p.name]) add('cross-period-name', NAME_FLAGS[p.name], p);
    // Data check: area far from the same-named records of the previous 30 years.
    const recent = all.filter(g => g.properties.Name === r.Name && g.properties.ToYear < r.FromYear && g.properties.ToYear >= r.FromYear - 30);
    if (recent.length) {
      const big = recent.reduce((m, g) => (g.properties.Area > m.properties.Area ? g : m));
      const small = recent.reduce((m, g) => (g.properties.Area < m.properties.Area ? g : m));
      const ref = r.Area < big.properties.Area * 0.1 ? big : r.Area > small.properties.Area * 10 ? small : null;
      if (ref) add('other', `Area of this record (${fmt(r.Area)} km²) differs sharply from the same-named record ${ref.properties.FromYear}–${ref.properties.ToYear} (${fmt(ref.properties.Area)} km²); check in the source whether this is a real change or incomplete geometry.`, p);
    }
  }
  if (defaults.length) {
    add('status-inference', `${defaults.length} records have no rule match and are shown as "independent" with statusLabel "Polity (Cliopatria)" by the default rule. Cliopatria has no status field; check tributary, vassal or protected relationships: ${defaults.join('; ')}.`);
  }

  // Names that equal a present-day Natural Earth country name (data-driven check).
  const neNames = new Map();
  for (const f of ne) for (const k of ['ADMIN', 'NAME', 'NAME_LONG', 'SOVEREIGNT']) if (f.properties[k]) neNames.set(f.properties[k].toLowerCase(), f.properties[k]);
  for (const f of features) {
    const hit = neNames.get(f.properties.name.toLowerCase());
    if (hit && !NAME_FLAGS[f.properties.name]) add('cross-period-name', `Source name equals the present-day Natural Earth name "${hit}"; check whether a period name should be shown.`, f.properties);
  }

  // 4. Continuity mappings.
  for (const [key, m] of usedMappings) {
    if (m.how.startsWith('home record (no holdings')) {
      add('continuity-mapping', `Cliopatria '${key}' is listed in the HOME table as ${m.power} ${POWER_NAMES[m.power]}, but that power administers nothing in this frame, so no homeOf or power colour is used. Check the identity if later frames rely on it.`);
    } else {
      add('continuity-mapping', `Cliopatria '${key}' (${m.how}, ${m.n} record${m.n > 1 ? 's' : ''}) shown with the same colour as CShapes ${m.power} ${POWER_NAMES[m.power]}.`);
    }
  }
  for (const [name, parent] of Object.entries(PARENTS)) {
    if (parent.kind === 'grouping' && dropped.some(d => d.name === name)) {
      add('continuity-mapping', `Cliopatria '${name}' treated as a non-colonial grouping (PARENTS table): not drawn, no power colour, component status unchanged.`);
    }
  }

  // 5. Overlaps between drawn records.
  const boxes = features.map(f => bboxOf(f.geometry));
  let overlapCount = 0;
  for (let i = 0; i < features.length; i++) for (let j = i + 1; j < features.length; j++) {
    if (!bboxHit(boxes[i], boxes[j])) continue;
    let inter;
    try { inter = polygonClipping.intersection(pcCoords(features[i].geometry), pcCoords(features[j].geometry)); }
    catch (e) { add('other', `Overlap test failed between "${features[i].properties.name}" and "${features[j].properties.name}": ${e.message}`); continue; }
    if (!inter.length) continue;
    const a = pcKm2(inter);
    const smaller = Math.min(features[i]._rec.Area, features[j]._rec.Area);
    if (a < 100 && a / smaller < 0.01) continue; // digitising slivers
    overlapCount++;
    const [A, B] = [features[i].properties, features[j].properties];
    add('disputed-boundary', `"${A.name}" and "${B.name}" overlap by about ${fmt(a)} km² (${pct(a / smaller)} of the smaller record). Both are drawn; the smaller one is drawn on top.`, { id: `${A.id}|${B.id}`, name: `${A.name} / ${B.name}` });
  }

  // 6. Coverage against Natural Earth land.
  let union;
  try { union = polygonClipping.union(...features.map(f => pcCoords(f.geometry))); }
  catch (e) { union = null; add('other', `Coverage union failed: ${e.message}`); }
  const regions = new Map();
  const bigGaps = [];
  let landTotal = 0, gapTotal = 0;
  if (union) {
    for (const u of ne) {
      const land = pcCoords(u.geometry);
      const la = pcKm2(land);
      let gap = 0;
      try { gap = pcKm2(polygonClipping.difference(land, union)); } catch { continue; }
      const key = `${u.properties.CONTINENT} · ${u.properties.SUBREGION}`;
      const r = regions.get(key) || { land: 0, gap: 0, units: [] };
      r.land += la; r.gap += gap; if (gap / la > 0.5 && gap > 20000) r.units.push([u.properties.NAME, gap]);
      regions.set(key, r);
      landTotal += la; gapTotal += gap;
      if (gap / la > 0.5 && gap > 20000) bigGaps.push(u.properties.NAME);
    }
    add('coverage-gap', `About ${pct(gapTotal / landTotal)} of Natural Earth land (excluding Antarctica, ≈${fmt(gapTotal)} km²) is not inside any Cliopatria record alive in ${Y}. Unassigned land is NOT empty land: it includes lands of peoples and polities the dataset does not map. The author decides how to show it (currently it shows as the plain base map). Areas are rough: coarse Cliopatria coastlines leave thin slivers along Natural Earth coasts, which inflates small percentages.`);
    for (const [key, r] of [...regions].sort((a, b) => b[1].gap - a[1].gap)) {
      if (r.gap < 5000 || (r.gap < 50000 && r.gap / r.land < 0.25)) continue;
      const units = r.units.sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n]) => n);
      add('coverage-gap', `${key}: ≈${fmt(r.gap)} km² unassigned (${pct(r.gap / r.land)} of the region's land).${units.length ? ` Mostly unassigned present-day map units (location only): ${units.join(', ')}.` : ''}`);
    }
  }

  // 7. Fixed notes.
  add('other', `Small-unit rule for this frame: small:true when the Cliopatria Area field is < ${fmt(SMALL_KM2)} km². CShapes frames use < 10,000 km² and the Natural Earth Present frame < 2,500 km² or a tiny-countries point, so the same place can switch between dot and polygon at a source change. Display choice for the author.`);
  add('other', 'David Rumsey 1763 Andrew Dury "South America" raster (MapRefer/david-rumsey/1763 South America - Andrew Dury.jp2) is available for visual cross-checking. It is not georeferenced and is not used in this frame.');
  add('other', 'David Rumsey 1826 Joseph E. Worcester "South America" raster (MapRefer/david-rumsey/1826 South America - Joseph E. Worcester.jp2) is available for visual cross-checking. It is not georeferenced and is not used in this frame.');
  add('other', `Cliopatria records are time slices with whole-year bounds (e.g. 1763–1768), so the frame shows the slice containing ${Y}, not a dated day. Borders come from a much coarser source than CShapes (mean vertex spacing ≈29 km vs ≈5.5 km), so the 1763/1826 frames look smoother than 1914–1991.`);
  add('other', 'Cliopatria has no status or ruler fields. Every status and administering power in this frame comes from the rule tables in Code/tools/act1/build-cliopatria.mjs (PARENTS, HOME, COMPANIES, NAME_HOLDINGS).');

  // Draw large records first so small ones stay on top and clickable.
  features.sort((a, b) => b._rec.Area - a._rec.Area);
  for (const f of features) { if (f._review.length) f.properties.review = f._review; delete f._c; delete f._rec; delete f._review; }

  const powerIds = [...new Set(features.flatMap(f => [f.properties.administeringPower, f.properties.homeOf]).filter(Boolean))].sort();
  const byStatus = {};
  for (const f of features) byStatus[f.properties.status] = (byStatus[f.properties.status] || 0) + 1;
  const coverageNote = `Cliopatria v0.2.2 records alive in ${Y} (FromYear ≤ ${Y} ≤ ToYear): ${alive.length} records, ${dropped.length} aggregate parents replaced by their components, ${features.length} drawn. `
    + `${union ? `About ${pct(gapTotal / landTotal)} of land is outside every record; unassigned is not empty. ` : ''}`
    + `${overlapCount} overlapping pairs remain. Status and powers are derived by rule tables and need review.`;

  const frame = {
    type: 'FeatureCollection',
    snapshotDate: String(Y),
    snapshotPrecision: 'year',
    review: true,
    source: SOURCE,
    powers: powerIds.map(id => ({ id, name: POWER_NAMES[id] })),
    coverage: { note: coverageNote },
    features,
  };
  const file = path.join(OUT_DIR, `${Y}-cliopatria-review.geojson`);
  fs.writeFileSync(file, JSON.stringify(frame));
  const review = { year: String(Y), snapshotDate: String(Y), source: SOURCE, counts: { features: features.length, byStatus }, items };
  fs.writeFileSync(path.join(REVIEW_DIR, `${Y}.json`), JSON.stringify(review, null, 2) + '\n');
  const counts = items.reduce((m, it) => ((m[it.type] = (m[it.type] || 0) + 1), m), {});
  console.log(`${Y}: ${features.length} features, ${(fs.statSync(file).size / 1024).toFixed(0)} KB, gap ${union ? pct(gapTotal / landTotal) : '?'}, overlaps ${overlapCount}`, byStatus, counts);
  return { file, frame, review };
}

function validate(file) {
  const fc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errs = [];
  if (fc.type !== 'FeatureCollection') errs.push('not a FeatureCollection');
  for (const k of ['snapshotDate', 'snapshotPrecision', 'review', 'source', 'powers', 'coverage']) if (fc[k] === undefined) errs.push(`root missing ${k}`);
  for (const k of ['label', 'url', 'license', 'licenseUrl', 'file', 'version']) if (!fc.source?.[k]) errs.push(`source missing ${k}`);
  const ids = new Set();
  const powers = new Set(fc.powers.map(p => p.id));
  for (const f of fc.features) {
    const p = f.properties || {};
    if (!['Polygon', 'MultiPolygon'].includes(f.geometry?.type)) errs.push(`${p.id}: geometry ${f.geometry?.type}`);
    if (ids.has(p.id)) errs.push(`duplicate id ${p.id}`);
    ids.add(p.id);
    for (const k of ['id', 'name', 'status', 'statusLabel', 'label', 'geomKey', 'sourceRecord']) if (p[k] === undefined || p[k] === '') errs.push(`${p.id}: missing ${k}`);
    if (!('administeringPower' in p)) errs.push(`${p.id}: missing administeringPower`);
    if (p.administeringPower && !powers.has(p.administeringPower)) errs.push(`${p.id}: power not in powers`);
    if (!Array.isArray(p.label) || p.label.length !== 2 || !p.label.every(Number.isFinite)) errs.push(`${p.id}: bad label`);
  }
  if (errs.length) throw new Error(`${path.basename(file)} invalid:\n  ${errs.join('\n  ')}`);
  console.log(`valid: ${path.relative(CODE, file)} (${fc.features.length} features)`);
}

fs.mkdirSync(REVIEW_DIR, { recursive: true });
const all = loadCliopatria();
const ne = await loadNaturalEarth();
for (const Y of YEARS) {
  const { file } = await buildYear(Y, all, ne);
  validate(file);
}
