#!/usr/bin/env node
// Build the Act I "Present" source-review frame from Natural Earth 5.1.1.
//
// Usage (from Code/):
//   node tools/act1/build-present.mjs [--work <scratch dir>]
//
// Reads (read-only):
//   MapRefer/map-sources/natural-earth-50m/ne_50m_admin_0_map_units.zip
//   MapRefer/map-sources/natural-earth-50m/ne_50m_admin_0_tiny_countries.zip
//   MapRefer/map-sources/cshapes/CShapes-2.1.zip   (cross-check of GW codes only)
// Writes:
//   Code/data/act1/present-naturalearth-review.geojson
//   Code/data/act1/review/present.json
//
// This is a SOURCE-REVIEW build. It shows what Natural Earth says, nothing
// more. Every id that is not "ne-<ADM0_A3>" comes from the explicit
// GW_BY_ADM0 table below and is listed for the author as "continuity-mapping".
// Statuses are read from Natural Earth TYPE; the few rule-based statuses are
// listed as "status-inference". Nothing here is a historical judgement.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mapshaper from 'mapshaper';
import * as d3 from 'd3';

const here = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(here, '../..');
const ROOT = path.resolve(CODE, '..');
const NE_DIR = path.join(ROOT, 'MapRefer/map-sources/natural-earth-50m');
const MU_ZIP = path.join(NE_DIR, 'ne_50m_admin_0_map_units.zip');
const TINY_ZIP = path.join(NE_DIR, 'ne_50m_admin_0_tiny_countries.zip');
const CS_ZIP = path.join(ROOT, 'MapRefer/map-sources/cshapes/CShapes-2.1.zip');
const OUT = path.join(CODE, 'data/act1/present-naturalearth-review.geojson');
const REVIEW = path.join(CODE, 'data/act1/review/present.json');

const argWork = process.argv.indexOf('--work');
const WORK = argWork > 0 ? path.resolve(process.argv[argWork + 1])
  : path.join(os.tmpdir(), 'mod-build-present');

// Same treatment as Code/data/world.topo.json (see HANDOFF.md §8):
// dissolve2 ADM0_A3, simplify 14%, drop Antarctica.
const SIMPLIFY = '14%';
const PRECISION = 0.000001; // 6 decimals, like the 1960 CShapes baseline.
const CS_CHECK_DATE = '2019-12-31';
const SMALL_KM2 = 2500; // units below this area are flagged small (dots)

