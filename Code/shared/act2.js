// ─────────────────────────────────────────────────────────────────────────────
// Act II · Trade Dependence (AI-assisted, 2026-12-10).
//   data/act2-trade.json  share of each former colony's goods exports going to its former
//                         colonial power, 1960–2025, built from the author's workbook by
//                         tools/act2/build_trade.py (IMF IMTS). Values and map classes are the
//                         workbook's; nothing is recomputed here.
//   data/act2-story.json  the author's Act II cards (verbatim) and their display structure.
//
// TradeLayer: country status for any year (the engine colours Act II with it), the Act II
// timeline nodes, a hover readout, the Non-Self-Governing Territory marks (shown at 2025) and the
// numbered entries that reopen the story's cards. Act2Story: the narrated run from 1960 to 2025,
// built on the Act I story mode (story.js) for its card, pin, veil and lock, with its own
// sequence: the year counter runs year by year and the map is recoloured as it goes.
// ─────────────────────────────────────────────────────────────────────────────
import { Story } from './story.js';

const d3 = window.d3;
const SVG = 'http://www.w3.org/2000/svg';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Natural Earth units whose exports the IMF reports under another code (Somaliland in Somalia,
// Northern Cyprus in Cyprus). The unit shows the same value as the country it is counted in.
const ALIAS = { SOL: 'SOM', CYN: 'CYP' };

// A share as printed beside a country: whole percent from 10%, one decimal below, two below 1%.
export function pct(v) {
  if (v == null) return '';
  const p = v * 100;
  if (p === 0) return '0%';
  if (p >= 9.95) return `${Math.round(p)}%`;
  if (p >= 0.995) return `${p.toFixed(1)}%`;
  return `${p.toFixed(2)}%`;
}

const listNames = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export class TradeLayer {
  constructor(app, data, story) {
    this.app = app;
    this.data = data;
    this.storyData = story || null;
    this.y0 = data.years[0];
    this.y1 = data.years[1];
    this.rows = data.countries;
    this.powers = data.powers;
    // Former powers that are not themselves former colonies in the data (their homeland
    // carries the power's colour band in the theme).
    this.homelands = new Set(Object.keys(this.powers).filter(code => !this.rows[code]));
    const frames = story?.frames || [{ year: 1960 }, { year: 1975, minor: true }, { year: 1991, minor: true }, { year: 2008 }, { year: 2025 }];
    this.frames = frames.map(f => ({ label: String(f.year), ...f }));
    this.start = this.frames[0].year;
    this.end = this.frames[this.frames.length - 1].year;
    // Engine text and timing for Act II with real data (Act I keeps its own through the
    // history layer, which writes its notes over these).
    app.cfg.text = {
      ...app.cfg.text,
      sceneNote: 'Data: IMF IMTS · goods exports, 1960–2025',
      emptyRegionHint: 'No Act II entry in this region · hover a country for its share.',
      worldHint: 'Hover a country for its share · click any land or a carmine mark to fly in.',
    };
    app.cfg.timing = { ...app.cfg.timing, keyYearsAct2: this.frames.filter(f => !f.minor).map(f => f.year) };
    // Entries: the story's placed cards, as numbered marks that reopen the card after the story.
    this.events = (story?.beats || []).filter(b => b.entry).map(b => ({
      id: `a2-${b.id}`, beat: b.id, act: 2, year: b.year, regionId: b.entry.region, lon: b.entry.at[0], lat: b.entry.at[1],
      title: b.title, short: b.entry.short, date: b.entry.date, place: b.entry.place, kind: '',
      body: b.body, source: b.entry.source || '',
    }));
  }

  record(id) { return this.rows[ALIAS[id] || id] || null; }
  powerName(code) { return this.powers[code]?.name || code; }
  formerNames(rec) { return listNames((rec?.former || []).map(c => this.powerName(c))); }
  homeOf(id) { return this.homelands.has(id) ? id : null; }

  // Status of a country in a given year (the engine's Act II colour key):
  //   share  value 0–1 in map class bin '1'…'5'      zero  verified 0% (bin '0')
  //   nodata no reported value (why: missing | founding)
  //   before not counted yet: before the first full year after independence
  //   na     not in this data set (home: a former power's homeland)
  status(c, year = this.app.state.year) {
    const rec = this.record(c.id);
    if (!rec) return { kind: 'na', home: this.homeOf(c.id) };
    const i = Math.max(0, Math.min(rec.bin.length - 1, Math.round(year) - this.y0));
    const bin = rec.bin[i];
    const y = this.y0 + i;
    const former = rec.former;
    if (bin === 'x') return { kind: 'before', former, first: rec.first, why: rec.why?.[y] };
    if (bin === 'n') return { kind: 'nodata', former, why: rec.why?.[y] };
    if (bin === '0') return { kind: 'zero', value: 0, bin, former };
    return { kind: 'share', value: rec.share[i], bin, former };
  }

  // One line for the readout: what the map shows for this country in this year.
  describe(c, year) {
    const st = this.status(c, year);
    const rec = this.record(c.id);
    const to = rec ? this.formerNames(rec) : '';
    const both = rec && rec.former.length > 1 ? ' combined' : '';
    if (st.kind === 'share' || st.kind === 'zero') {
      const name = this.data.bins.find(b => b.key === st.bin)?.name;
      return `${pct(st.value)} of goods exports went to ${to}${both} in ${Math.round(year)}${name ? ` (${name.toLowerCase()})` : ''}`;
    }
    if (st.kind === 'nodata') return st.why === 'founding'
      ? `${Math.round(year)}: year of independence, not counted · former colonial power: ${to}`
      : `No data for ${Math.round(year)}: no reported exports to ${to}`;
    if (st.kind === 'before') return st.why === 'founding'
      ? `Independent in ${Math.round(year)}; counted from ${st.first}, its first full year · former colonial power: ${to}`
      : `Not yet independent in ${Math.round(year)}; counted from ${st.first} · former colonial power: ${to}`;
    if (st.home) return `Former colonial power`;
    return 'Not in scope: not a former colony in this data set';
  }

  // Recolour the map for a year (the story's years between timeline nodes; nodes go through
  // setYear, which recolours too).
  paint(year) {
    this.shownYear = Math.round(year);
    this.app.applyColors(this.shownYear);
    this.app.root.dataset.tradeYear = this.shownYear;
  }

  // ── DOM: readout, territory marks, story ────────────────────────────────────
  mount() {
    const app = this.app, root = app.root;
    root.classList.add('has-trade');
    // Readout on hover (Act II, not while the story runs or on touch).
    this.tip = document.createElement('div');
    this.tip.className = 'a2-tip';
    this.tip.setAttribute('aria-hidden', 'true');
    this.tip.innerHTML = '<b></b><span class="a2-tip-line"></span><span class="a2-tip-hint"></span>';
    root.append(this.tip);
    const show = (e, d) => {
      if (app.state.act !== 2 || this.story?.active || app.state.flying || e.pointerType === 'touch') { this.hideTip(); return; }
      const year = this.shownYear ?? app.state.year;
      const region = app.regionById.get(d.region);
      const settler = app.ctx().settler.includes(d.id);
      this.tip.querySelector('b').textContent = d.name;
      this.tip.querySelector('.a2-tip-line').textContent = this.describe(d, year) + (settler ? ' · settler-colonial state' : '');
      this.tip.querySelector('.a2-tip-hint').textContent = region && app.state.view === 'world' ? `Click to open ${region.name}` : '';
      const [x, y] = d3.pointer(e, root);
      const flip = x > app.width - 300;
      this.tip.style.transform = `translate(${Math.round(flip ? x - 14 : x + 16)}px, ${Math.round(y + 18)}px)${flip ? ' translateX(-100%)' : ''}`;
      this.tip.classList.add('is-on');
    };
    app.landSel.on('pointermove.a2', show).on('pointerleave.a2', () => this.hideTip());
    // The basemap's Morocco outline also covers Western Sahara and was painted over it, so
    // Western Sahara took Morocco's share. It is drawn on top: its own status (not in the data;
    // a Non-Self-Governing Territory).
    app.landSel.filter(d => d.id === 'SAH').raise();
    app.svg.on('pointerleave.a2', () => this.hideTip());

    // Non-Self-Governing Territories (UN list, 2025): small marks at constant screen size.
    const list = this.storyData?.territories || [];
    this.nsgt = app.viewport.append('g').attr('class', 'a2-nsgt').attr('aria-hidden', 'true');
    this.nsgtSel = this.nsgt.selectAll('g').data(list).join('g').attr('class', 'a2-nsgt-mark').style('--i', (d, i) => i);
    this.nsgtSel.append('circle').attr('class', 'a2-nsgt-halo');
    this.nsgtSel.append('circle').attr('class', 'a2-nsgt-ring');
    this.nsgtSel.append('circle').attr('class', 'a2-nsgt-dot');
    const the = p => (p.startsWith('United') ? `the ${p}` : p);
    this.nsgtSel.append('title').text(d => `${d.name} · Non-Self-Governing Territory${d.power ? `, administered by ${the(d.power)}` : ''}`);
    this.place();
    window.addEventListener('resize', () => this.place());   // after the engine's own resize (registered first)

    app.on('*', ({ type }) => {
      if (type === 'act' || type === 'year') {
        this.shownYear = null;
        delete root.dataset.tradeYear;
        this.hideTip();
        // The history layer names the map as demo data whenever Act I is left.
        if (app.state.act === 2) app.el.svgNode.setAttribute('aria-label', 'Interactive world map, Act II: share of exports going to the former colonial power');
      }
      if (type === 'region' || type === 'world') this.hideTip();
    });
    if (app.state.act === 2) app.el.svgNode.setAttribute('aria-label', 'Interactive world map, Act II: share of exports going to the former colonial power');
    this.story = this.storyData?.beats?.length ? new Act2Story(app, this.storyData, this) : null;
  }

  hideTip() { this.tip?.classList.remove('is-on'); }

  place() {
    const p = this.app.projection;
    this.nsgtSel?.attr('transform', d => { const xy = p(d.at); return xy ? `translate(${xy[0].toFixed(2)},${xy[1].toFixed(2)})` : null; });
  }

  // Countries whose share is at least `min` in a year (the 2008 card's outline).
  atLeast(min, year) {
    return this.app.countries.filter(c => { const st = this.status(c, year); return st.kind === 'share' && st.value >= min; });
  }
}

// ── Story ────────────────────────────────────────────────────────────────────
// Built on the Act I story mode (its DOM, card, pin, tags, veil, wait, lock and skip button);
// the sequence is Act II's own: one run from 1960 to 2025.
export class Act2Story extends Story {
  constructor(app, data, trade) {
    super(app, data);
    this.trade = trade;
    this.timing = { yearMs: 280, nodeMs: 1300, changeMs: 2600, afterMs: 3000, eraMs: 4200, readMs: 30000, ...(data.timing || {}) };
    this.layer.classList.add('a2-story-layer');
  }

  // Play on the first Act II node runs the story (also when Act I's finale hands over).
  shouldRun() {
    const { state } = this.app;
    return !this.active && state.act === 2 && state.year === this.data.start && state.view === 'world';
  }
  takeOver() { return false; }
  shouldIntro() { return false; }
  isStop() { return false; }

  async start() {
    if (this.active) return;
    const app = this.app;
    const token = ++this.token;
    const alive = () => token === this.token;
    this.mode = 'story';
    app.stop('story');
    if (app.state.cardId) app.closeCard({ silent: true });
    this.clearOverlays();
    this.lock(true);
    app.root.classList.add('is-act2-story');
    this.year = this.data.start;
    this.trade.paint(this.year);
    if (app.state.view === 'region') { await app.backToWorld(); if (!alive()) return; }
    const o = this.data.opening;
    if (o?.era && !(await this.eraCard(o.era, reducedMotion() ? 1500 : this.timing.eraMs, token))) return;
    if (o?.overview && !(await this.panel(o.overview, token))) return;
    this.el.veil.classList.remove('is-on', 'is-deep');
    for (const beat of this.beats) {
      if (!(await this.beat(beat, token))) return;
    }
    if (!(await this.camera(null)) && !alive()) return;
    if (!(await this.runTo(this.data.end, token))) return;
    if (this.data.ending && !(await this.panel(this.data.ending, token))) return;
    await this.finish(token);
  }

  async skip() {
    if (!this.active) return;
    const token = ++this.token;
    this.app.stopCamera();
    this.backToWorld(true);
    await this.finish(token, true);
  }

  async finish(token, quick = false) {
    const app = this.app;
    this.hideBeat();
    this.clearTags();
    for (const n of [this.el.era, this.el.overview, this.el.veil]) n.classList.remove('is-on', 'is-deep');
    this.el.phase.textContent = '';
    this.fadeOverlays(quick ? 0 : 500);
    app.root.classList.remove('is-act2-story', 'is-a2-territories');
    if (app.state.year !== this.data.end) app.setYear(this.data.end);
    else this.trade.paint(this.data.end);
    this.lock(false);
    if (token !== this.token) return;
    // The whole story has been seen (or skipped to its end): the guided first viewing is over.
    const guided = app.guided;
    app.endGuided?.();
    this.toast(guided ? `${this.data.end} · Free mode: explore any year` : `${this.data.end} · The map is yours again`);
  }

  // Overview-style panel over the veiled map (the introduction and the ending).
  async panel(spec, token) {
    const ov = this.el.overview;
    ov.querySelector('.story-kicker').textContent = spec.kicker || '';
    const h = ov.querySelector('.story-title');
    h.textContent = spec.title || '';
    h.hidden = !spec.title;
    ov.querySelector('.story-body').replaceChildren(...(spec.body || []).map(text => Object.assign(document.createElement('p'), { textContent: text })));
    ov.querySelector('.story-draft').hidden = true;
    ov.querySelector('.story-phase').textContent = '';
    // The ending's button hands the map over (author's request, 2026-12-10; wording AI-chosen).
    ov.querySelector('.story-continue').textContent = spec === this.data.ending ? 'Explore the map freely' : 'Continue';
    ov.scrollTop = 0;
    this.el.veil.classList.add('is-on');
    this.el.veil.classList.remove('is-deep');
    ov.classList.add('is-on');
    ov.querySelector('.story-continue').focus({ preventScroll: true });
    const ok = await this.wait(spec.readMs || this.timing.readMs, token, ov.querySelector('.story-ring-fill'));
    // Focus would drop to the page with the panel's button; it goes back to the story layer
    // (where Space / Enter do nothing), so a held Enter cannot run on through the cards.
    if (ov.contains(document.activeElement) && this.active) this.layer.focus({ preventScroll: true });
    ov.classList.remove('is-on');
    if (ok) this.el.veil.classList.remove('is-on');
    return ok;
  }

  // Camera to a box [w, s, e, n]; 'world' fits the whole map beside the card (a world card
  // would otherwise hide the Americas and the Pacific); null is the plain world view.
  async camera(box) {
    const app = this.app;
    const T = Array.isArray(box) ? this.boxTransform(box) : box === 'world' ? this.worldBeside() : d3.zoomIdentity;
    const t = app.transform || d3.zoomIdentity;
    if (Math.abs(t.k - T.k) < 1e-3 && Math.abs(t.x - T.x) < 1 && Math.abs(t.y - T.y) < 1) return true;
    return app.animateTo(T, { duration: reducedMotion() ? 1 : 1700, isBack: !Array.isArray(box) });
  }

  // The whole map in the room right of the card (scaled below 1 when it has to be).
  worldBeside() {
    const app = this.app;
    const [[x0, y0], [x1, y1]] = app.path.bounds({ type: 'Sphere' });
    const narrow = app.root.classList.contains('is-narrow');
    const card = this.el.card.getBoundingClientRect();
    const ins = { ...app.insets('regionInsets') };
    const ui = parseFloat(app.root.style.getPropertyValue('--ui')) || 1;
    if (narrow) ins.bottom = Math.max(ins.bottom, (card.height || app.height * 0.46) + 24);
    else if (app.root.classList.contains('is-portrait')) this.besideCard(ins, 450);
    else { ins.left = Math.max(ins.left, this.cardRight(450) + 40); ins.right = 24 * ui; ins.bottom = 104 * ui; }
    const aw = app.width - ins.left - ins.right, ah = app.height - ins.top - ins.bottom;
    const k = Math.min(1, aw / (x1 - x0), ah / (y1 - y0));
    return d3.zoomIdentity.translate(ins.left + aw / 2 - k * (x0 + x1) / 2, ins.top + ah / 2 - k * (y0 + y1) / 2).scale(k);
  }

  // Run the counter from the year on screen to `to`, recolouring the map every year and
  // holding briefly on each timeline node passed (the engine's state follows the nodes).
  async runTo(to, token, ms = null) {
    const from = this.year;
    if (to === from) { this.showYear(to); return token === this.token; }
    const nodes = this.trade.frames.map(f => f.year).filter(y => y > Math.min(from, to) && y < Math.max(from, to));
    let y = from;
    for (const stop of [...nodes, to]) {
      const span = Math.abs(stop - y);
      const dur = reducedMotion() ? 0 : ms ?? Math.max(600, span * this.timing.yearMs);
      if (!(await this.runYears(y, stop, dur, v => this.showYear(v, true)))) return false;
      y = stop;
      this.showYear(stop);
      if (stop !== to && this.timing.nodeMs && !(await this.wait(reducedMotion() ? 300 : this.timing.nodeMs, token))) return false;
    }
    return token === this.token;
  }

  // The year on screen: map colours, tags, and the engine state on a timeline node.
  showYear(v, running = false) {
    const year = Math.round(v);
    if (year === this.year && running) return;
    this.year = year;
    const node = this.trade.frames.some(f => f.year === year);
    if (node && this.app.state.year !== year) this.app.setYear(year);
    this.trade.paint(year);
    this.app.el.year.textContent = year;
    this.app.root.dataset.storyYear = year;
    this.drawTags();
  }

  async beat(beat, token) {
    const app = this.app;
    const alive = () => token === this.token;
    this.current = null;
    this.clearTags();
    this.fillCard(beat);
    this.el.phase.textContent = '';
    // Camera first, then the counter runs to the beat's year under it.
    if (!(await this.camera(beat.camera || 'world')) && !alive()) return false;
    if (!(await this.runTo(beat.year, token))) return false;
    app.root.classList.add('is-story-beat');
    this.current = beat;
    this.drawTags();
    this.drawOutlines(beat);
    if (beat.territories) app.root.classList.add('is-a2-territories');
    this.pin(beat);
    this.el.card.classList.add('is-on');
    this.el.card.scrollTop = 0;
    this.el.phase.textContent = beat.to ? 'Reading' : '';
    if (!(await this.wait(reducedMotion() ? Math.max(8000, beat.readMs || 0) : beat.readMs || this.timing.readMs, token, true))) return false;
    if (beat.to) {
      this.el.phase.textContent = `${beat.year} → ${beat.to}`;
      this.el.next.hidden = true;
      this.setRing(1);
      if (!(await this.runTo(beat.to, token, reducedMotion() ? 0 : this.timing.changeMs))) return false;
      this.el.next.hidden = false;
      this.el.phase.textContent = '';
      if (!(await this.wait(this.timing.afterMs, token, true))) return false;
    }
    this.hideBeat();
    this.current = null;
    this.clearTags();
    this.fadeOverlays(400);
    app.root.classList.remove('is-a2-territories');
    return true;
  }

  // Tags: each listed country with its share for the year on screen; places by name.
  drawTags() {
    const beat = this.current;
    this.clearTags();
    if (!beat) return;
    for (const id of beat.tags || []) {
      const c = this.app.byId.get(id);
      if (!c) continue;
      const st = this.trade.status(c, this.year);
      const v = st.kind === 'share' || st.kind === 'zero' ? pct(st.value) : st.kind === 'nodata' ? 'no data' : '—';
      this.tag(c.label, `${c.name} · ${v}`);
    }
    for (const p of beat.places || []) {
      this.tag(p.at, p.label, true);
      // A place name that would run off the right edge sits left of its point.
      const node = this.layer.lastElementChild;
      if (node?.classList.contains('story-tag') && node.getBoundingClientRect().right > this.app.root.getBoundingClientRect().right - 8) node.classList.add('is-flip');
    }
  }

  // Outlines: the countries at or above 25% that year ('quarter'), or a list of ids.
  drawOutlines(beat) {
    if (!beat.outline) return;
    const app = this.app;
    const list = beat.outline === 'quarter' ? this.trade.atLeast(0.25, this.year) : beat.outline.map(id => app.byId.get(id)).filter(Boolean);
    if (!list.length) return;
    const wrap = this.group.append('g').attr('class', `a2-outlines${beat.outline === 'quarter' ? ' is-quarter' : ' is-named'}`);
    wrap.selectAll('path').data(list).join('path').attr('class', 'a2-outline').attr('d', c => app.path(c.feature))
      .style('animation-delay', (c, i) => `${i * 90}ms`);
    this.overlays.push({ wrap, mask: null, beat });
  }
}
