// ─────────────────────────────────────────────────────────────────────────────
// Supplementary administration layers for Act I. Ottoman candidates remain in the Lab.
//
// Catalog: data/act1-ottoman.json → frames[year] = { snapshotDate, frameFile, frameSource, note?,
// entries: [{ id, name, relation, relationLabel, line: solid|dashed|none, confidence, snapshotDate,
// dates, featureIds, geometry: { kind: frame-unit|none|locator, source, status:
// lab-candidate|boundary-pending|approved }, locator?, sourceShort, citations, detail,
// authorToConfirm, approved }] }. locator = { at: [lon, lat], label, note, side?: right|left|up }
// (side only places the dot's label). Nothing in it adds or alters geometry: frame-unit outlines are
// the frame's own features, looked up by id at runtime and drawn with the frame's path cache.
//
// Trigger: the Ottoman legend key (meta.legendKey, gw-640 in 1763 / 1826 / 1914), through the
// existing territory list (HistoricalMap.showPowerPreview): hover, keyboard focus, click / tap.
// The list gains an "Ottoman Administration" section; the map gains g.history-ottoman-admin
// (map space, above washes, flags and power outlines, below the selection outline and labels).
//   · Production: outlines and dots only for entries with approved true and geometry.status
//     'approved' (none yet), every entry listed as "Pending author review".
//   · Lab (?lab=1 or L, with "Draw Ottoman candidates" ticked): also every lab-candidate
//     frame-unit outline (solid / dashed by entry.line) and every locator dot, tagged
//     "Lab candidate · pending author review".
// The layer clears whenever the list closes (year / act change, pointer leave, blur, Escape,
// resize, or a tap outside the list on a touch screen) and at the start of every year switch.
// ─────────────────────────────────────────────────────────────────────────────
const SVG = 'http://www.w3.org/2000/svg';
const OTTOMAN_CATALOG = new URL('../data/act1-ottoman.json', import.meta.url);
const HABSBURG_CATALOG = new URL('../data/act1-habsburg.json', import.meta.url);
const TAG_PENDING = 'Pending author review';
const TAG_LAB = 'Lab candidate · pending author review';