// Explicit continuity table: Natural Earth ADM0_A3 -> Gleditsch-Ward code.
// Each code was cross-checked against a CShapes 2.1 record alive at
// 2019-12-31 (the script re-verifies this and fails if one is missing).
// Sovereign states NOT in this table get id "ne-<ADM0_A3>" because CShapes
// 2.1 has no record for them (mostly microstates and small island states).
// EVERY row is a "continuity-mapping" review item for the author.
const GW_BY_ADM0 = {
  USA: 2, CAN: 20, BHS: 31, CUB: 40, HTI: 41, DOM: 42, JAM: 51, TTO: 52, BRB: 53,
  MEX: 70, BLZ: 80, GTM: 90, HND: 91, SLV: 92, NIC: 93, CRI: 94, PAN: 95,
  COL: 100, VEN: 101, GUY: 110, SUR: 115, ECU: 130, PER: 135, BRA: 140, BOL: 145,
  PRY: 150, CHL: 155, ARG: 160, URY: 165,
  GBR: 200, IRL: 205, NLD: 210, BEL: 211, LUX: 212, FRA: 220, CHE: 225, ESP: 230,
  PRT: 235, DEU: 260, POL: 290, AUT: 305, HUN: 310, CZE: 316, SVK: 317, ITA: 325,
  MLT: 338, ALB: 339, SRB: 340, MNE: 341, MKD: 343, HRV: 344, BIH: 346, KOS: 347,
  SVN: 349, GRC: 350, CYP: 352, BGR: 355, MDA: 359, ROU: 360, RUS: 365, EST: 366,
  LVA: 367, LTU: 368, UKR: 369, BLR: 370, ARM: 371, GEO: 372, AZE: 373, FIN: 375,
  SWE: 380, NOR: 385, DNK: 390, ISL: 395,
  CPV: 402, GNB: 404, GNQ: 411, GMB: 420, MLI: 432, SEN: 433, BEN: 434, MRT: 435,
  NER: 436, CIV: 437, GIN: 438, BFA: 439, LBR: 450, SLE: 451, GHA: 452, TGO: 461,
  CMR: 471, NGA: 475, GAB: 481, CAF: 482, TCD: 483, COG: 484, COD: 490, UGA: 500,
  KEN: 501, TZA: 510, BDI: 516, RWA: 517, SOM: 520, DJI: 522, ETH: 530, ERI: 531,
  AGO: 540, MOZ: 541, ZMB: 551, ZWE: 552, MWI: 553, ZAF: 560, NAM: 565, LSO: 570,
  BWA: 571, SWZ: 572, MDG: 580, COM: 581, MUS: 590,
  MAR: 600, DZA: 615, TUN: 616, LBY: 620, SDN: 625, SDS: 626, IRN: 630, TUR: 640,
  IRQ: 645, EGY: 651, SYR: 652, LBN: 660, JOR: 663, ISR: 666, SAU: 670, YEM: 678,
  KWT: 690, BHR: 692, QAT: 694, ARE: 696, OMN: 698,
  AFG: 700, TKM: 701, TJK: 702, KGZ: 703, UZB: 704, KAZ: 705, CHN: 710, MNG: 712,
  TWN: 713, PRK: 731, KOR: 732, JPN: 740, IND: 750, BTN: 760, PAK: 770, BGD: 771,
  MMR: 775, LKA: 780, MDV: 781, NPL: 790, THA: 800, KHM: 811, LAO: 812, VNM: 816,
  MYS: 820, SGP: 830, BRN: 835, PHL: 840, IDN: 850, TLS: 860,
  AUS: 900, PNG: 910, NZL: 920, SLB: 940, FJI: 950,
};

// Known clashes between this table and the shared power-id convention.
const CONVENTION_NOTES = {
  DEU: 'Shared convention uses gw-255 for Germany; the CShapes 2.1 record alive at 2019-12-31 is gwcode 260 "German Federal Republic". Id kept as gw-260 from the source; author to decide whether Germany should be gw-255 across frames.',
};

const ensureDir = d => fs.mkdirSync(d, { recursive: true });
function unzip(zip, dir) {
  ensureDir(dir);
  execFileSync('unzip', ['-oq', zip, '-d', dir]);
  return dir;
}
const findFile = (dir, ext) => {
  const f = fs.readdirSync(dir).find(n => n.toLowerCase().endsWith(ext));
  if (!f) throw new Error(`No ${ext} in ${dir}`);
  return path.join(dir, f);
};
async function readGeo(shp, extra = '', outOpts = '') {
  const out = await mapshaper.applyCommands(`-i "${shp}" encoding=utf8 ${extra} -o out.json format=geojson ${outOpts}`);
  return JSON.parse(out['out.json']);
}
async function readTable(shp) {
  const out = await mapshaper.applyCommands(`-i "${shp}" encoding=utf8 -o out.json format=json`);
  return JSON.parse(out['out.json']);
}
// Winding-independent area: fold each polygon's spherical area to the smaller side.
const km2 = g => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return polys.reduce((sum, coordinates) => {
    const a = d3.geoArea({ type: 'Polygon', coordinates });
    return sum + Math.min(a, 4 * Math.PI - a);
  }, 0) * 6371.0088 ** 2;
};
const rel = p => path.relative(ROOT, p).split(path.sep).join('/');

