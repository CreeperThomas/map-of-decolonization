#!/usr/bin/env node
// Build the Act I CShapes 2.1 source-review frames and their review checklists.
//
//   cd Code && node tools/act1/build-cshapes.mjs            # build 1914 1923 1945 1950 1975 1991,
//                                                           # annotate 1960, write review JSONs, validate
//   node tools/act1/build-cshapes.mjs --years 1914,1950     # subset
//   node tools/act1/build-cshapes.mjs --check               # only reproduce/compare the 1960 baseline
//   node tools/act1/build-cshapes.mjs --validate            # only validate existing outputs
//
// Source (read-only): MapRefer/map-sources/cshapes/CShapes-2.1.zip, read straight from the zip.
// Cross-check for coverage gaps: MapRefer/map-sources/natural-earth-50m/*.zip (Natural Earth 5.1.1).
//
// Method (reproduces Code/data/act1/1960-cshapes-review.geojson exactly, verified by --check):
//   * snapshot D = <year>-12-31; a record is in the frame when gwsdate <= D <= gwedate (both
//     inclusive; CShapes country-periods end on the day before the next one starts).
//   * geometry = the raw shapefile rings, NO simplification, coordinates rounded to 6 decimals,
//     rings reversed to RFC 7946 winding (exterior counter-clockwise). Holes are attached to the
//     first exterior ring that contains them (first vertex not on the boundary decides); a "hole"
//     ring contained by no exterior becomes its own polygon. One polygon -> Polygon, else MultiPolygon.
//   * label = [caplong, caplat] as float32, written with 6 significant digits.
//   * id gw-<gwcode>; name = cntry_name; status = status field; administeringPower = gw-<ruledby>
//     when ruledby != gwcode (the 1960 baseline omits the key for independent units; new frames
//     write null); powers = every ruler in the frame, named by that frame's cntry_name, sorted by name.
// Added on every frame (and added, without touching any other value, to the 1960 baseline):
//   geomKey "cshapes:<gwcode>:<gwsdate>", sourceRecord, homeOf, small (area field < 10,000 km²),
//   root snapshotPrecision, source.file/version, coverage.note.
// Nothing is renamed, re-dated or re-assigned. Everything that needs a judgement goes to
// Code/data/act1/review/<year>.json for the author.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');
const mapshaper = require('mapshaper');
const polygonClipping = require('polygon-clipping');
const { geoArea } = await import('d3-geo');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(HERE, '../..');
const ROOT = path.resolve(CODE, '..');
const OUT_DIR = path.join(CODE, 'data/act1');
const REVIEW_DIR = path.join(OUT_DIR, 'review');
const CSHAPES_ZIP = 'MapRefer/map-sources/cshapes/CShapes-2.1.zip';
const NE_UNITS_ZIP = 'MapRefer/map-sources/natural-earth-50m/ne_50m_admin_0_map_units.zip';
const NE_TINY_ZIP = 'MapRefer/map-sources/natural-earth-50m/ne_50m_admin_0_tiny_countries.zip';

const BASELINE_YEAR = '1960';
const ALL_YEARS = ['1914', '1923', '1945', '1950', '1960', '1975', '1991'];
const SMALL_KM2 = 10000;          // CShapes' own coding threshold for territorial change (codebook 2.0, §3)
const COVERAGE_MIN = 0.5;         // NE units less than half covered are listed
const UNCOVERED_KM2 = 20000;      // large uncovered remainder inside a mostly-covered NE unit
const OVERLAP_KM2 = 1;            // overlaps smaller than this are treated as border noise
const NEAR_DEG = 0.5;             // coverage check: a same-named CShapes unit whose bbox is this close to a small NE unit counts as a geometry mismatch
const NEAR_MAX_KM2 = 20000;       // …only for NE units smaller than this
const EARTH_R = 6371.0088;
// Present-day NE units not typed Disputed/Indeterminate by NE but worth a look in every frame (judgement of the
// build script, listed as such in the review items).
const NE_WATCH = ['GAZ', 'WEB', 'CYN', 'SOL', 'TWN'];

const SOURCE = {
  label: 'CShapes 2.1 (GW)',
  url: 'https://icr.ethz.ch/data/cshapes/beta.html',
  license: 'CC BY-NC-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  file: CSHAPES_ZIP,
  version: '2.1',
};
const COVERAGE_NOTE = 'CShapes 2.1 maps independent states and the dependencies it codes, with one record per ' +
  'country-period. Many small dependencies (mostly islands) and Antarctica have no record and are left unmapped. ' +
  'See the review checklist for land not covered in this frame.';

// ---------------------------------------------------------------- args
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const YEARS = (opt('--years') || ALL_YEARS.join(',')).split(',').map(s => s.trim()).filter(Boolean);
for (const y of YEARS) if (!ALL_YEARS.includes(y)) throw new Error(`Unsupported year ${y}`);

// ---------------------------------------------------------------- readers
function zipFiles(rel) {
  const zip = new AdmZip(path.join(ROOT, rel));
  const out = {};
  for (const e of zip.getEntries()) out[path.extname(e.entryName).slice(1).toLowerCase()] = e.getData();
  return out;
}

