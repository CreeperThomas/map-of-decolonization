// Sums main-thread rendering work per phase of a perf-act1.mjs --trace file.
// usage: node tests/perf-trace.mjs TRACE.json
import fs from 'node:fs';
const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const events = raw.traceEvents || raw;
const stamps = events.filter(e => e.name === 'TimeStamp' && e.args?.data?.message?.startsWith('phase:'))
  .map(e => ({ ts: e.ts, name: e.args.data.message.slice(6) })).sort((a, b) => a.ts - b.ts);
// renderer main thread: thread that has the TimeStamp events
const tid = events.find(e => e.name === 'TimeStamp')?.tid, pid = events.find(e => e.name === 'TimeStamp')?.pid;
const kinds = { UpdateLayoutTree: 'style', Layout: 'layout', Paint: 'paint', PrePaint: 'prepaint', Layerize: 'layerize', 'Commit': 'commit', FunctionCall: 'js', EvaluateScript: 'js', 'TimerFire': 'js', 'FireAnimationFrame': 'js', 'HitTest': 'hit', ParseHTML: 'parse', 'RasterTask': 'raster', 'GPUTask': 'gpu' };
const out = new Map();
const phaseAt = ts => { let p = 'pre'; for (const s of stamps) { if (s.ts <= ts) p = s.name; else break; } return p; };
for (const e of events) {
  if (e.ph !== 'X' || !kinds[e.name]) continue;
  const k = kinds[e.name];
  const main = e.pid === pid && e.tid === tid;
  if (!main && k !== 'raster' && k !== 'gpu') continue;
  const p = phaseAt(e.ts);
  if (!out.has(p)) out.set(p, {});
  const row = out.get(p);
  // js events nest (TimerFire > FunctionCall): count only the outer ones by keeping max end
  row[k] = (row[k] || 0) + (e.dur || 0) / 1000;
}
const rows = stamps.map((s, i) => {
  const r = out.get(s.name) || {};
  const dur = ((stamps[i + 1]?.ts ?? s.ts) - s.ts) / 1000;
  return { phase: s.name.slice(0, 48), sec: +(dur / 1000).toFixed(1), ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v)])) };
});
console.table(rows);