async function main() {
  const muShp = findFile(unzip(MU_ZIP, path.join(WORK, 'ne-map-units')), '.shp');
  const tinyShp = findFile(unzip(TINY_ZIP, path.join(WORK, 'ne-tiny')), '.shp');
  const csShp = findFile(unzip(CS_ZIP, path.join(WORK, 'cshapes')), '.shp');
  const version = fs.readFileSync(muShp.replace(/\.shp$/, '.VERSION.txt'), 'utf8').trim();
  if (version !== '5.1.1') throw new Error(`Expected Natural Earth 5.1.1, got ${version}`);

  // --- raw map-unit records (attributes + unsimplified geometry for areas)
  const raw = (await readGeo(muShp)).features;
  const tiny = await readTable(tinyShp);
  const cshapes = await readTable(csShp);
  const csAlive = new Map(cshapes
    .filter(r => r.gwsdate.slice(0, 10) <= CS_CHECK_DATE && r.gwedate.slice(0, 10) >= CS_CHECK_DATE)
    .map(r => [r.gwcode, r]));

  // --- dissolved, simplified geometry (as world.topo.json)
  const dissolved = (await readGeo(muShp,
    `-filter 'ADM0_A3 != "ATA"' -dissolve2 ADM0_A3 -simplify ${SIMPLIFY} keep-shapes -clean`, `precision=${PRECISION}`)).features;
  const geomByAdm0 = new Map(dissolved.map(f => [f.properties.ADM0_A3, f.geometry]));

  const byAdm0 = new Map();
  for (const f of raw) {
    const p = f.properties;
    if (p.ADM0_A3 === 'ATA') continue;
    if (!byAdm0.has(p.ADM0_A3)) byAdm0.set(p.ADM0_A3, []);
    byAdm0.get(p.ADM0_A3).push({ p, area: km2(f.geometry) });
  }

  const items = [];
  const item = (type, id, name, note) => items.push({ type, ...(id ? { id } : {}), ...(name ? { name } : {}), note });

  // --- sovereign home units: ADMIN === SOVEREIGNT within the same SOV_A3
  const homeAdm0BySov = new Map();
  for (const [adm0, recs] of byAdm0) {
    for (const { p } of recs) if (p.ADMIN === p.SOVEREIGNT) homeAdm0BySov.set(p.SOV_A3, adm0);
  }
  const idOf = adm0 => GW_BY_ADM0[adm0] != null ? `gw-${GW_BY_ADM0[adm0]}` : `ne-${adm0}`;

  // verify the continuity table against CShapes
  for (const [adm0, gw] of Object.entries(GW_BY_ADM0)) {
    if (!byAdm0.has(adm0)) throw new Error(`GW table row ${adm0} not in Natural Earth`);
    if (!csAlive.has(gw)) throw new Error(`GW ${gw} (${adm0}) not alive in CShapes at ${CS_CHECK_DATE}`);
  }

  const features = [];
  const adminCount = new Map(); // power id -> administered units
  const smallIds = new Set();

  for (const [adm0, recs] of [...byAdm0].sort(([a], [b]) => a.localeCompare(b))) {
    const geometry = geomByAdm0.get(adm0);
    if (!geometry) { item('coverage-gap', `ne-${adm0}`, recs[0].p.ADMIN, `No geometry left after dissolve/simplify for ADM0_A3 ${adm0}.`); continue; }
    // Representative record: the unit whose GU_A3 equals ADM0_A3, else the largest HOMEPART=1 unit, else the largest.
    const sorted = recs.slice().sort((a, b) => b.area - a.area);
    const rep = recs.find(r => r.p.GU_A3 === adm0)
      || sorted.find(r => r.p.HOMEPART === 1) || sorted[0];
    const p = rep.p;
    const types = [...new Set(recs.map(r => r.p.TYPE))];
    const totalArea = recs.reduce((s, r) => s + r.area, 0);
    const isHome = p.ADMIN === p.SOVEREIGNT;
    const sovHome = homeAdm0BySov.get(p.SOV_A3);
    const sovPower = sovHome ? idOf(sovHome) : null;
    const id = isHome ? idOf(adm0) : `ne-${adm0}`;
    const review = [];
    let status, administeringPower = null;
    let statusLabel = `Natural Earth TYPE: ${p.TYPE}`;
    if (types.length > 1) statusLabel += ` (map-unit TYPEs: ${types.join(', ')})`;

    const T = p.TYPE;
    if ((T === 'Sovereign country' || T === 'Country') && isHome) {
      status = 'independent';
    } else if (T === 'Country' && !isHome) {
      // Constituent country / crown dependency / S.A.R.: do not decide.
      status = 'unknown';
      administeringPower = sovPower;
      statusLabel += ` · SOVEREIGNT ${p.SOVEREIGNT}`;
      const note = `Natural Earth TYPE "Country" but SOVEREIGNT is ${p.SOVEREIGNT} (NOTE_ADM0 "${p.NOTE_ADM0}"${p.NOTE_BRK ? `, NOTE_BRK "${p.NOTE_BRK}"` : ''}). Shown as "Status unverified" with administeringPower ${sovPower}. Author to decide: independent, dependency, or part of ${p.SOVEREIGNT}.`;
      item('status-inference', id, p.ADMIN, note);
      review.push('TYPE Country under another sovereign: status left unknown');
    } else if (T === 'Dependency') {
      status = 'dependency';
      administeringPower = sovPower;
      if (/Assoc/i.test(`${p.NOTE_ADM0} ${p.NOTE_BRK}`)) {
        item('other', id, p.ADMIN, `Natural Earth TYPE Dependency with note "${p.NOTE_ADM0}" (free association). Shown as a dependency of ${p.SOVEREIGNT}; author to decide.`);
        review.push('Associated state per NE note');
      }
    } else if (T === 'Disputed' || T === 'Indeterminate' || T === 'Lease') {
      status = T.toLowerCase();
      administeringPower = isHome ? null : sovPower;
      const note = `Natural Earth TYPE ${T}; SOVEREIGNT ${p.SOVEREIGNT}; NOTE_ADM0 "${p.NOTE_ADM0}"${p.NOTE_BRK ? `; NOTE_BRK "${p.NOTE_BRK}"` : ''}. Status kept as "${status}"${administeringPower ? `, administeringPower ${administeringPower} from SOVEREIGNT` : ', administeringPower null'}. NE draws de facto boundaries.`;
      item(T === 'Lease' ? 'other' : 'disputed-boundary', id, p.ADMIN, note);
      review.push(`NE TYPE ${T}`);
    } else if ((T === 'Geo unit' || T === 'Sovereignty') && isHome) {
      status = 'independent';
      item('status-inference', id, p.ADMIN, `All/representative map units are TYPE "${T}" (no admin-level TYPE in map_units). Status "independent" inferred because ADMIN equals SOVEREIGNT (${p.SOVEREIGNT}).`);
    } else if (T === 'Geo unit' && !isHome && /^(Auz|U\.K|Fr|N\.Z|Neth|Den|U\.S\.A)\./.test(p.NOTE_ADM0)) {
      status = 'dependency';
      administeringPower = sovPower;
      item('status-inference', id, p.ADMIN, `Map units are TYPE "Geo unit" with SOVEREIGNT ${p.SOVEREIGNT} and NOTE_ADM0 "${p.NOTE_ADM0}". Status "dependency" inferred; author to confirm.`);
      review.push('Status inferred from SOVEREIGNT');
    } else {
      status = 'unknown';
      statusLabel += ` · SOVEREIGNT ${p.SOVEREIGNT}`;
      item('disputed-boundary', id, p.ADMIN, `No status rule applies: TYPE "${T}", ADMIN "${p.ADMIN}", SOVEREIGNT "${p.SOVEREIGNT}", NOTE_ADM0 "${p.NOTE_ADM0}". Left as unknown with administeringPower null; author to decide.`);
      review.push('No status rule: left unknown');
    }

    // Parts merged by the ADM0 dissolve that NE types differently or notes separately.
    if (recs.length > 1) {
      const parts = recs.filter(r => r !== rep);
      // Flag parts NE types differently, or non-home parts of a unit that has a home part.
      const flagged = parts.filter(r => r.p.TYPE !== 'Geo unit' || (r.p.HOMEPART !== 1 && p.HOMEPART === 1));
      if (p.HOMEPART !== 1) {
        item('other', id, p.ADMIN, `Unit is the dissolve of ${recs.length} NE map units with no home part: ${recs.map(r => `${r.p.GU_A3} "${r.p.GEOUNIT}" (${r.p.TYPE}, ${Math.round(r.area).toLocaleString('en')} km²)`).join('; ')}. Shown as one unit; author to decide whether to split.`);
      }
      for (const r of flagged) {
        const q = r.p;
        item(q.TYPE === 'Disputed' ? 'disputed-boundary' : 'other', id, `${q.GEOUNIT} (in ${p.ADMIN})`,
          `Map unit GU_A3 ${q.GU_A3} "${q.GEOUNIT}" (TYPE ${q.TYPE}${q.NOTE_ADM0 ? `, NOTE_ADM0 "${q.NOTE_ADM0}"` : ''}${q.NOTE_BRK ? `, NOTE_BRK "${q.NOTE_BRK}"` : ''}, ${Math.round(r.area).toLocaleString('en')} km²) is merged into ${p.ADMIN} by the dissolve on ADM0_A3, so it has no separate polygon, colour or picker entry. Author to decide whether it should be its own unit.`);
      }
      if (flagged.length) review.push(`Includes ${flagged.map(r => r.p.GEOUNIT).join(', ')}`);
    }

    // Continuity mapping item
    if (isHome) {
      const gw = GW_BY_ADM0[adm0];
      if (gw != null) {
        const cs = csAlive.get(gw);
        item('continuity-mapping', id, p.ADMIN, `ADM0_A3 ${adm0} "${p.ADMIN}" -> gw-${gw}; CShapes 2.1 record alive at ${CS_CHECK_DATE}: "${cs.cntry_name}" (${cs.gwsdate.slice(0, 10)}→${cs.gwedate.slice(0, 10)}, status ${cs.status}).${CONVENTION_NOTES[adm0] ? ' ' + CONVENTION_NOTES[adm0] : ''}`);
        if (CONVENTION_NOTES[adm0]) review.push('Power-id convention clash');
      } else {
        item('continuity-mapping', id, p.ADMIN, `ADM0_A3 ${adm0} "${p.ADMIN}" has no CShapes 2.1 record at ${CS_CHECK_DATE}, so no GW code is assigned; id is ne-${adm0}. Author to decide whether to assign a GW code.`);
      }
    } else if (administeringPower) {
      item('continuity-mapping', id, p.ADMIN, `administeringPower ${administeringPower} read from SOV_A3 ${p.SOV_A3} / SOVEREIGNT "${p.SOVEREIGNT}" via its home unit ${sovHome}.`);
    }

    // NE tiny-countries points mark the whole ADM0 only when they are not a Geo subunit point.
    const tinyHit = tiny.find(t => t.ADM0_A3 === adm0 && t.TYPE !== 'Geo subunit' && (t.GU_A3 === adm0 || recs.length === 1));
    const small = Boolean(tinyHit) || totalArea < SMALL_KM2;
    if (small) smallIds.add(id);

    const label = Number.isFinite(p.LABEL_X) && Number.isFinite(p.LABEL_Y) ? [p.LABEL_X, p.LABEL_Y] : undefined;
    if (!label) item('other', id, p.ADMIN, 'No LABEL_X/LABEL_Y; label falls back to centroid.');

    const props = {
      id,
      name: p.ADMIN,
      status,
      statusLabel,
      administeringPower,
      ...(label ? { label } : {}),
      geomKey: `ne511:${adm0}`,
      sourceRecord: `Natural Earth 5.1.1 · admin-0 map units · ADM0_A3 ${adm0} · ${recs.length} map unit${recs.length > 1 ? 's' : ''} (${recs.map(r => r.p.GU_A3).join(', ')}) · TYPE ${types.join('/')} · SOVEREIGNT ${p.SOVEREIGNT} (${p.SOV_A3})`,
      ...(small ? { small: true } : {}),
      ...(review.length ? { review } : {}),
    };
    if (administeringPower) adminCount.set(administeringPower, (adminCount.get(administeringPower) || 0) + 1);
    features.push({ type: 'Feature', properties: props, geometry });
  }

  // homeOf + powers
  const powers = [];
  for (const [pid, n] of [...adminCount].sort()) {
    const home = features.find(f => f.properties.id === pid);
    if (!home) { item('other', pid, null, `Power ${pid} administers ${n} units but has no home polygon.`); continue; }
    home.properties.homeOf = pid;
    powers.push({ id: pid, name: home.properties.name });
  }
  powers.sort((a, b) => a.name.localeCompare(b.name));

  // Small territories and tiny-country points
  for (const f of features) if (f.properties.small) {
    const t = tiny.find(t => t.ADM0_A3 === f.properties.geomKey.slice(6));
    item('small-territory', f.properties.id, f.properties.name, `Small unit${t ? ' (also in ne_50m_admin_0_tiny_countries)' : ` (< ${SMALL_KM2} km²)`}; shown as a dot in world view.`);
  }
  const polyAdm0 = new Set(features.map(f => f.properties.geomKey.slice(6)));
  const polyGu = new Set(raw.map(f => f.properties.GU_A3));
  for (const t of tiny) {
    if (!polyAdm0.has(t.ADM0_A3)) {
      item('coverage-gap', `ne-${t.ADM0_A3}`, t.ADMIN, `Only a point in ne_50m_admin_0_tiny_countries (TYPE ${t.TYPE}, SOVEREIGNT ${t.SOVEREIGNT}, NOTE_ADM0 "${t.NOTE_ADM0 ?? ''}"); no polygon in map_units, so it is NOT in this frame (frame files hold polygons only). Author to decide how to show it.`);
    } else if (t.TYPE === 'Geo subunit' || (t.GU_A3 !== t.ADM0_A3 && polyGu.has(t.GU_A3) && byAdm0.get(t.ADM0_A3).length > 1)) {
      const host = features.find(f => f.properties.geomKey === `ne511:${t.ADM0_A3}`).properties;
      item('small-territory', host.id, `${t.TYPE === 'Geo subunit' ? t.SUBUNIT : t.GEOUNIT} (in ${t.ADMIN})`, `Tiny-countries point ${t.TYPE === 'Geo subunit' ? `SU_A3 ${t.SU_A3} "${t.SUBUNIT}"` : `GU_A3 ${t.GU_A3} "${t.GEOUNIT}"`} (TYPE ${t.TYPE}) lies inside the ${t.ADMIN} unit, so it gets no dot or picker entry of its own.`);
    }
  }
  // Audit fix: NE LABEL_X/Y points that lie well outside their own polygon (planar test, nearest vertex > 0.3°).
  const inRing = ([x, y], ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (const f of features) {
    const pt = f.properties.label; if (!pt) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    if (polys.some(poly => inRing(pt, poly[0]) && !poly.slice(1).some(h => inRing(pt, h)))) continue;
    let d = Infinity; for (const poly of polys) for (const [x, y] of poly[0]) d = Math.min(d, Math.hypot(x - pt[0], y - pt[1]));
    if (d > 0.3) item('other', f.properties.id, f.properties.name, `Natural Earth label point LABEL_X/LABEL_Y [${pt.join(', ')}] lies outside this unit's polygon (nearest vertex ≈${d.toFixed(1)}°), so its label/dot floats off the shape. Value kept as in the source.`);
  }
  item('coverage-gap', null, 'Antarctica', 'ADM0_A3 ATA (TYPE Indeterminate) dropped, as in Code/data/world.topo.json.');
  for (const [gw, r] of csAlive) {
    if (!Object.values(GW_BY_ADM0).includes(gw)) {
      item('continuity-mapping', `gw-${gw}`, r.cntry_name, `CShapes 2.1 has gwcode ${gw} "${r.cntry_name}" (status ${r.status}, ruledby ${r.ruledby}) at ${CS_CHECK_DATE}, but this frame uses Natural Earth ids (ne-…) for non-sovereign units. If CShapes frames (1914–1991) use gw-${gw} for the same territory, crossfades will treat them as different units; author to decide on an id.`);
    }
  }

  item('other', null, null, 'The project plan (documentation/PROJECT_PLAN.md) defines Present as "the remaining Non-Self-Governing Territories (United Nations)". The author\'s confirmed territory list is NOT in the repo yet, so this frame shows Natural Earth 5.1.1 sovereignty types only (TYPE / SOVEREIGNT). Dependencies here are NOT the UN list; no UN data has been used.');
  item('other', null, null, 'snapshotDate "2022" is the Natural Earth 5.1.1 release year, not an as-of date stated per feature; Natural Earth gives no per-feature validity dates, so "change-within-year" cannot be checked.');
  item('other', null, null, 'Natural Earth draws de facto boundaries from its default point of view (ADM0_A3); other worldviews (ADM0_A3_XX fields) are not used.');

  // Output
  const byStatus = {};
  for (const f of features) byStatus[f.properties.status] = (byStatus[f.properties.status] || 0) + 1;
  const source = {
    label: 'Natural Earth 5.1.1 admin-0 map units',
    url: 'https://www.naturalearthdata.com/',
    license: 'Public domain',
    licenseUrl: 'https://www.naturalearthdata.com/about/terms-of-use/',
    file: rel(MU_ZIP),
    version: '5.1.1',
  };
  const fc = {
    type: 'FeatureCollection',
    snapshotDate: '2022',
    // Shown in the UI instead of a bare "2022", which would read as an as-of date (audit fix).
    snapshotLabel: 'Natural Earth 5.1.1 · release 2022 · no as-of date',
    snapshotPrecision: 'year',
    review: true,
    source,
    powers,
    coverage: {
      note: `Natural Earth 5.1.1 50m admin-0 map units dissolved by ADM0_A3 (${features.length} units, Antarctica dropped, simplify ${SIMPLIFY}). Status from NE TYPE only; this is not the UN Non-Self-Governing Territories list. Map units merged into a larger ADM0 (e.g. overseas parts) have no own polygon; Gibraltar and other point-only units are missing. Sovereign ids gw-<code> via an explicit table cross-checked with CShapes 2.1 at ${CS_CHECK_DATE}; others ne-<ADM0_A3>.`,
    },
    features,
  };
  ensureDir(path.dirname(REVIEW));
  const text = JSON.stringify(fc);
  fs.writeFileSync(OUT, text);

  const typeOrder = ['coverage-gap', 'disputed-boundary', 'status-inference', 'small-territory', 'continuity-mapping', 'cross-period-name', 'change-within-year', 'other'];
  items.sort((a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type));
  const itemCounts = {};
  for (const i of items) itemCounts[i.type] = (itemCounts[i.type] || 0) + 1;
  const reviewDoc = {
    year: 'Present', snapshotDate: '2022', source, frameFile: rel(OUT),
    counts: { features: features.length, byStatus, reviewItems: itemCounts },
    items,
  };
  fs.writeFileSync(REVIEW, JSON.stringify(reviewDoc, null, 2) + '\n');
  console.log(`Wrote ${rel(OUT)} (${(text.length / 1024).toFixed(0)} KB, ${features.length} features)`);
  console.log(`Wrote ${rel(REVIEW)} (${items.length} items)`, itemCounts, byStatus);
}

main().catch(e => { console.error(e); process.exit(1); });