// Minimal ESRI shapefile polygon reader (shape type 5); returns raw rings per record.
function readShpRings(buf) {
  const recs = [];
  let off = 100;
  while (off < buf.length) {
    const len = buf.readInt32BE(off + 4) * 2;
    const c = off + 8;
    const type = buf.readInt32LE(c);
    if (type === 5) {
      const np = buf.readInt32LE(c + 36), npt = buf.readInt32LE(c + 40);
      const parts = [];
      for (let i = 0; i < np; i++) parts.push(buf.readInt32LE(c + 44 + 4 * i));
      const p0 = c + 44 + 4 * np;
      const pts = [];
      for (let i = 0; i < npt; i++) pts.push([buf.readDoubleLE(p0 + 16 * i), buf.readDoubleLE(p0 + 16 * i + 8)]);
      recs.push(parts.map((s, i) => pts.slice(s, i + 1 < np ? parts[i + 1] : npt)));
    } else if (type === 0) recs.push(null);
    else throw new Error(`Unexpected shape type ${type}`);
    off = c + len;
  }
  return recs;
}

async function ms(cmd, files) {
  const out = await mapshaper.applyCommands(cmd, files);
  const key = Object.keys(out)[0];
  return JSON.parse(out[key].toString());
}

// ---------------------------------------------------------------- geometry helpers
const r6 = x => Math.round(x * 1e6) / 1e6;
const signedArea = r => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; };
const onSeg = (p, a, b) => {
  const cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  return cr === 0 && Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) &&
    Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
};
function ringContains(r, pt) { // 1 inside, 0 on boundary, -1 outside
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (onSeg(pt, r[i], r[j])) return 0;
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c ? 1 : -1;
}
const containsSome = (r, h) => { for (const pt of h) { const c = ringContains(r, pt); if (c) return c > 0; } return false; };