export class OttomanAdmin {
  constructor(history) {
    this.history = history;
    const app = history.app;
    this.app = app;
    this.catalog = null;
    this.shown = null;           // { key, frame } while the section is in the list
    this.draw = true;            // Lab switch: draw candidate outlines and dots
    this.layer = app.viewport.insert('g', '.history-select-overlay')
      .attr('class', 'history-ottoman-admin').attr('aria-hidden', 'true');
    const load = async (url, property) => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
        this[property] = await response.json();
        this.refresh();
      } catch (error) { console.warn('Administration catalog unavailable', error); }
    };
    this.habsburgReady = load(HABSBURG_CATALOG, 'habsburgCatalog');
    this.ready = Promise.all([load(OTTOMAN_CATALOG, 'catalog'), this.habsburgReady]);
    this.buildLab();
    app.listeners.push(({ type }) => {
      if (type === 'history-frame' || type === 'act') this.updateLab();
    });
    // Phone: a tap anywhere outside the list, the legend and the Lab closes this preview. It closes
    // on the tap's click, not its pointerdown: closing unfolds the phone Lab over the map, and a
    // pointerdown close let that same tap's click land on a Lab button that had just appeared.
    document.addEventListener('pointerdown', event => {
      this.outsideTap = !!this.shown && event.pointerType === 'touch'
        && !event.target.closest?.('.history-power-preview, .mod-legend, .mod-legend-toggle, .history-lab');
    }, true);
    document.addEventListener('click', event => {
      if (!this.outsideTap) return;
      this.outsideTap = false;
      if (!this.shown || event.target.closest?.('.history-power-preview, .mod-legend, .mod-legend-toggle, .history-lab')) return;
      this.history.clearPowerPreview();
    }, true);
  }

  labOn() { return !!this.history.lab && !this.history.lab.hidden; }

  // The catalog block for the shown frame, or null (other years, other sources, not loaded).
  frameBlock(frame = this.history.frame, catalog = this.catalog) {
    if (!catalog || !frame || this.app.state.act !== 1) return null;
    const block = catalog.frames?.[String(this.app.state.year)];
    if (!block || String(block.snapshotDate) !== String(frame.snapshotDate)) return null;
    if (block.frameFile && frame.file && block.frameFile !== frame.file) return null;
    return block;
  }

  // The approved administrative outline also cuts the joint territory out of the homeland flag.
  habsburgOutline(id) {
    const entry = this.habsburgCatalog && this.frameBlock(this.history.frame, this.habsburgCatalog)?.entries.find(e => e.id === id);
    return entry && this.approved(entry) && entry.geometry?.outline ? this.app.path(entry.geometry.outline) : null;
  }

  // What this mode may show (2026-12-09, author): production lists and draws only
  // author-approved entries, so pending drafts stay hidden there; the Lab shows every draft.
  // Entries with display:false (kept for the record) show nowhere.
  visibleBlock(block = this.frameBlock()) {
    if (!block) return null;
    const lab = this.labOn();
    const entries = block.entries.filter(e => e.display !== false && (lab || this.approved(e)));
    return entries.length ? { ...block, note: lab ? block.note : block.publicNote, entries } : null;
  }

  approved(entry) {
    return entry.approved === true && (entry.geometry?.status === 'approved' || entry.locator?.approved === true);
  }

  // Which entries draw on the map in the current mode.
  drawn(block) {
    const lab = this.labOn() && this.draw;
    const units = [], dots = [];
    for (const e of block.entries) {
      const boundaryApproved = e.approved === true && e.geometry?.status === 'approved';
      const boundaryCandidate = lab && e.geometry?.status === 'lab-candidate';
      const isOutline = ['frame-unit', 'sourced-outline'].includes(e.geometry?.kind) && e.line !== 'none';
      if (isOutline && (boundaryApproved || boundaryCandidate)) units.push(e);
      if (e.locator?.at && (this.approved(e) || lab)) dots.push(e);
    }
    // Solid (mapped extent) below the dashed units drawn inside or beside it.
    units.sort((a, b) => (a.line === 'solid' ? 0 : 1) - (b.line === 'solid' ? 0 : 1));
    return { units, dots };
  }

  // Called by showPowerPreview after it rebuilt the list for `key`.
  attach(panel, key) {
    this.clear();
    const catalog = [this.catalog, this.habsburgCatalog].find(c => c && c.meta.legendKey === key?.dataset.power);
    const block = catalog && key.dataset.scope !== 'outline'
      ? this.visibleBlock(this.frameBlock(this.history.frame, catalog)) : null;
    if (!block) return;
    this.shown = { key, frame: this.history.frame, catalog };
    panel.querySelector(':scope > .history-power-empty')?.remove();
    const section = this.section(block, catalog.meta);
    panel.append(section);
    this.app.root.classList.toggle('has-ottoman-preview', this.labOn());
    this.drawLayer(block);
    if (catalog === this.habsburgCatalog) {
      const ink = this.history.display(catalog.meta.legendKey).home;
      section.style.setProperty('--history-administration-color', ink);
      this.layer.attr('data-administrator', catalog.meta.legendKey).style('--history-administration-color', ink);
    }
  }

  clear() {
    this.shown = null;
    this.app.root.classList.remove('has-ottoman-preview');
    this.clearLayer();
  }

  clearLayer() {
    this.layer.attr('data-administrator', null).style('--history-administration-color', null);
    this.layer.selectAll('*').remove();
    this.app.root.classList.remove('has-ottoman-drawn');
  }

  // Lab switched on or off, or the catalog arrived: rebuild the section in the open list.
  // A power keyed for its administration entries alone (Austria-Hungary's Bosnia and Tianjin,
  // the Ottoman relations): true while entries for it show in this frame and mode.
  heldBy(id) {
    return [this.catalog, this.habsburgCatalog].some(c => c?.meta?.legendKey === id
      && !!this.visibleBlock(this.frameBlock(this.history.frame, c)));
  }

  refresh() {
    this.updateLab();
    // The catalog arrived or Lab switched: a power keyed only for its entries may come or go.
    const legend = this.app.el.legend;
    const h = this.history;
    if (h.frame && this.app.root.dataset.history === 'ready' && [this.catalog, this.habsburgCatalog].filter(Boolean).some(c => {
      const id = c.meta.legendKey;
      return !!legend.querySelector(`.history-power-key[data-power="${CSS.escape(id)}"]`) !== h.keysPower(id);
    })) { h.renderLegend(); return; }
    this.decorateKey(this.app.el.legend);
    const panel = this.history.powerPreview;
    const key = this.history.shownPowerKey;
    if (!panel || panel.hidden || !key) return;
    panel.querySelector('.history-ottoman')?.remove();
    this.attach(panel, key);
  }

  relationSwatch(line) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 22 10');
    svg.setAttribute('class', `history-ottoman-swatch is-${line}`);
    svg.setAttribute('aria-hidden', 'true');
    if (line === 'locator') {
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('cx', '11'); dot.setAttribute('cy', '5'); dot.setAttribute('r', '3');
      dot.setAttribute('fill', 'var(--history-administration-color, #fff7e2)');
      dot.setAttribute('stroke', 'var(--history-administration-color, #4b2660)');
      svg.append(dot);
    } else if (line !== 'none') {
      for (const cls of ['history-ottoman-casing', 'history-ottoman-line']) {
        const l = document.createElementNS(SVG, 'line');
        l.setAttribute('x1', '1'); l.setAttribute('x2', '21'); l.setAttribute('y1', '5'); l.setAttribute('y2', '5');
        l.setAttribute('class', cls);
        svg.append(l);
      }
    } else {
      const l = document.createElementNS(SVG, 'line');
      l.setAttribute('x1', '1'); l.setAttribute('x2', '21'); l.setAttribute('y1', '5'); l.setAttribute('y2', '5');
      l.setAttribute('class', 'history-ottoman-noline');
      svg.append(l);
    }
    return svg;
  }

  // Words for an entry's geometry in the current mode.
  geometryText(e, drawn) {
    const g = e.geometry || {};
    const isDrawn = drawn.units.includes(e) || drawn.dots.includes(e);
    if (this.approved(e) && drawn.dots.includes(e)) {
      return g.status === 'boundary-pending'
        ? 'Location marker · province boundary under review' : g.source;
    }
    if (g.status === 'approved' && e.approved) return isDrawn ? g.source : '';
    if (isDrawn && g.kind === 'locator') return `${TAG_LAB} · location dot only, not a boundary`;
    if (isDrawn) return `${TAG_LAB} · ${e.line} outline drawn from the frame source`;
    if (g.status === 'boundary-pending') return 'Boundary under review — no outline drawn';
    if (g.kind === 'frame-unit' && e.line !== 'none') return 'Candidate outline under review — not drawn (Lab preview only)';
    if (g.kind === 'locator') return 'Location under review — not drawn (Lab preview only)';
    return 'No outline';
  }

  section(block, meta) {
    const sem = meta.legendKeySemantics || {};
    const lab = this.labOn();
    const drawn = this.drawn(block);
    const el = (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      return node;
    };
    const section = el('section', 'history-ottoman');
    section.setAttribute('aria-label', `${meta.title || 'Ottoman Administration'}, snapshot ${block.snapshotDate}`);
    section.dataset.snapshot = block.snapshotDate;
    section.dataset.administrator = meta.legendKey;
    for (const type of ['pointerdown', 'click', 'wheel']) section.addEventListener(type, e => e.stopPropagation());
    section.append(el('h3', null, meta.title || 'Ottoman Administration'));
    const key = el('p', 'history-ottoman-key');
    const markFor = entry => entry.geometry?.kind === 'locator' && entry.line === 'none' && this.approved(entry)
      ? 'locator' : entry.line;
    const visibleMarks = new Set(block.entries.map(markFor));
    for (const line of Object.keys(sem).filter(line => lab || visibleMarks.has(line))) {
      const item = el('span', 'history-ottoman-key-item');
      item.append(this.relationSwatch(line), el('span', null, sem[line] || line));
      key.append(item);
    }
    section.append(key);
    const source = `${meta.source || 'Research draft'}${block.frameSource ? ` on the ${block.frameSource} frame` : ''}`;
    const line = el('p', 'history-ottoman-meta');
    const hasDrafts = lab && block.entries.some(entry => !this.approved(entry));
    line.textContent = `Snapshot ${block.snapshotDate} · Source: ${source}`;
    if (hasDrafts) line.append(' · ', el('span', 'history-ottoman-tag', TAG_PENDING));
    section.append(line);
    const count = drawn.units.length + drawn.dots.length;
    if (hasDrafts) {
      section.append(el('p', 'history-ottoman-status', this.draw
        ? (count ? `Lab: ${drawn.units.length} outline${drawn.units.length === 1 ? '' : 's'} and ${drawn.dots.length} location dot${drawn.dots.length === 1 ? '' : 's'} drawn` : 'Lab: no candidate geometry in this snapshot')
        : 'Lab: candidates hidden ("Draw Ottoman candidates" is off).'));
    }
    if (block.note) section.append(el('p', 'history-ottoman-note', block.note));
    const list = el('ul', 'history-ottoman-list');
    const region = this.app.state.regionId;
    const entries = region ? [...block.entries].sort((a, b) => Number(b.region === region) - Number(a.region === region)) : block.entries;
    for (const e of entries) {
      const item = el('li', 'history-ottoman-entry');
      item.dataset.entry = e.id;
      item.dataset.line = e.line;
      item.dataset.relation = e.relation;
      item.append(el('span', 'history-ottoman-name', e.name));
      const rel = el('span', 'history-ottoman-rel');
      rel.append(this.relationSwatch(markFor(e)), el('span', null, `${e.relationLabel} · ${e.confidence.replace(/-/g, ' ')}`));
      item.append(rel);
      item.append(el('span', 'history-ottoman-when', `Snapshot ${e.snapshotDate} · Source: ${e.sourceShort}`));
      if (lab) item.append(el('span', 'history-ottoman-tag', this.approved(e) ? 'Approved by the author' : TAG_PENDING));
      const geo = this.geometryText(e, drawn);
      if (geo) item.append(el('span', `history-ottoman-geo${drawn.units.includes(e) || drawn.dots.includes(e) ? ' is-drawn' : ''}`, geo));
      if (e.geometryPending?.note) item.append(el('span', 'history-ottoman-geo is-pending', e.geometryPending.note));
      const more = el('details', 'history-ottoman-more');
      more.append(el('summary', null, lab && !this.approved(e) ? 'Draft note and sources' : 'Sources'));
      const detail = lab ? e.detail : e.publicDetail || e.detail;
      if (detail) more.append(el('p', null, detail));
      if (e.dates && (lab || !e.publicDetail)) more.append(el('p', null, `Dates: ${e.dates}`));
      const cites = el('ul', 'history-ottoman-cites');
      for (const c of e.citations || []) {
        const li = el('li');
        const a = el('a', null, c.title);
        a.href = c.url; a.target = '_blank'; a.rel = 'noopener';
        li.append(a);
        cites.append(li);
      }
      more.append(cites);
      if (lab) {
        more.append(el('p', 'history-ottoman-geosrc', `Geometry: ${e.geometry?.kind} · ${e.geometry?.status} · ${e.geometry?.source}`));
        if (e.authorToConfirm) more.append(el('p', 'history-ottoman-confirm', `Author to confirm: ${e.authorToConfirm}`));
      }
      item.append(more);
      list.append(item);
    }
    section.append(list);
    return section;
  }

  drawLayer(block) {
    this.clearLayer();
    const { units, dots } = this.drawn(block);
    if (!units.length && !dots.length) return;
    const frame = this.history.frame;
    const byId = new Map(frame.features.map(f => [f.properties.id, f]));
    const lab = this.labOn();
    for (const e of units) {
      const paths = e.geometry.kind === 'sourced-outline'
        ? [[e.id, this.app.path(e.geometry.outline)]]
        : e.featureIds.filter(id => byId.has(id)).map(id => [id, this.history.pathFor(byId.get(id)).d]);
      for (const [id, d] of paths) {
        if (!d) continue;
        const g = this.layer.append('g').attr('class', `history-ottoman-unit is-${e.line}${lab && !e.approved ? ' is-candidate' : ''}`)
          .attr('data-entry', e.id).attr('data-id', id).attr('data-line', e.line);
        g.append('path').attr('class', 'history-ottoman-casing').attr('d', d);
        g.append('path').attr('class', 'history-ottoman-line').attr('d', d);
      }
    }
    for (const e of dots) {
      const xy = this.app.projection(e.locator.at);
      if (!xy || !xy.every(Number.isFinite)) continue;
      const side = ['left', 'up', 'up-left'].includes(e.locator.side) ? ` is-${e.locator.side}` : '';
      const g = this.layer.append('g').attr('class', `history-ottoman-locator is-${e.line}${side}${lab && !e.approved ? ' is-candidate' : ''}`)
        .attr('data-entry', e.id).attr('transform', `translate(${xy[0]},${xy[1]})`);
      g.append('circle').attr('class', 'history-ottoman-dot');
      const name = g.append('text').attr('class', 'history-ottoman-dot-name');
      name.text(`${e.locator.label}${lab && !e.approved ? ' · Lab candidate' : ''}`);
      g.append('text').attr('class', 'history-ottoman-dot-note').text(e.locator.note || 'location only, not a boundary');
    }
    // A drawn outline with a part under review (Tripoli's Saharan extent) gets a tag inside that
    // part: the first point of the shape below labelBelowLat. It marks the area; it is no boundary.
    for (const e of units) {
      const pend = e.geometryPending;
      if (!pend?.note || !Number.isFinite(pend.labelBelowLat)) continue;
      for (const id of e.featureIds) {
        const f = byId.get(id);
        if (!f) continue;
        const d3 = window.d3, [[w, s0], [east]] = d3.geoBounds(f);
        let at = null;
        for (let lat = pend.labelBelowLat - 0.4; lat > s0 && !at; lat -= 0.4)
          for (let i = 1; i < 12 && !at; i++) { const lon = w + (east - w) * i / 12; if (d3.geoContains(f, [lon, lat])) at = [lon, lat]; }
        const xy = at && this.app.projection(at);
        if (!xy) continue;
        this.layer.append('text').attr('class', 'history-ottoman-pending').attr('data-entry', e.id)
          .attr('transform', `translate(${xy[0]},${xy[1]})`).text(pend.note);
      }
    }
    if (this.layer.node().childElementCount) this.app.root.classList.add('has-ottoman-drawn');
    requestAnimationFrame(() => this.placeLocators());   // after the list and the folded panels are laid out
  }

  // Each dot's label takes the first side (catalog side first) that stays on the map and clear of
  // the panels, the other dot labels and the base map labels; else the side with least overlap.
  placeLocators() {
    const groups = this.layer.selectAll('.history-ottoman-locator').nodes();
    if (!groups.length) return;
    const svg = this.app.el.svgNode.getBoundingClientRect();
    const box = node => node.getBoundingClientRect();
    const visible = r => r.width > 0 && r.height > 0;
    const panels = [...document.querySelectorAll('.history-lab, .mod-legend, .mod-legend-toggle, .history-power-preview, .mod-timeline, .history-details, .mod-region-nav-box, .mod-header, .mod-year, .mod-acts')]
      .filter(n => !n.closest('[hidden]')).map(box).filter(visible);
    const base = [...document.querySelectorAll('.history-labels .history-label:not(.is-offscreen) text')].map(box).filter(visible);
    const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const placed = [];
    const SIDES = ['right', 'left', 'up', 'up-left'];
    for (const g of groups) {
      const entry = this.findEntry(g.dataset.entry);
      const first = entry?.locator?.side || 'right';
      let best = null;
      for (const side of [first, ...SIDES.filter(x => x !== first)]) {
        for (const x of SIDES) g.classList.remove(`is-${x}`);
        if (side !== 'right') g.classList.add(`is-${side}`);
        const rects = [...g.querySelectorAll('text')].map(box);
        const r = { left: Math.min(...rects.map(q => q.left)), top: Math.min(...rects.map(q => q.top)), right: Math.max(...rects.map(q => q.right)), bottom: Math.max(...rects.map(q => q.bottom)) };
        const area = (r.right - r.left) * (r.bottom - r.top);
        let score = area - overlap(r, svg);                       // off the map
        for (const q of panels) score += overlap(r, q);
        for (const q of placed) score += overlap(r, q) * 2;
        for (const q of base) score += overlap(r, q) * 0.5;
        if (!best || score < best.score - 0.5) best = { side, score, r };
        if (score < 0.5) break;
      }
      for (const x of SIDES) g.classList.remove(`is-${x}`);
      if (best.side !== 'right') g.classList.add(`is-${best.side}`);
      g.dataset.side = best.side;
      placed.push(best.r);
    }
  }

  findEntry(id) {
    for (const block of Object.values(this.shown?.catalog?.frames || this.catalog?.frames || {})) {
      const e = block.entries.find(x => x.id === id);
      if (e) return e;
    }
    return null;
  }

  // Screen-reader words for the Ottoman legend key, when the frame has catalog entries.
  decorateKey(legend) {
    for (const c of [this.catalog, this.habsburgCatalog].filter(Boolean)) {
      const key = legend.querySelector(`.history-power-key[data-power="${CSS.escape(c.meta.legendKey)}"]`);
      if (!key) continue;
      const block = this.visibleBlock(this.frameBlock(this.history.frame, c));
      let sr = key.querySelector('.history-sr');
      if (!sr) { sr = document.createElement('span'); sr.className = 'history-sr'; key.append(sr); }
      const base = key.dataset.administrationDescription ?? sr.textContent;
      key.dataset.administrationDescription = base;
      const lines = Object.entries(c.meta.legendKeySemantics || {}).map(([kind, label]) => `${kind} line ${label.toLowerCase()}`);
      const contents = [`${block?.entries.length} entries`, ...(this.labOn() ? lines : []),
        `source ${c.meta.source}`, ...(this.labOn() && block?.entries.some(e => !this.approved(e))
          ? [TAG_PENDING.toLowerCase()] : [])];
      sr.textContent = block
        ? `${base} · shows the ${c.meta.title} preview for the ${block.snapshotDate} snapshot: ${contents.join(', ')}`
        : base;
    }
  }

  // ── Lab section ───────────────────────────────────────────────────────────
  buildLab() {
    const lab = this.history.lab;
    if (!lab) return;
    const box = document.createElement('div');
    box.className = 'history-lab-ottoman';
    box.innerHTML = `<label class="history-lab-check"><input type="checkbox" class="history-lab-ottoman-draw" checked> Draw Ottoman candidates</label>
      <p class="history-lab-ottoman-hint"></p><ol class="history-lab-ottoman-list"></ol>`;
    box.querySelector('input').addEventListener('change', event => { this.draw = event.target.checked; this.refresh(); });
    lab.querySelector('.history-lab-status')?.before(box);
    this.labBox = box;
  }

  updateLab() {
    if (!this.labBox) return;
    const block = this.visibleBlock();
    const hint = this.labBox.querySelector('.history-lab-ottoman-hint');
    const list = this.labBox.querySelector('ol');
    list.replaceChildren();
    if (!this.catalog) { hint.textContent = 'Ottoman Administration: catalog not loaded.'; return; }
    if (!block) { hint.textContent = 'Ottoman Administration: no entries for this snapshot.'; return; }
    hint.textContent = `Ottoman Administration ${block.snapshotDate}: hover or focus the Ottoman Empire key. ${block.note || ''}`.trim();
    for (const e of block.entries) {
      const li = document.createElement('li');
      li.dataset.entry = e.id;
      li.textContent = `${e.name} · ${e.relationLabel} · ${e.line} · ${e.geometry?.kind}/${e.geometry?.status} · ${e.sourceShort}${e.geometryPending?.note ? ` · ${e.geometryPending.note}` : ''}`;
      list.append(li);
    }
  }
}