function buildGeometry(rings) {
  const polys = [], holes = [];
  for (const r of rings) (signedArea(r) < 0 ? polys.push([r]) : holes.push(r)); // shapefile: exterior clockwise
  for (const h of holes) { const o = polys.find(p => containsSome(p[0], h)); if (o) o.push(h); else polys.push([h]); }
  const out = polys.map(p => p.map(r => r.map(q => [r6(q[0]), r6(q[1])]).reverse()));
  return out.length === 1 ? { type: 'Polygon', coordinates: out[0] } : { type: 'MultiPolygon', coordinates: out };
}
const polygonsOf = g => g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
function pointInGeometry(pt, g) {
  return polygonsOf(g).some(poly => ringContains(poly[0], pt) >= 0 && !poly.slice(1).some(h => ringContains(h, pt) > 0));
}
function bboxOf(g) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polygonsOf(g)) for (const [x, y] of poly[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
const bboxHit = (a, b, pad = 0) => a[0] - pad <= b[2] && b[0] - pad <= a[2] && a[1] - pad <= b[3] && b[1] - pad <= a[3];
// Spherical area in km² of polygon-clipping output or GeoJSON coordinates, independent of winding.
function km2(multi) {
  let s = 0;
  for (const poly of multi) {
    let a = geoArea({ type: 'Polygon', coordinates: poly });
    if (a > 2 * Math.PI) a = 4 * Math.PI - a;
    s += a;
  }
  return s * EARTH_R * EARTH_R;
}
function safeIntersectKm2(a, b) {
  try { return km2(polygonClipping.intersection(a, b)); } catch (e) { return NaN; }
}
const geomHash = g => crypto.createHash('sha1').update(JSON.stringify(g.coordinates)).digest('hex').slice(0, 12);

// ---------------------------------------------------------------- dates and records
const ymd = (y, m, d) => y * 10000 + m * 100 + d;
const iso = (y, m, d) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const f32label = x => Number(Math.fround(x).toPrecision(6));

function sourceRecordText(p) {
  return `CShapes 2.1 · gwcode ${p.gwcode} · ${p.sIso}→${p.eIso} · status ${p.status || '(blank)'} · ruledby ${p.ruledby}`;
}

async function loadCShapes() {
  const z = zipFiles(CSHAPES_ZIP);
  const rings = readShpRings(z.shp);
  const attrs = await ms('-i in.shp -o out.json format=json', { 'in.shp': z.shp, 'in.dbf': z.dbf, 'in.prj': z.prj });
  if (attrs.length !== rings.length) throw new Error('CShapes shp/dbf record count mismatch');
  const recs = attrs.map((a, i) => ({
    ...a, idx: i, rings: rings[i],
    s: ymd(a.gwsyear, a.gwsmonth, a.gwsday), e: ymd(a.gweyear, a.gwemonth, a.gweday),
    sIso: iso(a.gwsyear, a.gwsmonth, a.gwsday), eIso: iso(a.gweyear, a.gwemonth, a.gweday),
  }));
  // Analysis copy only (overlaps / coverage): topology-preserving simplification, never written to frames.
  const simp = await ms('-i in.shp -simplify 15% keep-shapes -o out.json format=geojson precision=0.00001',
    { 'in.shp': z.shp, 'in.dbf': z.dbf, 'in.prj': z.prj });
  simp.features.forEach((f, i) => { recs[i].simple = f.geometry; });
  return recs;
}

async function loadNE() {
  const u = zipFiles(NE_UNITS_ZIP);
  const units = await ms('-i in.shp -simplify 30% keep-shapes -o out.json format=geojson precision=0.00001',
    { 'in.shp': u.shp, 'in.dbf': u.dbf, 'in.prj': u.prj, 'in.cpg': u.cpg });
  const t = zipFiles(NE_TINY_ZIP);
  const tiny = await ms('-i in.shp -o out.json format=geojson', { 'in.shp': t.shp, 'in.dbf': t.dbf, 'in.prj': t.prj, 'in.cpg': t.cpg });
  const version = u.txt ? u.txt.toString().trim() : undefined;
  for (const f of units.features) { f.bbox = bboxOf(f.geometry); f.km2 = km2(polygonsOf(f.geometry)); }
  return { units: units.features, tiny: tiny.features, version };
}

// ---------------------------------------------------------------- frame
function frameRecords(recs, year) {
  const D = ymd(+year, 12, 31);
  const sel = recs.filter(r => r.s <= D && D <= r.e);
  const codes = new Set(sel.map(r => r.gwcode));
  if (codes.size !== sel.length) throw new Error(`${year}: duplicate gwcode in snapshot`);
  // Sensitivity of the inclusive date rule: records that start or end exactly on D.
  const onEdge = sel.filter(r => r.s === D || r.e === D);
  return { D, sel, onEdge };
}

function buildFrame(recs, year) {
  const { sel, onEdge } = frameRecords(recs, year);
  const byCode = new Map(sel.map(r => [r.gwcode, r]));
  const rulers = new Set(sel.filter(r => r.ruledby !== r.gwcode).map(r => r.ruledby));
  const powerName = code => byCode.get(code)?.cntry_name ??
    (code === 0 ? 'Unspecified (CShapes ruledby 0)' : `GW ${code} (no CShapes unit in this frame)`);
  const powers = [...rulers].map(code => ({ id: `gw-${code}`, name: powerName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const features = sel.map(r => {
    const props = {
      id: `gw-${r.gwcode}`,
      name: r.cntry_name,
      status: r.status || 'unknown',
      administeringPower: r.ruledby !== r.gwcode ? `gw-${r.ruledby}` : null,
    };
    if (rulers.has(r.gwcode)) props.homeOf = `gw-${r.gwcode}`;
    props.label = [f32label(r.caplong), f32label(r.caplat)];
    props.geomKey = `cshapes:${r.gwcode}:${r.sIso}`;
    props.sourceRecord = sourceRecordText(r);
    if (r.area < SMALL_KM2) props.small = true;
    return { type: 'Feature', properties: props, geometry: buildGeometry(r.rings), _rec: r };
  });
  const fc = {
    type: 'FeatureCollection', snapshotDate: `${year}-12-31`, snapshotPrecision: 'day', review: true,
    powers, source: { ...SOURCE }, coverage: { note: COVERAGE_NOTE }, features,
  };
  return { fc, onEdge, rulers, byCode };
}

const stripInternal = fc => ({ ...fc, features: fc.features.map(({ _rec, ...f }) => f) });

// ---------------------------------------------------------------- 1960 baseline
const PROTECTED_PROPS = ['id', 'name', 'status', 'administeringPower', 'label'];
function compareBaseline(base, gen) {
  const issues = [];
  const g = new Map(gen.features.map(f => [f.properties.id, f]));
  const b = new Map(base.features.map(f => [f.properties.id, f]));
  for (const id of b.keys()) if (!g.has(id)) issues.push(`missing in reproduction: ${id}`);
  for (const id of g.keys()) if (!b.has(id)) issues.push(`extra in reproduction: ${id}`);
  for (const [id, bf] of b) {
    const gf = g.get(id); if (!gf) continue;
    for (const k of PROTECTED_PROPS) {
      const bv = bf.properties[k] ?? null, gv = gf.properties[k] ?? null;
      if (JSON.stringify(bv) !== JSON.stringify(gv)) issues.push(`${id} ${k}: baseline ${JSON.stringify(bv)} vs rebuilt ${JSON.stringify(gv)}`);
    }
    if (JSON.stringify(bf.geometry) !== JSON.stringify(gf.geometry)) issues.push(`${id} geometry differs`);
  }
  if (JSON.stringify(base.powers) !== JSON.stringify(gen.powers)) issues.push(`powers differ: ${JSON.stringify(base.powers)} vs ${JSON.stringify(gen.powers)}`);
  if (base.snapshotDate !== gen.snapshotDate) issues.push('snapshotDate differs');
  return issues;
}

// Value-level fingerprint of everything that must not change in the baseline.
function protectedFingerprint(fc) {
  return JSON.stringify({
    type: fc.type, snapshotDate: fc.snapshotDate, review: fc.review, powers: fc.powers,
    source: { label: fc.source.label, url: fc.source.url, license: fc.source.license, licenseUrl: fc.source.licenseUrl },
    features: fc.features.map(f => ({
      type: f.type, geometry: f.geometry,
      p: Object.fromEntries(PROTECTED_PROPS.filter(k => k in f.properties).map(k => [k, f.properties[k]])),
    })),
  });
}

function annotateBaseline(base, gen) {
  const g = new Map(gen.features.map(f => [f.properties.id, f.properties]));
  const { type, snapshotDate, features, source, ...rest } = base;
  const out = {
    type, snapshotDate, snapshotPrecision: 'day', ...rest,
    source: { ...source, file: SOURCE.file, version: SOURCE.version },
    coverage: { note: COVERAGE_NOTE },
    features: features.map(f => {
      const gp = g.get(f.properties.id);
      const props = { ...f.properties, geomKey: gp.geomKey };
      if (gp.homeOf) props.homeOf = gp.homeOf;
      props.sourceRecord = gp.sourceRecord;
      if (gp.small) props.small = true;
      return { ...f, properties: props };
    }),
  };
  // keep any root keys that were already present in the baseline in their original order
  return out;
}

// ---------------------------------------------------------------- review
function reviewFrame(year, frame, recs, ne, prevFrame) {
  const { fc, onEdge, rulers } = frame;
  const items = [];
  const add = item => items.push(item);
  const Y = +year;
  const feats = fc.features;
  const byId = new Map(feats.map(f => [f.properties.id, f]));
  const recsByCode = new Map();
  for (const r of recs) (recsByCode.get(r.gwcode) || recsByCode.set(r.gwcode, []).get(r.gwcode)).push(r);
  for (const list of recsByCode.values()) list.sort((a, b) => a.s - b.s);
  const recLine = r => `${r.sIso}→${r.eIso} ${r.status || '(blank status)'} ruledby ${r.ruledby}, area ${Math.round(r.area).toLocaleString('en')} km², capital ${r.capname}`;

  // -- method notes (codebook-derived, apply to every feature)
  add({ type: 'other', note: `Snapshot rule: a CShapes record is shown when gwsdate ≤ ${year}-12-31 ≤ gwedate (both inclusive). ` +
    (onEdge.length ? `Records starting or ending exactly on the snapshot day: ${onEdge.map(r => `gw-${r.gwcode} ${r.cntry_name} (${r.sIso}→${r.eIso})`).join('; ')}.`
      : 'No record starts or ends exactly on the snapshot day, so inclusive and exclusive rules give the same frame.') });
  add({ type: 'other', note: 'CShapes codebook 2.0 §3: only de jure changes are coded (treaty/declaration dates); changes below 10,000 km² are not coded; wartime changes reversed after the war are not coded; where borders were undefined or maps disagreed, CShapes backdated borders closest to the present ones. Borders in this frame may therefore look more modern than period maps.' });

  // -- change-within-year
  for (const [code, list] of recsByCode) {
    const touching = list.filter(r => r.gwsyear === Y || r.gweyear === Y);
    if (!touching.length) continue;
    const inYear = list.filter(r => r.s <= ymd(Y, 12, 31) && r.e >= ymd(Y, 1, 1));
    const shown = inYear.find(r => r.s <= ymd(Y, 12, 31) && ymd(Y, 12, 31) <= r.e);
    const diffs = [];
    for (let i = 1; i < inYear.length; i++) {
      const a = inYear[i - 1], b = inYear[i], d = [];
      if (a.status !== b.status) d.push(`status ${a.status || '(blank)'}→${b.status || '(blank)'}`);
      if (a.ruledby !== b.ruledby) d.push(`ruledby ${a.ruledby}→${b.ruledby}`);
      if (Math.abs(a.area - b.area) > 0.5) d.push(`area ${Math.round(a.area).toLocaleString('en')}→${Math.round(b.area).toLocaleString('en')} km²`);
      if (a.capname !== b.capname) d.push(`capital ${a.capname}→${b.capname}`);
      if (!d.length) d.push('no attribute or area change (geometry or other field)');
      diffs.push(`${b.sIso}: ${d.join(', ')}`);
    }
    const last = list[list.length - 1];
    // Audit fix: say "absent at the snapshot" whenever no record covers the snapshot day, also when a later
    // record for the same gwcode starts in a later year (e.g. gw-713 Taiwan, 1945 → 1949).
    const lastInYear = inYear[inYear.length - 1];
    const next = lastInYear && list.find(r => r.s > lastInYear.e);
    const ends = !shown && lastInYear && lastInYear.gweyear === Y
      ? ` Record ends ${lastInYear.eIso}; no CShapes record for this gwcode covers ${year}-12-31, so the unit is absent at the snapshot.` +
        (next ? ` The next record for this gwcode starts ${next.sIso}.` : ` There is no later CShapes record for this gwcode.`)
      : '';
    const starts = list[0].gwsyear === Y ? ` First CShapes record for this gwcode starts ${list[0].sIso}.` : '';
    add({
      type: 'change-within-year', id: `gw-${code}`, name: list[0].cntry_name,
      note: `Records in ${year}: ${inYear.map(recLine).join(' | ')}.` +
        (diffs.length ? ` Changes: ${diffs.join('; ')}.` : '') + starts + ends +
        (shown ? ` Snapshot ${year}-12-31 shows the ${shown.sIso}→${shown.eIso} record (${shown.status || 'blank status'}, ruledby ${shown.ruledby}).` : ''),
    });
  }

  // -- cross-period names
  for (const f of feats) {
    const p = f.properties, r = f._rec;
    if (/[()/]/.test(p.name)) {
      add({ type: 'cross-period-name', id: p.id, name: p.name,
        note: `CShapes puts aliases in brackets (codebook: "statename (aliases)") and uses this one name for gwcode ${r.gwcode} in every period. The string mixes names from different periods; the author decides which part applies on ${year}-12-31.` });
    }
    if (r.status !== 'independent') {
      const later = (recsByCode.get(r.gwcode) || []).find(x => x.s > r.e && x.status === 'independent');
      if (later) add({ type: 'cross-period-name', id: p.id, name: p.name,
        note: `Shown as ${r.status} ruled by gw-${r.ruledby}, but CShapes uses the same name for the later independent state (gwcode ${r.gwcode} independent from ${later.sIso}). The name may be the post-independence name; the period name is for the author to supply.` });
    }
  }
  const multiName = [...recsByCode.values()].filter(l => new Set(l.map(r => r.cntry_name)).size > 1).length;
  add({ type: 'cross-period-name', note: `CShapes 2.1 gives each gwcode a single cntry_name across all periods (${multiName} of ${recsByCode.size} gwcodes have more than one name). Names of independent states without a bracketed alias (${feats.filter(f => f._rec.status === 'independent' && !/[()/]/.test(f.properties.name)).length} units in this frame) were not checked against period usage.` });

  // -- disputed / occupied / overlaps
  for (const f of feats) {
    const p = f.properties, r = f._rec;
    if (r.status === 'occupied') add({ type: 'disputed-boundary', id: p.id, name: p.name,
      note: `Status "occupied", ruledby ${r.ruledby} (${fc.powers.find(x => x.id === p.administeringPower)?.name}). The map colours it as administered by the occupier. ruledby holds a single code, so a joint or contested occupation cannot be expressed. Record ${r.sIso}→${r.eIso}.` });
  }
  const bb = feats.map(f => bboxOf(f._rec.simple));
  for (let i = 0; i < feats.length; i++) for (let j = i + 1; j < feats.length; j++) {
    if (!bboxHit(bb[i], bb[j])) continue;
    const a = safeIntersectKm2(feats[i]._rec.simple.coordinates, feats[j]._rec.simple.coordinates);
    if (Number.isNaN(a)) add({ type: 'other', id: feats[i].properties.id, note: `Overlap test with ${feats[j].properties.id} failed (geometry error); check manually.` });
    else if (a > OVERLAP_KM2) add({ type: 'disputed-boundary', id: feats[i].properties.id, name: feats[i].properties.name,
      note: `Overlaps ${feats[j].properties.id} ${feats[j].properties.name} by about ${Math.round(a).toLocaleString('en')} km² in this snapshot (both records are valid on ${year}-12-31). On the map the later-drawn unit covers the other.` });
  }

  // -- small territories
  for (const f of feats) if (f.properties.small) add({ type: 'small-territory', id: f.properties.id, name: f.properties.name,
    note: `CShapes area ${Math.round(f._rec.area).toLocaleString('en')} km² (< ${SMALL_KM2.toLocaleString('en')} km²); marked small:true, shown as a dot at world scale.` });

  add({ type: 'other', note: `Small-unit rule for this frame: small:true when the CShapes area field is < ${SMALL_KM2.toLocaleString('en')} km² (CShapes' own coding threshold). Other sources use other thresholds (Cliopatria frames < 3,000 km²; Natural Earth Present < 2,500 km² or a tiny-countries point), so the same territory can switch between dot and polygon at a source change (e.g. Cyprus, Lebanon). Display choice for the author.` });

  // -- coverage gaps vs Natural Earth
  const cand = feats.map(f => ({ f, bbox: bboxOf(f._rec.simple), g: f._rec.simple.coordinates }));
  for (const u of ne.units) {
    const P = u.properties;
    let covered = 0; const by = [], share = [];
    for (const c of cand) {
      if (!bboxHit(u.bbox, c.bbox)) continue;
      const a = safeIntersectKm2(u.geometry.coordinates, c.g);
      if (a > 1) { covered += a; by.push(c.f.properties.id); share.push(`${c.f.properties.id} ${c.f.properties.name} ${Math.min(100, a / u.km2 * 100).toFixed(0)}%`); }
    }
    const watched = NE_WATCH.includes(P.GU_A3);
    if ((['Disputed', 'Indeterminate'].includes(P.TYPE) || watched) && share.length && P.GU_A3 !== 'ATA') add({ type: 'disputed-boundary', name: P.NAME, ref: `NE GU_A3 ${P.GU_A3}`,
      note: `${watched ? `Build-script watch list (NE type "${P.TYPE}", sovereign ${P.SOVEREIGNT}): ${P.NAME} is a present-day NE unit whose status is contested or unrecognised today.` : `Natural Earth classes ${P.NAME} as "${P.TYPE}" today (sovereign ${P.SOVEREIGNT}).`} In this frame it falls inside: ${share.join('; ')}. The present-day classification is only a pointer; the author decides how to show it on ${year}-12-31.` });
    const frac = Math.min(1, covered / u.km2);
    const label = `Natural Earth ${P.NAME} (${P.TYPE}, sovereign ${P.SOVEREIGNT}, GU_A3 ${P.GU_A3})`;
    // Audit fix: a small NE unit with a CShapes unit right next to it is a geometry mismatch, not a missing record.
    const nearby = frac < COVERAGE_MIN && P.GU_A3 !== 'ATA'
      ? cand.filter(c => bboxHit(u.bbox, bboxOf(c.f.geometry), NEAR_DEG) &&
        c.f.properties.name.toLowerCase().includes(String(P.NAME).toLowerCase().replace(/\.$/, ''))).map(c => `${c.f.properties.id} ${c.f.properties.name}`) : [];
    if (frac < COVERAGE_MIN) add({ type: 'coverage-gap', name: P.NAME, ref: `NE GU_A3 ${P.GU_A3}`,
      note: `${label}, ${Math.round(u.km2).toLocaleString('en')} km²: only ${(frac * 100).toFixed(0)}% inside CShapes units of this frame${by.length ? ` (${by.join(', ')})` : ''}. ${P.GU_A3 === 'ATA' ? 'Antarctica is outside CShapes and is also dropped from the base map.'
        : nearby.length && u.km2 < NEAR_MAX_KM2 ? `Probably a geometry mismatch, not a missing record: CShapes unit(s) ${nearby.join('; ')} with the same name lie within ~${NEAR_DEG}° of it but the two datasets' polygons do not intersect at this scale.`
        : 'No CShapes record covers it on this date.'}` });
    else if (u.km2 - covered > UNCOVERED_KM2) add({ type: 'coverage-gap', name: P.NAME, ref: `NE GU_A3 ${P.GU_A3}`,
      note: `${label}: about ${Math.round(u.km2 - covered).toLocaleString('en')} km² (${((1 - frac) * 100).toFixed(1)}%) not inside any CShapes unit of this frame (covered by ${by.join(', ')}). ${1 - frac < 0.03 ? 'Small share: probably coastline or island detail that differs between the two datasets.' : 'Large share: possibly land with no CShapes record on this date.'}` });
  }
  const missingTiny = [];
  for (const t of ne.tiny) {
    const pt = t.geometry.coordinates;
    const hit = feats.some(f => pointInGeometry(pt, f.geometry));
    if (!hit) {
      const near = feats.some(f => bboxHit(bboxOf(f.geometry), [pt[0], pt[1], pt[0], pt[1]], 0.15) &&
        polygonsOf(f.geometry).some(poly => poly[0].some(([x, y]) => Math.hypot(x - pt[0], y - pt[1]) < 0.15)));
      if (!near) missingTiny.push(`${t.properties.NAME} (${t.properties.SOVEREIGNT})`);
    }
  }
  if (missingTiny.length) add({ type: 'coverage-gap', note: `CShapes omits many small dependencies. ${missingTiny.length} of ${ne.tiny.length} Natural Earth tiny-country points are not inside or within ~0.15° of any unit in this frame: ${missingTiny.join('; ')}. Today's names and sovereigns from Natural Earth are listed only to identify the place, not as ${year} status.` });

  // -- derived values
  const homes = feats.filter(f => f.properties.homeOf);
  add({ type: 'status-inference', note: `homeOf is derived by rule: a unit gets homeOf when its gwcode is the ruledby of another unit in this frame. ${homes.map(f => `${f.properties.id} ${f.properties.name}`).join('; ') || 'none'}. Metropolitan extent (e.g. whether overseas départements count as home) is not decided here.` });
  for (const code of rulers) {
    if (!frame.byCode.has(code)) add({ type: 'continuity-mapping', id: `gw-${code}`, name: fc.powers.find(p => p.id === `gw-${code}`)?.name,
      note: `ruledby ${code} has no CShapes unit in this frame (${feats.filter(f => f._rec.ruledby === code && f._rec.gwcode !== code).map(f => f.properties.name).join(', ')}). ${code === 0 ? 'ruledby 0 is not a Gleditsch-Ward state code and is not defined in the CShapes codebook. ' : ''}The power id gw-${code}, its name "${fc.powers.find(p => p.id === `gw-${code}`)?.name}" and its colour in act1-frames.json are placeholders written by the build script and the frontend, not source values; the author decides how to name and colour it. It has no homeland unit in this frame.` });
  }
  for (const f of feats) {
    if (f._rec.status === '' || !f._rec.status) add({ type: 'status-inference', id: f.properties.id, name: f.properties.name, note: 'CShapes status field is blank; written as "unknown".' });
    if (!pointInGeometry(f.properties.label, f.geometry)) add({ type: 'other', id: f.properties.id, name: f.properties.name,
      note: `Label anchor (CShapes capital ${f._rec.capname}, ${f.properties.label.join(', ')}) lies outside this unit's polygon in this snapshot; the label may float off the shape.` });
  }
  const powerList = fc.powers.map(p => `${p.id} ${p.name}`).join('; ');
  add({ type: 'other', note: `Powers in this frame (GW codes straight from ruledby, names = that frame's cntry_name): ${powerList}. The same id keeps the same colour across frames; successor states with new GW codes (e.g. gw-255 vs gw-260) get different colours unless the author maps them.` });

  // -- transitions vs previous frame (for the frontend crossfade)
  let transitions;
  if (prevFrame) {
    const prev = new Map(prevFrame.fc.features.map(f => [f.properties.id, f]));
    const prevHash = new Map(prevFrame.fc.features.map(f => [f.properties.id, geomHash(f.geometry)]));
    const sameKey = [], sameGeom = [], changed = [], added = [], removed = [];
    for (const f of feats) {
      const p = prev.get(f.properties.id);
      if (!p) { added.push(f.properties.id); continue; }
      if (p.properties.geomKey === f.properties.geomKey) sameKey.push(f.properties.id);
      else if (prevHash.get(f.properties.id) === geomHash(f.geometry)) sameGeom.push(f.properties.id);
      else changed.push(f.properties.id);
    }
    for (const id of prev.keys()) if (!byId.has(id)) removed.push(id);
    for (const id of removed) {
      const pf = prev.get(id), pg = pf._rec.simple, pb = bboxOf(pg);
      const total = km2(polygonsOf(pg));
      const into = feats.filter(f => bboxHit(pb, bboxOf(f._rec.simple)))
        .map(f => [f, safeIntersectKm2(pg.coordinates, f._rec.simple.coordinates)])
        .filter(([, a]) => a > Math.max(OVERLAP_KM2, total * 0.01))
        .map(([f, a]) => `${f.properties.id} ${f.properties.name} ${Math.min(100, a / total * 100).toFixed(0)}%`);
      add({ type: 'other', id, name: pf.properties.name,
        note: `In the ${prevFrame.year} frame (${pf.properties.status}${pf.properties.administeringPower ? `, ${pf.properties.administeringPower}` : ''}) but has no CShapes record on ${year}-12-31. Its ${prevFrame.year} area now lies in: ${into.join('; ') || 'no unit (uncovered)'}. Check the transition and whether the merge/split matches the author's reading.` });
    }
    transitions = { from: prevFrame.year, sameGeomKey: sameKey.length, sameGeometryNewRecord: sameGeom, geometryChanged: changed, added, removed };
  }

  const byStatus = {};
  for (const f of feats) byStatus[f.properties.status] = (byStatus[f.properties.status] || 0) + 1;
  const counts = { features: feats.length, byStatus, small: feats.filter(f => f.properties.small).length, powers: fc.powers.length };
  const byType = {};
  for (const it of items) byType[it.type] = (byType[it.type] || 0) + 1;
  return {
    year, snapshotDate: fc.snapshotDate, frameFile: `Code/data/act1/${year}-cshapes-review.geojson`,
    source: { label: SOURCE.label, file: SOURCE.file, version: SOURCE.version, url: SOURCE.url, license: SOURCE.license, licenseUrl: SOURCE.licenseUrl,
      crossCheck: `Natural Earth ${ne.version || ''} 50m admin-0 map units and tiny countries (${NE_UNITS_ZIP}, ${NE_TINY_ZIP})`.replace('  ', ' ') },
    generatedBy: 'Code/tools/act1/build-cshapes.mjs',
    counts, itemCounts: byType, transitions, items,
  };
}

// ---------------------------------------------------------------- validation
function validateFrame(file, { allowMissingAP = false } = {}) {
  const fc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errs = [];
  if (fc.type !== 'FeatureCollection') errs.push('not a FeatureCollection');
  for (const k of ['snapshotDate', 'snapshotPrecision', 'review', 'source', 'powers', 'coverage']) if (!(k in fc)) errs.push(`root missing ${k}`);
  for (const k of ['label', 'url', 'license', 'licenseUrl', 'file', 'version']) if (!fc.source?.[k]) errs.push(`source missing ${k}`);
  const powerIds = new Set((fc.powers || []).map(p => p.id));
  const ids = new Set();
  for (const f of fc.features || []) {
    const p = f.properties || {};
    if (!['Polygon', 'MultiPolygon'].includes(f.geometry?.type)) errs.push(`${p.id} not polygonal`);
    if (!p.id || ids.has(p.id)) errs.push(`bad or duplicate id ${p.id}`);
    ids.add(p.id);
    for (const k of ['name', 'status', 'label', 'geomKey', 'sourceRecord']) if (p[k] == null) errs.push(`${p.id} missing ${k}`);
    if (!('administeringPower' in p) && !(allowMissingAP && p.status === 'independent')) errs.push(`${p.id} missing administeringPower`);
    if (p.administeringPower && !powerIds.has(p.administeringPower)) errs.push(`${p.id} power ${p.administeringPower} not in powers`);
    if (p.homeOf && !powerIds.has(p.homeOf)) errs.push(`${p.id} homeOf ${p.homeOf} not in powers`);
    if (!Array.isArray(p.label) || p.label.length !== 2 || !p.label.every(Number.isFinite)) errs.push(`${p.id} bad label`);
  }
  if (!fc.features?.length) errs.push('no features');
  return { features: fc.features?.length || 0, sizeKB: Math.round(fs.statSync(file).size / 1024), errs };
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function validateAll() {
  let ok = true;
  for (const y of ALL_YEARS) {
    const file = path.join(OUT_DIR, `${y}-cshapes-review.geojson`);
    if (!fs.existsSync(file)) { console.log(`${y}: missing`); ok = false; continue; }
    const v = validateFrame(file, { allowMissingAP: y === BASELINE_YEAR });
    const rf = path.join(REVIEW_DIR, `${y}.json`);
    let rv = 'missing';
    if (fs.existsSync(rf)) { const r = JSON.parse(fs.readFileSync(rf, 'utf8')); rv = `${r.items.length} items`; }
    console.log(`${y}: ${v.features} features, ${v.sizeKB} KB, review ${rv}${v.errs.length ? `, ERRORS: ${v.errs.slice(0, 10).join(' | ')}` : ', valid'}`);
    if (v.errs.length || rv === 'missing') ok = false;
  }
  return ok;
}

// ---------------------------------------------------------------- main
if (flag('--validate')) process.exit(validateAll() ? 0 : 1);

console.log('Reading CShapes 2.1 from', CSHAPES_ZIP);
const recs = await loadCShapes();
console.log(`${recs.length} records, ${recs[0].sIso} … ${recs.reduce((m, r) => r.eIso > m ? r.eIso : m, '')}`);

const baseFile = path.join(OUT_DIR, `${BASELINE_YEAR}-cshapes-review.geojson`);
const baseText = fs.readFileSync(baseFile, 'utf8');
const base = JSON.parse(baseText);
const gen1960 = buildFrame(recs, BASELINE_YEAR);
const issues = compareBaseline(base, stripInternal(gen1960.fc));
console.log(`1960 reproduction: ${base.features.length} baseline units vs ${gen1960.fc.features.length} rebuilt; ${issues.length ? `${issues.length} mismatches:\n  ${issues.join('\n  ')}` : 'ids, names, statuses, powers, labels and geometry all identical'}`);
if (flag('--check')) process.exit(issues.length ? 1 : 0);
if (issues.length) throw new Error('Method does not reproduce the 1960 baseline; refusing to build');

console.log('Reading Natural Earth for coverage checks');
const ne = await loadNE();

const frames = new Map();
for (const y of ALL_YEARS) frames.set(y, y === BASELINE_YEAR ? gen1960 : buildFrame(recs, y));
for (const [y, fr] of frames) fr.year = y;

for (const y of YEARS) {
  const fr = frames.get(y);
  const file = path.join(OUT_DIR, `${y}-cshapes-review.geojson`);
  if (y === BASELINE_YEAR) {
    const now = fs.readFileSync(baseFile, 'utf8');
    if (now !== baseText) throw new Error('1960 baseline changed on disk while building; re-run');
    const annotated = annotateBaseline(base, stripInternal(fr.fc));
    if (protectedFingerprint(annotated) !== protectedFingerprint(base)) throw new Error('1960 annotation would change protected values');
    const text = JSON.stringify(annotated);
    if (text !== now) writeAtomic(file, text);
    console.log(`1960: annotated in place (protected values verified identical)`);
  } else {
    writeAtomic(file, JSON.stringify(stripInternal(fr.fc)));
  }
  const i = ALL_YEARS.indexOf(y);
  const review = reviewFrame(y, fr, recs, ne, i > 0 ? frames.get(ALL_YEARS[i - 1]) : null);
  writeAtomic(path.join(REVIEW_DIR, `${y}.json`), JSON.stringify(review, null, 1) + '\n');
  console.log(`${y}: ${fr.fc.features.length} features, ${fr.fc.powers.length} powers, review ${JSON.stringify(review.itemCounts)}`);
}

// Final check of the 1960 baseline against the untouched copy that was read at start.
{
  const after = JSON.parse(fs.readFileSync(baseFile, 'utf8'));
  console.log(`1960 protected values identical to pre-run file: ${protectedFingerprint(after) === protectedFingerprint(base)}`);
}
process.exit(validateAll() ? 0 : 1);
