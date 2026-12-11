// ─────────────────────────────────────────────────────────────────────────────
// Map of Decolonization — shared prototype core (AI-assisted frontend, round 1).
// One engine, seven themes. The engine owns state, camera, markers, cards and the
// timeline; a theme owns colours, textures, typography, camera feel and card look.
// ─────────────────────────────────────────────────────────────────────────────
import {
  DEMO_LABEL, SCENE_YEAR, KEYFRAMES, ACT2_START, ACTS, POWERS, SETTLER,
  REGIONS, REGION_GROUPS, EVENTS, statusFor, regionOf,
} from './demo-data.js';
import { HistoricalMap } from './historical-map.js';
import { Story } from './story.js';
import { TradeLayer } from './act2.js';
import { Credits } from './credits.js';
import { StoryIndex } from './story-index.js';

const d3 = window.d3;
const topojson = window.topojson;

// Defaults a theme can override (deep-merged one level).
const DEFAULTS = {
  projection: () => d3.geoEqualEarth(),
  // Screen insets the world view should avoid (header, timeline, legend…).
  worldInsets: { top: 70, right: 20, bottom: 110, left: 20 },
  regionInsets: { top: 90, right: 40, bottom: 130, left: 40 },
  // Where the card may live (insets from the stage edge).
  cardInsets: { top: 70, right: 16, bottom: 110, left: 16 },
  camera: {
    duration: 'auto',        // ms or 'auto' (scaled van Wijk path length)
    speed: 1.0,              // multiplier for 'auto'
    minDuration: 800,
    maxDuration: 1700,
    ease: d3.easeCubicInOut,
    rho: 1.25,               // van Wijk curvature: higher = more zoom-out mid-flight
    interpolate: null,       // null → d3.interpolateZoom.rho(rho); or a d3 interpolator factory
    maxScale: 9,
    clickBias: 0.35,         // 0 = centre on the click, 1 = centre on the region frame
    backDuration: null,      // ms for flying home; null = same rule as flying in
    cardPanDuration: 450,
  },
  card: {
    connector: 'line',       // 'line' | 'elbow' | 'curve' | 'none'
    gap: 28,                 // px between marker and card
    sides: ['left', 'right', 'top', 'bottom'],
    sheetBreakpoint: 640,    // stage width below which the card becomes a bottom sheet
    sheetMaxRatio: 0.52,
  },
  labels: { countries: true, minArea: 6, regions: true },
  // Playback: every frame (the first one too) is held in full. The hold clock starts only
  // once the frame is actually on screen (Act I: the history layer reports the frame for the
  // current year as shown and its transition finished; Act II / no history: at once), so a
  // slow network never eats reading time. readyCap stops a failed or stalled load from stalling
  // play: while the frame is still downloading (bytes arrived within the last readyCap ms) the
  // wait goes on, with the play state 'wait' and the layer's "Loading …" note on screen.
  // keyYears get historyKeyHold on the source map; keyYearsAct2 in Act II (none: demo trade has
  // no marked key year). transition is read by the history layer for its frame switch.
  timing: {
    hold: 4000, keyHold: 6000, historyHold: 2300, historyKeyHold: 3500,
    keyYears: [1763, 1914, 1960, 1991], keyYearsAct2: [],
    transition: 1000, readyCap: 15000, finaleHold: 2200, rewind: 1400, resumeAfterAct: 600,
  },
  text: {
    title: 'Map of Decolonization',
    worldHint: 'Click a region or an event point to fly in.',
    regionHint: 'Click a marker to open its event.',
    emptyRegionHint: 'No demo events in this region.',
    overviewHint: 'Click a marker or a country to zoom into its region.',
    back: 'Back to world',
    sceneNote: 'Demo data · every year shows the same 1960 demo layer',
    finale: 'Is it over?',
  },
};

function merge(base, over) {
  const out = { ...base };
  for (const k of Object.keys(over || {})) {
    const v = over[k];
    out[k] = (v && typeof v === 'object' && !Array.isArray(v) && typeof v !== 'function' && base[k] && typeof base[k] === 'object')
      ? { ...base[k], ...v } : v;
  }
  return out;
}

const html = (strings, ...vals) => strings.reduce((a, s, i) => a + s + (i < vals.length ? vals[i] : ''), '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));


// Act I story cards as map entries: the card's place (origin), the smallest Act I region that
// holds it, and the keyframe the card leads into. The card text is the author's, as in the story.
function act1Events(story, regions) {
  const own = regions.filter(r => !r.legacy && !r.overview && r.bbox);
  const regionAt = ([lon, lat]) => own
    .filter(r => lon >= r.bbox[0] && lon <= r.bbox[2] && lat >= r.bbox[1] && lat <= r.bbox[3])
    .sort((a, b) => (a.bbox[2] - a.bbox[0]) * (a.bbox[3] - a.bbox[1]) - (b.bbox[2] - b.bbox[0]) * (b.bbox[3] - b.bbox[1]))[0];
  return story.beats.filter(b => b.origin && b.into && regionAt(b.origin)).map(b => {
    const [date] = (b.kicker || '').split(' · ');
    return {
      id: `a1-${b.id}`, beat: b.id, act: 1, year: b.into, regionId: regionAt(b.origin).id,
      lon: b.origin[0], lat: b.origin[1], title: b.title,
      short: (b.originLabel || b.title).split(' · ')[0], date: date || '', place: b.originLabel || '', kind: '',
      body: b.body || [], source: b.mapNote || '',
    };
  });
}

export class MapApp {
  constructor(root, theme, topo, init = {}) {
    this.root = root;
    this.theme = theme;
    this.cfg = merge(DEFAULTS, theme);
    this.cfg.camera = { ...DEFAULTS.camera, ...(theme.camera || {}) };
    this.cfg.card = { ...DEFAULTS.card, ...(theme.card || {}) };
    this.cfg.text = { ...DEFAULTS.text, ...(theme.text || {}) };
    this.cfg.labels = { ...DEFAULTS.labels, ...(theme.labels || {}) };
    this.cfg.timing = { ...DEFAULTS.timing, ...(theme.timing || {}) };
    this.listeners = [];

    this.topo = topo;
    const fc = topojson.feature(topo, topo.objects.countries);
    this.countries = fc.features.map(f => ({
      id: f.properties.id,
      name: f.properties.name,
      continent: f.properties.CONTINENT,
      subregion: f.properties.SUBREGION,
      label: [f.properties.LABEL_X, f.properties.LABEL_Y],
      feature: f,
    }));
    const legacy = REGIONS.filter(r => r.legacy);
    this.countries.forEach(c => {
      c.historyRegion = regionOf(c);
      c.region = legacy.find(r => r.subregions.includes(c.subregion))?.id || c.historyRegion;
    });
    this.byId = new Map(this.countries.map(c => [c.id, c]));
    this.borders = topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b);
    this.coast = topojson.mesh(topo, topo.objects.countries, (a, b) => a === b);
    this.regions = REGIONS.map(r => ({ ...r, countries: this.countries.filter(c =>
      r.overview ? REGION_GROUPS[r.overview].includes(c.historyRegion) : (r.legacy ? c.region : c.historyRegion) === r.id) }));
    this.regionById = new Map(this.regions.map(r => [r.id, r]));
    // Act II (act2.js): the author's trade data and story; its entries replace the demo events.
    this.trade = init.trade?.countries ? new TradeLayer(this, init.trade, init.act2Story) : null;
    // Story cards as map entries in free mode (author, 2026-12-10). Act I: each placed card
    // marks its place on the keyframe it leads into. Act II: each placed card from its year on.
    // Without story data each act keeps the demo events (engine tests, ?history=0).
    this.act1Events = init.story?.beats?.length ? act1Events(init.story, this.regions) : null;
    this.act2Events = this.trade?.events.length ? this.trade.events : null;
    this.events = [];
    this.eventById = new Map([...(this.act1Events || []), ...(this.act2Events || []), ...EVENTS].map(e => [e.id, e]));
    this.events = this.eventsFor();

    // A plain link opens at the start of the story (Act I, 1763); an explicit ?year= wins,
    // and Act II without a year opens at its first frame (1960).
    const act = init.act === 2 ? 2 : 1;
    const startFrames = act === 2 && this.trade ? this.trade.frames : KEYFRAMES;
    const year = startFrames.some(k => k.year === +init.year) ? +init.year : (act === 2 ? ACT2_START : KEYFRAMES[0].year);
    this.state = { act, year, view: 'world', regionId: null, cardId: null, flying: false, playing: false };
    this.playToken = 0;
    if (this.state.act === 2 && this.state.year < ACT2_START) this.state.year = ACT2_START;

    this.buildDom();
    this.buildMap();
    this.buildTimeline();
    this.renderLegend();
    this.applyColors();
    this.updateChrome();
    this.bindKeys();
    this.credits = new Credits(this);
    // Opening a territory card (history layer) or an event card pauses playback; Play then
    // continues from the year on screen. Closing a card never resumes by itself.
    this.on('territory', () => this.pause('card'));
    this.on('card-open', () => this.pause('card'));
    // The hold timer waits for the history layer's frame; remember which year it last reported.
    this.on('history-frame', e => { this.historyFrameYear = e.year; this.checkFrameReady?.(); });

    if (theme.mount) theme.mount(this.ctx());
    // Landing frames (including the theme's own framing) never leave bare paper above or
    // below the map, and on phone they make room for the Act I details sheet.
    const themedRT = this.regionTransform.bind(this);
    this.regionTransform = (id, focus) => this.clampToSphere(themedRT(id, focus));
    if (init.history?.frames && Object.keys(init.history.frames).length) {
      this.history = new HistoricalMap(this, init.history);
      // Story mode (story.js): Play on the first Act I frame runs the narrated sequence.
      if (init.story?.beats?.length) this.story = new Story(this, init.story);
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.setupGuided(!!init.guided && !!this.story);
    this.refreshEvents();
    this.storyIndex = new StoryIndex(this, init.story, init.act2Story);
    // Act II layer (act2.js): readout, territory marks, story; placed on the fitted projection.
    this.trade?.mount();

    if (init.region && this.regionById.has(init.region)) {
      if (init.fly) setTimeout(() => this.flyToRegion(init.region, null), 450);
      else this.flyToRegion(init.region, null, { instant: true });
    }
    this.root.classList.add('is-ready');
    // Opening (story.js): a plain link to Act I plays the era card and empire tour once.
    if (init.intro && this.story) setTimeout(() => this.story.intro(), 350);
  }

  // ── Public context handed to theme hooks ───────────────────────────────────
  ctx() {
    return {
      app: this, d3, topojson, topo: this.topo, root: this.root, svg: this.svg, defs: this.defs, layers: this.layers,
      projection: this.projection, path: this.path, state: this.state,
      countries: this.countries, regions: this.regions, events: this.events,
      powers: POWERS, settler: SETTLER, acts: ACTS, keyframes: KEYFRAMES,
      width: this.width, height: this.height, transform: this.transform || d3.zoomIdentity,
      flyToRegion: (...a) => this.flyToRegion(...a), openCard: id => this.openCard(id),
      closeCard: () => this.closeCard(), backToWorld: () => this.backToWorld(),
      on: fn => this.listeners.push(fn), esc,
    };
  }

  // Subscribe to one event type (or '*' for all); returns an unsubscribe function.
  // Note: an extra field named `state` (e.g. history-frame's 'ready') replaces the state copy.
  on(type, fn) {
    const wrapped = payload => { if (type === '*' || payload.type === type) fn(payload); };
    this.listeners.push(wrapped);
    return () => { const i = this.listeners.indexOf(wrapped); if (i >= 0) this.listeners.splice(i, 1); };
  }

  emit(type, extra) {
    if (type === 'year' || type === 'act') this.refreshEvents();
    const payload = { type, state: { ...this.state }, ...extra };
    [...this.listeners].forEach(fn => fn(payload));
    if (this.theme.onState) this.theme.onState(payload, this.ctx());
    try {
      window.parent?.postMessage({ source: 'mod-proto', type, state: {
        act: this.state.act, year: this.state.year, region: this.state.regionId, view: this.state.view, card: this.state.cardId,
      } }, '*');
    } catch (_) { /* not framed */ }
  }

  // ── DOM skeleton ───────────────────────────────────────────────────────────
  buildDom() {
    const t = this.cfg.text;
    this.root.classList.add('mod-app');
    this.root.dataset.theme = this.theme.id;
    this.root.innerHTML = html`
      <div class="mod-stage">
        <svg class="mod-map" role="img" aria-label="Interactive world map, demo data">
          <defs></defs>
          <g class="mod-viewport">
            <g class="layer layer-under"></g>
            <path class="mod-sphere"></path>
            <path class="mod-graticule"></path>
            <g class="layer layer-land"></g>
            <g class="layer layer-settler"></g>
            <path class="mod-borders"></path>
            <path class="mod-coast"></path>
            <g class="layer layer-region"></g>
            <g class="layer layer-maplabels"></g>
            <g class="layer layer-custom"></g>
          </g>
          <g class="mod-overlay">
            <g class="layer layer-labels"></g>
            <g class="layer layer-markers"></g>
            <g class="layer layer-overlay-custom"></g>
          </g>
        </svg>
        <svg class="mod-connector" aria-hidden="true"><path class="mod-connector-path"></path><circle class="mod-connector-end" r="3"></circle></svg>
        <div class="mod-card-layer"></div>
      </div>
      <header class="mod-header">
        <div class="mod-title">${esc(t.title)}</div>
        <div class="mod-subtitle">${esc(this.theme.name || '')}</div>
        <span class="mod-demo-badge">${DEMO_LABEL}</span>
      </header>
      <div class="mod-year" aria-live="polite">
        <span class="mod-year-kicker"></span>
        <span class="mod-year-value"></span>
        <span class="mod-year-act"></span>
      </div>
      <div class="mod-acts" role="group" aria-label="Choose act">
        <button type="button" class="mod-act-btn" data-act="1" aria-label="Act I, ${ACTS[1].title}"><span class="mod-act-short">Act I</span><span class="mod-act-title">${ACTS[1].title}</span></button>
        <button type="button" class="mod-act-btn" data-act="2" aria-label="Act II, ${ACTS[2].title}"><span class="mod-act-short">Act II</span><span class="mod-act-title">${ACTS[2].title}</span></button>
      </div>
      <div class="mod-region-nav-box">
      <span class="mod-region-nav-text" aria-hidden="true">World</span>
      <select class="mod-region-nav" aria-label="Focus map on region">
        <option value="">World</option>
        ${Object.entries(REGION_GROUPS).map(([group, ids]) => `<optgroup label="${esc(group)}">${ids.map(id => `<option value="${id}">${esc(this.regionById.get(id).name)}</option>`).join('')}</optgroup>`).join('')}
        ${this.regions.filter(r => r.legacy).map(r => `<option value="${r.id}" hidden disabled>${esc(r.name)}</option>`).join('')}
      </select>
      </div>
      <aside class="mod-legend" id="mod-legend" aria-label="Legend"></aside>
      <button type="button" class="mod-legend-toggle" aria-controls="mod-legend" aria-expanded="false"><span class="mod-legend-toggle-icon" aria-hidden="true"></span><span class="mod-legend-toggle-text">Legend</span></button>
      <div class="mod-timeline">
        <button type="button" class="mod-play" aria-label="Play timeline"><span class="mod-play-icon"></span><span class="mod-play-text">Play</span></button>
        <div class="mod-track" role="slider" tabindex="0" aria-label="Year">
          <div class="mod-track-rail"></div>
          <div class="mod-track-fill"></div>
          <div class="mod-ticks"></div>
          <div class="mod-thumb"></div>
        </div>
      </div>
      <div class="mod-scene-note">${esc(t.sceneNote)}</div>
      <div class="mod-region-banner" aria-live="polite">
        <div class="mod-region-name"></div>
        <div class="mod-region-hint"></div>
      </div>
      <div class="mod-world-hint">${esc(t.worldHint)}</div>
      <button type="button" class="mod-back"><span class="mod-back-icon" aria-hidden="true"></span><span class="mod-back-text">${esc(t.back)}</span></button>
      <div class="mod-finale" aria-live="assertive"><div class="mod-finale-text">${esc(t.finale)}</div></div>
    `;
    const $ = s => this.root.querySelector(s);
    this.el = {
      stage: $('.mod-stage'), svgNode: $('.mod-map'), cardLayer: $('.mod-card-layer'),
      connector: $('.mod-connector'), year: $('.mod-year-value'), yearKicker: $('.mod-year-kicker'), yearAct: $('.mod-year-act'),
      legend: $('.mod-legend'), timeline: $('.mod-timeline'), track: $('.mod-track'), ticks: $('.mod-ticks'),
      thumb: $('.mod-thumb'), fill: $('.mod-track-fill'), play: $('.mod-play'), back: $('.mod-back'),
      banner: $('.mod-region-banner'), regionName: $('.mod-region-name'), regionHint: $('.mod-region-hint'),
      finale: $('.mod-finale'), acts: this.root.querySelectorAll('.mod-act-btn'),
      legendToggle: $('.mod-legend-toggle'), regionNav: $('.mod-region-nav'), regionNavText: $('.mod-region-nav-text'),
    };
    this.el.back.addEventListener('click', () => this.backToWorld());
    this.el.regionNav.addEventListener('change', () => {
      this.history?.closeDetails();
      this.history?.closeChooser();
      const region = this.el.regionNav.value;
      this.syncRegionNav();
      if (region) this.flyToRegion(region);
      else this.backToWorld();
    });
    // Phone: the legend is folded away behind one button (outside .mod-legend, whose content
    // the theme and the history layer rewrite). Desktop always shows the legend.
    this.el.legendToggle.addEventListener('click', e => { e.stopPropagation(); this.setLegendOpen(!this.root.classList.contains('is-legend-open')); });
    this.el.acts.forEach(b => b.addEventListener('click', () => { if (+b.dataset.act !== this.state.act && this.guidedBlock()) return; this.setAct(+b.dataset.act); }));
  }

  // ── Map ────────────────────────────────────────────────────────────────────
  buildMap() {
    this.svg = d3.select(this.el.svgNode);
    this.defs = this.svg.select('defs');
    this.viewport = this.svg.select('.mod-viewport');
    this.overlay = this.svg.select('.mod-overlay');
    this.layers = {
      under: this.svg.select('.layer-under'), land: this.svg.select('.layer-land'),
      settler: this.svg.select('.layer-settler'), region: this.svg.select('.layer-region'),
      maplabels: this.svg.select('.layer-maplabels'), custom: this.svg.select('.layer-custom'),
      labels: this.svg.select('.layer-labels'), markers: this.svg.select('.layer-markers'),
      overlayCustom: this.svg.select('.layer-overlay-custom'),
      sphere: this.svg.select('.mod-sphere'), graticule: this.svg.select('.mod-graticule'),
      borders: this.svg.select('.mod-borders'), coast: this.svg.select('.mod-coast'),
    };
    this.projection = this.cfg.projection();
    this.path = d3.geoPath(this.projection);

    // Default patterns (themes may redefine the same ids in defs()).
    this.defs.html(`
      <pattern id="pat-settler" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" class="pat-settler-line"></line></pattern>
      <pattern id="pat-nodata" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(-45)">
        <rect width="5" height="5" class="pat-nodata-bg"></rect><line x1="0" y1="0" x2="0" y2="5" class="pat-nodata-line"></line></pattern>
    `);
    if (this.theme.defs) this.theme.defs(this.defs, this.ctx());

    this.landSel = this.layers.land.selectAll('path.country')
      .data(this.countries, d => d.id).join('path')
      .attr('class', d => `country${d.region ? ' has-region' : ''}`)
      .attr('data-id', d => d.id)
      .attr('data-region', d => d.region || '')
      .on('click', (e, d) => this.onCountryClick(e, d))
      .on('pointerenter', (e, d) => { if (!this.root.dataset.history) this.setHover(d.region); })
      .on('pointerleave', () => this.setHover(null));
    this.landSel.append('title').text(d => d.name);

    this.settlerSel = this.layers.settler.selectAll('path.settler')
      .data(this.countries.filter(c => SETTLER.includes(c.id)), d => d.id).join('path')
      .attr('class', 'settler').attr('fill', 'url(#pat-settler)');

    this.regionSel = this.layers.region.selectAll('path.region-shape')
      .data(this.regions, d => d.id).join('path')
      .attr('class', 'region-shape').attr('data-region', d => d.id);

    this.labelSel = this.layers.labels.selectAll('g.label')
      .data([
        ...(this.cfg.labels.regions ? this.regions.filter(r => r.legacy || r.countries.some(c => c.region === r.id)).map(r => ({ kind: 'region', id: r.id, region: r.id, text: r.name, lonlat: r.label })) : []),
        ...(this.cfg.labels.countries ? this.countries.filter(c => c.region).map(c => ({ kind: 'country', id: c.id, region: c.region, text: c.name, lonlat: c.label, c })) : []),
      ]).join('g')
      .attr('class', d => `label label-${d.kind}`)
      .attr('data-region', d => d.region);
    this.labelSel.append('text').text(d => d.text);

    this.buildMarkers();

    // Zoom behaviour: users can also pan / wheel-zoom freely.
    this.zoom = d3.zoom()
      .scaleExtent([1, this.cfg.camera.maxScale * 1.6])
      .on('zoom', e => this.onZoom(e.transform));
    if (this.cfg.camera.interpolate) this.zoom.interpolate(this.cfg.camera.interpolate);
    else this.zoom.interpolate(d3.interpolateZoom.rho(this.cfg.camera.rho));
    this.svg.call(this.zoom).on('dblclick.zoom', null);
    this.svg.on('click.bg', e => {
      if (e.defaultPrevented) return;
      if (e.target.closest && (e.target.closest('.country') || e.target.closest('.marker'))) return;
      if (this.state.cardId) this.closeCard();
    });
  }

  buildMarkers() {
    this.markerSel = this.layers.markers.selectAll('g.marker')
      .data(this.events, d => d.id).join('g')
      .attr('class', 'marker').attr('data-id', d => d.id).attr('data-region', d => d.regionId)
      .attr('data-kind', d => d.kind)
      .attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', d => `${d.title}, ${d.date}`)
      .on('click', (e, d) => { e.stopPropagation(); this.onMarkerClick(d); })
      .on('keydown', (e, d) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.onMarkerClick(d); } });
    if (this.theme.renderMarker) this.theme.renderMarker(this.markerSel, this.ctx());
    else this.defaultMarker(this.markerSel);
  }

  // Which entries this act and year show. Story entries wait for free mode (guided viewing).
  eventsFor() {
    const { act, year } = this.state || {};
    if (act === 2) {
      if (!this.act2Events) return EVENTS;
      return this.guided ? [] : this.act2Events.filter(e => !(e.year > year));
    }
    // Act I with source frames never shows the engine's demo events (only ?history=0 does).
    if (!this.act1Events) return this.history ? [] : EVENTS;
    return this.guided ? [] : this.act1Events.filter(e => e.year === year);
  }

  // Rebuild the marks when the set changes (year, act, end of guided viewing).
  refreshEvents() {
    if (!this.layers?.markers) return;
    const list = this.eventsFor();
    if (list.map(e => e.id).join() === this.events.map(e => e.id).join()) return;
    if (this.state.cardId && !list.some(e => e.id === this.state.cardId)) this.closeCard({ silent: true });
    this.events = list;
    this.layers.markers.selectAll('g.marker').remove();
    this.buildMarkers();
    this.markerSel.each(d => { d.xy = this.projection([d.lon, d.lat]); });
    if (this.transform) this.onZoom(this.transform);
    this.updateChrome();
  }

  defaultMarker(sel) {
    sel.append('circle').attr('class', 'marker-hit').attr('r', 20);
    sel.append('circle').attr('class', 'marker-pulse').attr('r', 9);
    sel.append('circle').attr('class', 'marker-dot').attr('r', 5);
    sel.append('text').attr('class', 'marker-label').attr('x', 12).attr('y', 4).text(d => d.short);
  }

  resize() {
    const r = this.el.stage.getBoundingClientRect();
    this.width = Math.max(320, r.width);
    this.height = Math.max(320, r.height);
    this.root.classList.toggle('is-narrow', this.width < this.cfg.card.sheetBreakpoint);
    const ins = this.insets('worldInsets');
    this.projection.fitExtent([[ins.left, ins.top], [this.width - ins.right, this.height - ins.bottom]], { type: 'Sphere' });
    this.svg.attr('viewBox', `0 0 ${this.width} ${this.height}`).attr('width', this.width).attr('height', this.height);
    this.el.connector.setAttribute('viewBox', `0 0 ${this.width} ${this.height}`);
    this.zoom.extent([[0, 0], [this.width, this.height]])
      .translateExtent([[-this.width * 0.6, -this.height * 0.6], [this.width * 1.6, this.height * 1.6]]);
    this.redrawGeometry();
    if (this.theme.decorate) { this.layers.custom.selectAll('*').remove(); this.layers.under.selectAll('*').remove(); this.theme.decorate(this.ctx()); }
    // Restore camera for the current view.
    if (this.state.view === 'region' && this.state.regionId) {
      this.stopCamera();
      this.svg.call(this.zoom.transform, this.regionTransform(this.state.regionId, this.lastFocus));
    } else {
      this.svg.call(this.zoom.transform, d3.zoomIdentity);
    }
    if (this.state.cardId) this.positionCard(true);
    this.history?.redraw();
  }

  insets(key) {
    const v = typeof this.cfg[key] === 'function' ? this.cfg[key](this.width, this.height, this.root.classList.contains('is-narrow')) : this.cfg[key];
    return { top: 0, right: 0, bottom: 0, left: 0, ...v };
  }

  redrawGeometry() {
    const p = this.path;
    this.layers.sphere.attr('d', p({ type: 'Sphere' }));
    this.layers.graticule.attr('d', p(d3.geoGraticule10()));
    this.landSel.attr('d', d => p(d.feature));
    this.settlerSel.attr('d', d => p(d.feature));
    this.layers.borders.attr('d', p(this.borders));
    this.layers.coast.attr('d', p(this.coast));
    this.regionSel.attr('d', r => p({ type: 'FeatureCollection', features: r.countries.map(c => c.feature) }));
    // project anchors once per resize
    this.labelSel.each(d => { d.xy = this.projection(d.lonlat); });
    this.labelSel.each(d => { if (d.kind === 'country') d.area = p.area(d.c.feature); });
    this.markerSel.each(d => { d.xy = this.projection([d.lon, d.lat]); });
  }

  // ── Camera ────────────────────────────────────────────────────────────────
  onZoom(t) {
    this.transform = t;
    this.viewport.attr('transform', t);
    this.setZoomVars(t.k);
    const minArea = this.cfg.labels.minArea;
    this.labelSel.attr('transform', d => d.xy ? `translate(${t.applyX(d.xy[0])},${t.applyY(d.xy[1])})` : null)
      .classed('is-big-enough', d => d.kind !== 'country' || (d.area || 0) * t.k * t.k > minArea * 400);
    this.markerSel.attr('transform', d => d.xy ? `translate(${t.applyX(d.xy[0])},${t.applyY(d.xy[1])})` : null);
    if (this.state.cardId) this.positionCard();
    if (this.theme.onZoom) this.theme.onZoom(t, this.ctx());
    this.history?.positionLabels();
  }

  // --k / --inv-k (CSS zoom vars). Written on the app root, an inherited custom property
  // restyles every node of the page (3 000+ map paths and labels, ~18 ms a frame in a flight).
  // Each frame they go only to the map layers that may read them (the direct children of the
  // viewport and the overlay, minus the big layers that never do); the root copy follows once
  // the motion pauses, for any other reader.
  setZoomVars(k) {
    const K = k.toFixed(3), inv = (1 / k).toFixed(4);
    const skip = '.history-shapes, .history-labels, .story-overlays, .layer-land, .layer-settler, .layer-labels, .layer-markers';
    for (const parent of [this.viewport.node(), this.overlay.node()]) {
      for (const node of parent.children) {
        if (node.matches(skip)) continue;
        node.style.setProperty('--k', K);
        node.style.setProperty('--inv-k', inv);
      }
    }
    clearTimeout(this.zoomVarTimer);
    this.zoomVarTimer = setTimeout(() => {
      this.root.style.setProperty('--k', K);
      this.root.style.setProperty('--inv-k', inv);
    }, 160);
  }

  regionTransform(regionId, focusLonLat) {
    const r = this.regionById.get(regionId);
    // A theme may give a tighter camera frame for narrow screens (narrowRegionBBox[regionId]).
    const narrowBox = this.root.classList.contains('is-narrow') && this.cfg.narrowRegionBBox?.[regionId];
    const [w, s, e, n] = narrowBox || r.bbox;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const lon = w + (e - w) * i / 12, lat = s + (n - s) * i / 12;
      pts.push([lon, s], [lon, n], [w, lat], [e, lat]);
    }
    const xy = pts.map(p => this.projection(p)).filter(Boolean);
    const x0 = d3.min(xy, p => p[0]), x1 = d3.max(xy, p => p[0]);
    const y0 = d3.min(xy, p => p[1]), y1 = d3.max(xy, p => p[1]);
    const ins = this.insets('regionInsets');
    const aw = this.width - ins.left - ins.right, ah = this.height - ins.top - ins.bottom;
    const k = Math.max(1, Math.min(this.cfg.camera.maxScale, Math.min(aw / (x1 - x0), ah / (y1 - y0))));
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (focusLonLat) {
      const f = this.projection(focusLonLat);
      if (f) {
        const b = this.cfg.camera.clickBias;
        cx = f[0] * (1 - b) + cx * b; cy = f[1] * (1 - b) + cy * b;
        // keep the whole frame mostly in view: clamp centre to the frame's inner box
        const hx = Math.max(0, (x1 - x0) / 2 - aw / k / 2), hy = Math.max(0, (y1 - y0) / 2 - ah / k / 2);
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        const slackX = aw / k * 0.18, slackY = ah / k * 0.18;
        cx = Math.max(mx - hx - slackX, Math.min(mx + hx + slackX, cx));
        cy = Math.max(my - hy - slackY, Math.min(my + hy + slackY, cy));
      }
    }
    const tx = ins.left + aw / 2 - k * cx, ty = ins.top + ah / 2 - k * cy;
    return d3.zoomIdentity.translate(tx, ty).scale(k);
  }

  clampToSphere(T) {
    if (!T || !this.path) return T;
    const ins = this.insets('regionInsets');
    let top = ins.top, bottom = this.height - ins.bottom;
    let { x: tx, y: ty } = T;
    const k = T.k;
    // Phone + open Act I details sheet: centre the target in the strip above the sheet.
    const sheet = this.root.classList.contains('is-narrow') && this.root.classList.contains('has-history-details')
      ? parseFloat(getComputedStyle(this.root).getPropertyValue('--history-details-h')) || 0 : 0;
    if (sheet > 0) {
      const newBottom = Math.max(top + 120, Math.min(bottom, this.height - sheet - 84));
      ty -= ((top + bottom) - (top + newBottom)) / 2;
      bottom = newBottom;
    }
    const [[x0, y0], [x1, y1]] = this.path.bounds({ type: 'Sphere' });
    const sTop = ty + k * y0, sBottom = ty + k * y1;
    if (sBottom - sTop <= bottom - top) {
      if (sTop < top) ty += top - sTop;
      else if (sBottom > bottom) ty -= sBottom - bottom;
    } else if (sTop > top) ty -= sTop - top;
    else if (sBottom < bottom) ty += bottom - sBottom;
    const sLeft = tx + k * x0, sRight = tx + k * x1;
    if (sRight - sLeft > this.width) {
      if (sLeft > 0) tx -= sLeft;
      else if (sRight < this.width) tx += this.width - sRight;
    }
    if (tx === T.x && ty === T.y) return T;
    return d3.zoomIdentity.translate(tx, ty).scale(k);
  }

  flightDuration(from, to, isBack) {
    const c = this.cfg.camera;
    const fixed = isBack && c.backDuration != null ? c.backDuration : c.duration;
    if (typeof fixed === 'number') return fixed;
    const i = d3.interpolateZoom.rho(c.rho)(
      [(this.width / 2 - from.x) / from.k, (this.height / 2 - from.y) / from.k, this.width / from.k],
      [(this.width / 2 - to.x) / to.k, (this.height / 2 - to.y) / to.k, this.width / to.k]);
    return Math.max(c.minDuration, Math.min(c.maxDuration, i.duration * 0.75 / c.speed));
  }

  animateTo(T, { duration, isBack } = {}) {
    const from = this.transform || d3.zoomIdentity;
    // Reduced motion: the camera jumps (a very short move keeps the start/end hooks in order).
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = still ? 1 : (duration ?? this.flightDuration(from, T, isBack));
    const token = (this.flightToken = (this.flightToken || 0) + 1);
    this.stopCamera();
    this.setFlying(true);
    this.root.dataset.flight = isBack ? 'out' : 'in';
    if (this.theme.onFlyStart) this.theme.onFlyStart({ from, to: T, duration: ms, isBack }, this.ctx());
    return new Promise(resolve => {
      this.svg.transition('fly').duration(ms).ease(this.cfg.camera.ease)
        .call(this.zoom.transform, T)
        .on('end', () => {
          if (token !== this.flightToken) return resolve(false);
          this.setFlying(false); if (this.theme.onFlyEnd) this.theme.onFlyEnd({ isBack }, this.ctx()); resolve(true);
        })
        .on('interrupt', () => { if (token === this.flightToken) this.setFlying(false); resolve(false); });
    });
  }

  stopCamera() { this.svg.interrupt('fly').interrupt('nudge').interrupt(); }

  setFlying(on) {
    this.state.flying = on;
    this.root.classList.toggle('is-flying', on);
    if (!on) this.root.classList.toggle('is-landed', this.state.view === 'region');
    else this.root.classList.remove('is-landed');
  }

  async flyToRegion(regionId, focusLonLat, opts = {}) {
    if (!this.regionById.has(regionId)) return;
    const sameRegion = this.state.regionId === regionId && this.state.view === 'region';
    if (this.state.cardId) this.closeCard({ silent: true });
    this.lastFocus = focusLonLat || null;
    this.state.view = 'region';
    this.state.regionId = regionId;
    this.updateChrome();
    this.foldPhoneLegendForMarkers();
    this.emit('region', { regionId });
    const T = this.regionTransform(regionId, focusLonLat);
    if (opts.instant) {
      this.stopCamera();
      this.svg.call(this.zoom.transform, T);
      this.setFlying(false);
      return;
    }
    if (sameRegion && !focusLonLat) return;
    await this.animateTo(T);
  }

  async backToWorld() {
    if (this.state.cardId) this.closeCard({ silent: true });
    this.state.view = 'world';
    this.state.regionId = null;
    this.lastFocus = null;
    this.updateChrome();
    this.emit('world');
    await this.animateTo(d3.zoomIdentity, { isBack: true });
  }

  // ── Interaction ───────────────────────────────────────────────────────────
  onCountryClick(e, d) {
    if (e.defaultPrevented) return;
    e.stopPropagation();
    const historical = !!this.root.dataset.history;
    const regionId = historical ? d.historyRegion : d.region;
    if (!regionId) return;
    if (historical) this.history?.closeDetails();
    if (this.state.cardId) this.closeCard();
    if (this.state.view === 'region' && this.state.regionId === regionId) return;
    // Act II in a region whose own list holds the country (an Act I region carried over, or
    // picked from the menu): the camera stays, as for any click inside the current region.
    // (An overview such as All Africa still zooms in to the country's region.)
    const here = this.state.view === 'region' && this.regionById.get(this.state.regionId);
    if (here && !here.overview && here.countries.includes(d)) return;
    // Act I: in a region, a click on land with no record only closes the card; the camera
    // stays put so consecutive clicks never jump to a neighbouring region. Fly from world only.
    if (historical && this.state.view === 'region') return;
    const [mx, my] = d3.pointer(e, this.el.svgNode);
    const t = this.transform || d3.zoomIdentity;
    const lonlat = this.projection.invert([t.invertX(mx), t.invertY(my)]);
    this.flyToRegion(regionId, lonlat);
  }

  // Is a demo event local to a region (default: the current one)? Its own region, or, in Act II,
  // an Act I region that lies inside the event's combined demo region (Central Africa within
  // Central & Southern Africa, West Asia within North Africa & West Asia) when the event lies in
  // that region's frame, so those markers are live tab stops and open in place instead of leaving the region a dead end.
  isLocalEvent(ev, r = this.state.regionId && this.regionById.get(this.state.regionId)) {
    if (!r || !ev) return false;
    if (ev.regionId === r.id) return true;
    return this.inCombinedFrame(ev.regionId, [ev.lon, ev.lat], r);
  }

  // Act II only: does a point of the combined demo region `id` lie in the frame of the Act I
  // region r inside it? (the rule isLocalEvent and isLocalCountry share)
  inCombinedFrame(id, [lon, lat], r) {
    const c = this.state.act === 2 && this.regionById.get(id);
    if (!c?.legacy || r.legacy || r.overview || !r.subregions.length || !r.subregions.every(sub => c.subregions.includes(sub))) return false;
    const [w, s, e, n] = r.bbox;
    return lon >= w && lon <= e && lat >= s && lat <= n;
  }

  // Is a country (land / its name) part of region r? Its own region, or, in Act II, a country
  // of the combined demo region around r whose label point lies in r's frame, so an Act I
  // region carried into Act II (North Africa, Central Africa…) names its countries.
  isLocalCountry(c, r) {
    if (!r || !c) return false;
    if (c.region === r.id) return true;
    return this.inCombinedFrame(c.region, c.label, r);
  }

  // An overview (All Africa): the demo events of its member regions, each reached by a click.
  overviewEvents(r) {
    if (!r?.overview) return [];
    const members = (REGION_GROUPS[r.overview] || []).filter(id => id !== r.id).map(id => this.regionById.get(id)).filter(Boolean);
    return this.events.filter(e => members.some(m => this.isLocalEvent(e, m)));
  }

  onMarkerClick(ev) {
    const local = this.state.view === 'region' && this.isLocalEvent(ev) && !this.state.flying;
    if (!local) { this.flyToRegion(ev.regionId, [ev.lon, ev.lat]); return; }
    if (this.state.cardId === ev.id) return;
    this.openCard(ev.id);
  }

  setHover(regionId) {
    if (this.hoverRegion === regionId) return;
    this.hoverRegion = regionId;
    this.landSel.classed('is-hover', d => !!regionId && d.region === regionId);
    this.regionSel.classed('is-hover', d => d.id === regionId);
    this.root.dataset.hover = regionId || '';
  }

  // Focus rings follow the input that moved focus. An element focused while the pointer was
  // last used (a click or tap, or script running from one: a card opened from a map label,
  // a legend key refocused after a rebuild) gets .is-pointer-focus until it loses focus, and
  // the stylesheets draw no :focus-visible ring on it. Chrome alone would ring a button
  // focused from a non-focusable label, and any focused element once a key is pressed.
  // Keyboard focus (Tab, Enter on a key, Escape back to a marker) keeps its ring.
  bindFocusMode() {
    const doc = this.root.ownerDocument;
    this.pointerFocus = false;
    this.quietFocus = false;
    doc.addEventListener('pointerdown', () => { this.pointerFocus = true; }, true);
    doc.addEventListener('keydown', e => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) this.pointerFocus = false; }, true);
    doc.addEventListener('focusin', e => {
      if (this.pointerFocus || this.quietFocus) e.target.classList?.add('is-pointer-focus');
    }, true);
    doc.addEventListener('focusout', e => e.target.classList?.remove('is-pointer-focus'), true);
  }

  // True while focus is moving for a pointer action (no ring, no keyboard-only preview).
  isPointerFocus() { return this.pointerFocus || this.quietFocus; }

  // Focus without a ring, for script focus that stands in for a pointer action.
  focusQuietly(node) {
    if (!node?.focus) return;
    this.quietFocus = true;
    try { node.focus({ preventScroll: true, focusVisible: false }); } finally { this.quietFocus = false; }
  }

  bindKeys() {
    this.bindFocusMode();
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (this.history?.closeDetails(true)) return;
        if (this.history?.dismissPowerPreview?.()) return;
        if (this.state.cardId) this.closeCard();
        else if (this.state.view === 'region') this.backToWorld();
      }
      // ← / → step through the frames from anywhere on the page (and stop playback). The
      // timeline and the territory buttons handle their own arrows (they preventDefault);
      // form controls and text keep theirs.
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.defaultPrevented
        && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey
        && !e.target.closest?.('input, select, textarea, [contenteditable], .mod-track, .history-territory')) {
        e.preventDefault();
        if (this.guidedBlock()) return;
        this.step(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
  }

  // ── Guided viewing (author, 2026-12-10) ─────────────────────
  // On every load of a plain link the timeline only moves with Play, through the story, until the Act II
  // ending (or "Skip to free mode"). The map of the year on screen stays open meanwhile: regions,
  // territories and the key all work; only other years and the act switch wait.
  setupGuided(on) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mod-free-skip';
    button.textContent = 'Skip to free mode';
    button.addEventListener('click', () => this.skipToFree());
    this.el.timeline.append(button);
    this.el.freeSkip = button;
    this.guided = false;
    if (on) { this.guided = true; this.root.classList.add('is-guided'); }
  }

  // True (and a nudge) when a free move through time is not yet allowed.
  guidedBlock() {
    if (!this.guided) return false;
    this.story?.toast('Press Play to continue, or Skip to free mode');
    return true;
  }

  endGuided() {
    if (!this.guided) return;
    this.guided = false;
    this.root.classList.remove('is-guided');
    this.refreshEvents();
    this.emit('guided-end');
  }

  skipToFree() {
    if (this.story?.active) this.story.skip();
    if (this.trade?.story?.active) this.trade.story.skip();
    this.stop();
    this.endGuided();
    this.story?.toast(`${this.state.year} · Free mode: choose any year`);
  }

  step(dir) {
    const f = this.frames();
    const i = Math.max(0, f.findIndex(k => k.year === this.state.year));
    this.stop();
    this.setYear(f[Math.max(0, Math.min(f.length - 1, i + dir))].year);
  }

  // ── Card ───────────────────────────────────────────────────────────────────
  openCard(id) {
    const ev = this.eventById.get(id);
    if (!ev) return;
    if (this.state.cardId) this.closeCard({ silent: true });
    this.state.cardId = id;
    const region = this.regionById.get(ev.regionId);
    const card = document.createElement('article');
    card.className = 'mod-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', ev.title);
    card.dataset.id = id;
    const inner = this.theme.renderCard ? this.theme.renderCard(ev, region, this.ctx()) : this.defaultCard(ev, region);
    if (typeof inner === 'string') card.innerHTML = inner; else card.appendChild(inner);
    if (!card.querySelector('[data-close]')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'mod-card-close'; b.setAttribute('data-close', ''); b.setAttribute('aria-label', 'Close card'); b.innerHTML = '<span>×</span>';
      card.prepend(b);
    }
    card.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); this.closeCard(); }));
    card.addEventListener('click', e => e.stopPropagation());
    card.addEventListener('pointerdown', e => e.stopPropagation());
    card.addEventListener('wheel', e => e.stopPropagation());
    const pos = document.createElement('div');
    pos.className = 'mod-card-pos';
    pos.appendChild(card);
    this.el.cardLayer.appendChild(pos);
    this.cardEl = card;
    this.cardPos = pos;
    this.markerSel.classed('is-active', d => d.id === id);
    this.root.classList.add('has-card');
    this.positionCard(true);
    this.ensureCardRoom();
    requestAnimationFrame(() => { card.classList.add('is-open'); this.el.connector.classList.add('is-open'); });
    const focusable = card.querySelector('[data-close]');
    if (focusable) focusable.focus({ preventScroll: true });
    this.updateChrome();
    this.emit('card-open', { id });
  }

  defaultCard(ev, region) {
    return html`
      <div class="mod-card-kicker"><span class="mod-card-date">${esc(ev.date)}</span> · <span class="mod-card-place">${esc(ev.place)}</span></div>
      <h2 class="mod-card-title">${esc(ev.title)}</h2>
      <div class="mod-card-body">${ev.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <div class="mod-card-foot"><span class="mod-card-source">${esc(ev.source)}</span><span class="mod-card-demo">${DEMO_LABEL}</span></div>`;
  }

  closeCard({ silent } = {}) {
    if (!this.state.cardId) return;
    const card = this.cardEl;
    const pos = this.cardPos;
    const id = this.state.cardId;
    this.state.cardId = null;
    this.cardEl = null;
    this.cardPos = null;
    this.root.classList.remove('has-card');
    this.markerSel.classed('is-active', false);
    this.el.connector.classList.remove('is-open');
    if (card) {
      card.classList.remove('is-open');
      card.classList.add('is-closing');
      setTimeout(() => pos && pos.remove(), 340);
    }
    this.updateChrome();
    if (!silent) {
      this.emit('card-close', { id });
      const m = this.layers.markers.select(`.marker[data-id="${id}"]`).node();
      if (m && m.focus) m.focus({ preventScroll: true });
    }
  }

  markerScreen(id) {
    const ev = this.eventById.get(id);
    const t = this.transform || d3.zoomIdentity;
    const p = this.projection([ev.lon, ev.lat]);
    return [t.applyX(p[0]), t.applyY(p[1])];
  }

  isSheet() { return this.width < this.cfg.card.sheetBreakpoint; }

  // Decide where the card sits relative to its marker; draw the connector.
  positionCard(measure) {
    const card = this.cardEl;
    if (!card) return;
    const pos = this.cardPos;
    const [mx, my] = this.markerScreen(this.state.cardId);
    const W = this.width, H = this.height;
    const ins = this.insets('cardInsets');
    const gap = this.cfg.card.gap;
    card.classList.toggle('is-sheet', this.isSheet());
    pos.classList.toggle('is-sheet', this.isSheet());
    if (measure || !this.cardSize) this.cardSize = [pos.offsetWidth, pos.offsetHeight];
    const [cw, ch] = this.cardSize;
    let x, y, side, anchor;
    if (this.isSheet()) {
      side = 'sheet';
      // The sheet stands on the timeline (CSS bottom), which stays visible and usable.
      x = 0; y = H - ch - (parseFloat(getComputedStyle(pos).bottom) || 0);
      anchor = [Math.max(24, Math.min(W - 24, mx)), y];
    } else {
      const fits = (s) => {
        let cx, cy;
        if (s === 'right') { cx = mx + gap; cy = my - ch * 0.3; }
        if (s === 'left') { cx = mx - gap - cw; cy = my - ch * 0.3; }
        if (s === 'bottom') { cx = mx - cw / 2; cy = my + gap; }
        if (s === 'top') { cx = mx - cw / 2; cy = my - gap - ch; }
        // clamp along the free axis
        if (s === 'right' || s === 'left') cy = Math.max(ins.top, Math.min(H - ins.bottom - ch, cy));
        else cx = Math.max(ins.left, Math.min(W - ins.right - cw, cx));
        const ok = cx >= ins.left && cx + cw <= W - ins.right && cy >= ins.top && cy + ch <= H - ins.bottom;
        return { ok, cx, cy };
      };
      const order = this.cardSide && this.cfg.card.sides.includes(this.cardSide) && !measure
        ? [this.cardSide, ...this.cfg.card.sides.filter(s => s !== this.cardSide)] : this.cfg.card.sides;
      let pick = null;
      for (const s of order) { const r = fits(s); if (r.ok) { pick = { s, ...r }; break; } }
      if (!pick) { const r = fits(order[0]); pick = { s: order[0], ...r }; }
      side = pick.s; x = pick.cx; y = pick.cy;
      if (side === 'right') anchor = [x, Math.max(y + 18, Math.min(y + ch - 18, my))];
      if (side === 'left') anchor = [x + cw, Math.max(y + 18, Math.min(y + ch - 18, my))];
      if (side === 'bottom') anchor = [Math.max(x + 18, Math.min(x + cw - 18, mx)), y];
      if (side === 'top') anchor = [Math.max(x + 18, Math.min(x + cw - 18, mx)), y + ch];
    }
    this.cardSide = side;
    card.dataset.side = side;
    pos.dataset.side = side;
    pos.style.transform = side === 'sheet' ? '' : `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    [card, pos].forEach(n => {
    n.style.setProperty('--anchor-x', `${Math.round(anchor[0] - x)}px`);
    n.style.setProperty('--anchor-y', `${Math.round(anchor[1] - y)}px`);
    n.style.setProperty('--marker-x', `${Math.round(mx - x)}px`);
    n.style.setProperty('--marker-y', `${Math.round(my - y)}px`);
    });
    this.drawConnector([mx, my], anchor, side);
    if (this.theme.onCardPosition) this.theme.onCardPosition({ card, marker: [mx, my], anchor, side, rect: [x, y, cw, ch] }, this.ctx());
  }

  drawConnector(m, a, side) {
    const type = this.cfg.card.connector;
    const path = this.el.connector.querySelector('.mod-connector-path');
    const end = this.el.connector.querySelector('.mod-connector-end');
    const visible = m[0] > -20 && m[0] < this.width + 20 && m[1] > -20 && m[1] < this.height + 20;
    this.el.connector.dataset.side = side;
    this.el.connector.classList.toggle('is-offscreen', !visible);
    if (type === 'none') { path.setAttribute('d', ''); return; }
    let d;
    if (type === 'elbow') {
      if (side === 'right' || side === 'left') { const mxm = (m[0] + a[0]) / 2; d = `M${m[0]},${m[1]} H${mxm} V${a[1]} H${a[0]}`; }
      else d = `M${m[0]},${m[1]} V${(m[1] + a[1]) / 2} H${a[0]} V${a[1]}`;
    } else if (type === 'curve') {
      const dx = a[0] - m[0], dy = a[1] - m[1];
      const horizontal = side === 'right' || side === 'left';
      d = horizontal ? `M${m[0]},${m[1]} C${m[0] + dx * 0.6},${m[1]} ${a[0] - dx * 0.4},${a[1]} ${a[0]},${a[1]}`
        : `M${m[0]},${m[1]} C${m[0]},${m[1] + dy * 0.6} ${a[0]},${a[1] - dy * 0.4} ${a[0]},${a[1]}`;
    } else d = `M${m[0]},${m[1]} L${a[0]},${a[1]}`;
    path.setAttribute('d', d);
    end.setAttribute('cx', a[0]); end.setAttribute('cy', a[1]);
  }

  // If the card cannot sit beside the marker without covering it, nudge the camera.
  ensureCardRoom() {
    const card = this.cardEl; if (!card) return;
    const [mx, my] = this.markerScreen(this.state.cardId);
    const W = this.width, H = this.height;
    const ins = this.insets('cardInsets');
    const [cw, ch] = this.cardSize;
    let target = null;
    if (this.isSheet()) {
      const pos = this.cardPos || card;
      const free = H - ch - (parseFloat(getComputedStyle(pos).bottom) || 0);
      const ty = Math.max(70, free * 0.5);
      if (my > free - 30 || my < 60 || mx < 20 || mx > W - 20) target = [W / 2, ty];
    } else {
      const gap = this.cfg.card.gap;
      const roomRight = W - ins.right - mx - gap >= cw;
      const roomLeft = mx - gap - ins.left >= cw;
      const vertOk = my > ins.top + 10 && my < H - ins.bottom - 10;
      if ((!roomRight && !roomLeft) || !vertOk) {
        const tx = Math.max(ins.left + 40, Math.min(W - ins.right - cw - gap - 30, mx));
        const ty = Math.max(ins.top + ch * 0.3 + 10, Math.min(H - ins.bottom - ch * 0.7, my));
        target = [roomRight || roomLeft ? mx : tx, ty];
      }
    }
    if (!target) return;
    const t = this.transform;
    const T = d3.zoomIdentity.translate(t.x + (target[0] - mx), t.y + (target[1] - my)).scale(t.k);
    this.stopCamera();
    this.svg.transition('nudge').duration(this.cfg.camera.cardPanDuration).ease(d3.easeCubicOut)
      .call(this.zoom.transform, T);
  }

  // ── Colours & legend ───────────────────────────────────────────────────────
  colorFor(c, act, year = this.state.year) {
    const st = act === 2 && this.trade ? this.trade.status(c, year) : statusFor(c, act);
    const P = this.theme.palette || {};
    if (this.theme.fill) { const f = this.theme.fill(c, st, act, this.ctx()); if (f) return { st, fill: f }; }
    let fill;
    if (act === 1) {
      if (st.kind === 'home') fill = (P.home && P.home[st.power]) || P.admin[st.power];
      else if (st.kind === 'colony') fill = P.admin[st.power];
      else if (st.kind === 'other') fill = P.other;
      else fill = P.independent;
    } else {
      if (st.kind === 'share') fill = st.bin && P.tradeBin ? P.tradeBin(st.bin) : P.trade(st.value);
      else if (st.kind === 'zero') fill = P.zero;
      else if (st.kind === 'before') fill = P.before || P.na;
      else if (st.kind === 'nodata') fill = P.nodata || 'url(#pat-nodata)';
      else fill = P.na;
    }
    return { st, fill };
  }

  applyColors(year = this.state.year) {
    const act = this.state.act;
    this.landSel.each((d, i, nodes) => {
      const { st, fill } = this.colorFor(d, act, year);
      d.status = st;
      const n = nodes[i];
      n.style.fill = fill;
      n.dataset.status = st.kind;
      n.dataset.power = st.power || '';
    });
    this.root.dataset.act = act;
    if (this.theme.onColors) this.theme.onColors(act, year, this.ctx());
  }

  // Phone, Act II in a region: an open legend (often carried over from Act I) would cover the
  // numbered marks the banner asks for, so it folds; one tap opens it again.
  foldPhoneLegendForMarkers() {
    if (this.state.act === 2 && this.state.view === 'region' && this.root.classList.contains('is-narrow')
      && this.root.classList.contains('is-legend-open')) this.setLegendOpen(false);
  }

  setLegendOpen(open) {
    this.root.classList.toggle('is-legend-open', !!open);
    this.el.legendToggle.setAttribute('aria-expanded', String(!!open));
    this.el.legendToggle.querySelector('.mod-legend-toggle-text').textContent = open ? 'Hide legend' : 'Legend';
    this.emit('legend', { open: !!open });
    if (open) requestAnimationFrame(() => this.fitMarksAboveLegend());
    else this.undoLegendFit();
  }

  // Phone, Act II in a region (author, 2026-12-09): an open legend must not cover the numbered
  // marks, so the camera moves them (zooming out only if they do not fit) into the strip between
  // the region banner and the legend. Closing the legend goes back to the frame the reader had,
  // unless they moved the map meanwhile.
  fitMarksAboveLegend() {
    this._legendFit = null;
    if (this.state.act !== 2 || this.state.view !== 'region' || this.state.flying
      || !this.root.classList.contains('is-narrow') || !this.root.classList.contains('is-legend-open')) return;
    const evs = this.events.filter(e => this.isLocalEvent(e));
    if (!evs.length) return;
    const stage = this.el.svgNode.getBoundingClientRect();
    const legend = this.el.legend.getBoundingClientRect();
    const above = [this.el.banner, this.el.regionNav?.closest('.mod-region-nav-box'), this.root.querySelector('.mod-acts'), this.root.querySelector('.mod-header')]
      .filter(n => n && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden')
      .map(n => n.getBoundingClientRect().bottom - stage.top);
    const top = Math.max(0, ...above) + 34, bottom = legend.top - stage.top - 30;
    if (bottom - top < 60) return;
    const pts = evs.map(e => this.markerScreen(e.id));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = this.width, side = 34;
    if (y0 >= top && y1 <= bottom && x0 >= side && x1 <= W - side) return;
    const t = this.transform;
    const s = Math.min(1, (bottom - top) / Math.max(1, y1 - y0), (W - 2 * side) / Math.max(1, x1 - x0));
    const k = Math.max(1, t.k * s);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const wx = (cx - t.x) / t.k, wy = (cy - t.y) / t.k;
    const half = (x1 - x0) * (k / t.k) / 2;
    const tx = Math.max(side + half, Math.min(W - side - half, cx));
    const T = d3.zoomIdentity.translate(tx - wx * k, (top + bottom) / 2 - wy * k).scale(k);
    this._legendFit = { from: t, to: T };
    this.stopCamera();
    this.svg.transition('nudge').duration(this.cfg.camera.cardPanDuration).ease(d3.easeCubicOut)
      .call(this.zoom.transform, T)
      .on('end', () => { if (this._legendFit) this._legendFit.to = this.transform; });
  }

  undoLegendFit() {
    const fit = this._legendFit;
    this._legendFit = null;
    if (!fit || this.state.view !== 'region' || this.state.act !== 2) return;
    const t = this.transform;
    if (Math.abs(t.k - fit.to.k) > 1e-3 || Math.abs(t.x - fit.to.x) > 1 || Math.abs(t.y - fit.to.y) > 1) return;   // the reader moved the map
    this.stopCamera();
    this.svg.transition('nudge').duration(this.cfg.camera.cardPanDuration).ease(d3.easeCubicOut)
      .call(this.zoom.transform, fit.from);
  }

  renderLegend() {
    if (this.theme.renderLegend) { this.el.legend.innerHTML = this.theme.renderLegend(this.state.act, this.ctx()); return; }
    const P = this.theme.palette;
    const act = this.state.act;
    const sw = (fill, cls = '') => `<span class="lg-swatch ${cls}"><svg viewBox="0 0 20 14"><rect width="20" height="14" style="fill:${fill}"/></svg></span>`;
    const settler = `<li class="lg-row lg-settler">${sw('url(#pat-settler-legend)', 'is-pattern')}<span>Settler-colonial state</span></li>`;
    if (act === 1) {
      this.el.legend.innerHTML = html`
        <div class="lg-head"><span class="lg-act">Act I</span><span class="lg-title">Who administers the territory</span></div>
        <ul class="lg-list lg-powers">
          ${POWERS.map(p => `<li class="lg-row" data-power="${p.id}">${sw(P.admin[p.id])}<span>${p.name}</span></li>`).join('')}
          <li class="lg-row">${sw(P.other)}<span>Other administrator</span></li>
          <li class="lg-row lg-independent">${sw(P.independent)}<span>Independent</span></li>
          ${settler}
        </ul>
        <div class="lg-foot">${DEMO_LABEL} · invented powers</div>`;
    } else {
      const stops = d3.range(0, 1.0001, 0.1).map(t => `${P.trade(t)} ${Math.round(t * 100)}%`).join(',');
      this.el.legend.innerHTML = html`
        <div class="lg-head"><span class="lg-act">Act II</span><span class="lg-title">Share of exports going to the former colonial power</span></div>
        <div class="lg-ramp"><div class="lg-ramp-bar" style="background:linear-gradient(90deg,${stops})"></div>
          <div class="lg-ramp-ticks"><span>0%</span><span>50%</span><span>100%</span></div></div>
        <ul class="lg-list">
          <li class="lg-row lg-zero">${sw(P.zero)}<span>Exactly 0%</span></li>
          <li class="lg-row lg-nodata">${sw(P.nodata || 'url(#pat-nodata-legend)', 'is-pattern')}<span>No data</span></li>
          <li class="lg-row">${sw(P.na)}<span>Not in scope</span></li>
          ${settler}
        </ul>
        <div class="lg-foot">${DEMO_LABEL} · invented shares</div>`;
    }
    // Legend swatches need their own pattern copies (legend SVGs are separate documents).
    this.el.legend.querySelectorAll('svg').forEach(s => {
      const r = s.querySelector('rect');
      if (r.style.fill.includes('pat-settler-legend') || r.style.fill.includes('pat-nodata-legend')) {
        const which = r.style.fill.includes('settler') ? 'pat-settler' : 'pat-nodata';
        const src = this.defs.select(`#${which}`).node();
        if (src) {
          const clone = src.cloneNode(true);
          clone.id = `${which}-legend-${Math.random().toString(36).slice(2, 7)}`;
          const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
          defs.appendChild(clone); s.prepend(defs);
          r.style.fill = `url(#${clone.id})`;
          if (which === 'pat-settler') {
            const base = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            base.setAttribute('width', 20); base.setAttribute('height', 14); base.setAttribute('class', 'lg-settler-base');
            s.insertBefore(base, r);
          }
        }
      }
    });
  }

  setAct(act, { keepYear, fromFinale } = {}) {
    // The "Is it over?" plate or the rewind to 1960 is on screen (Act I, still playing).
    const inFinale = !fromFinale && this.state.playing
      && (this.root.classList.contains('is-finale') || this.root.classList.contains('is-rewinding'));
    if (act === this.state.act) {
      // Act I pressed during the finale: stay in Act I, stop where the finale has reached.
      if (inFinale) this.stop();
      return;
    }
    // Switching acts by hand while playing: the old act's hold (or finale) is dropped and the
    // new act's frame gets a fresh, full hold (below, once the act is drawn).
    const restart = this.state.playing && !fromFinale;
    if (restart) {
      this.playToken++;
      clearTimeout(this.playTimer);
      if (this.checkFrameReady) this.checkFrameReady();
      this.root.classList.remove('is-finale', 'is-rewinding');
    }
    this.clearPlaySegment();
    this.state.act = act;
    // Remember an Act I year before 1960, and resume there if Act II is left untouched.
    if (act === 2) this.act1Return = this.state.year < ACT2_START && !keepYear ? this.state.year : null;
    if (act === 2 && this.state.year < ACT2_START && !keepYear) this.state.year = ACT2_START;
    // Act II pressed during the finale or rewind: go where the finale was heading (1960).
    if (act === 2 && inFinale) { this.state.year = ACT2_START; this.act1Return = null; }
    if (act === 1 && this.act1Return != null && this.state.year === ACT2_START) this.state.year = this.act1Return;
    if (act === 1) this.act1Return = null;
    // A year the new act has no frame for (Act II's 2008 in Act I) goes to the frame before it.
    const fr = this.frames();
    if (!fr.some(k => k.year === this.state.year)) this.state.year = (fr.filter(k => k.year <= this.state.year).pop() || fr[0]).year;
    this.applyColors();
    this.renderLegend();
    this.buildTicks();
    this.updateChrome();
    this.foldPhoneLegendForMarkers();
    this.emit('act', { act });
    if (restart && this.state.playing) this.holdCurrent(++this.playToken);
  }

  // ── Timeline ───────────────────────────────────────────────────────────────
  frames() {
    if (this.state.act !== 2) return KEYFRAMES;
    return this.trade ? this.trade.frames : KEYFRAMES.filter(k => k.year >= ACT2_START);
  }

  buildTimeline() {
    this.buildTicks();
    const track = this.el.track;
    const pick = (clientX) => {
      const r = track.getBoundingClientRect();
      const f = this.frames();
      const t = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      return f[Math.round(t * (f.length - 1))].year;
    };
    // A drag may start anywhere on the track, including on a tick or the thumb
    // (ticks used to swallow pointerdown, so grabbing the current year never dragged
    // and the thumb snapped back). scrub.moved tells layers a drag is in progress.
    let dragging = false;
    this.scrub = { active: false, moved: false };
    track.addEventListener('pointerdown', e => {
      if (this.guidedBlock()) return;
      dragging = true; track.setPointerCapture(e.pointerId); this.stop();
      this.scrub = { active: true, moved: false };
      this.root.classList.add('is-scrubbing');
      this.emit('scrub-start');
      this.setYear(pick(e.clientX));
    });
    track.addEventListener('pointermove', e => {
      if (!dragging) return;
      const year = pick(e.clientX);
      if (year !== this.state.year) { this.scrub.moved = true; this.setYear(year); }
    });
    const end = () => {
      if (!dragging) return;
      dragging = false; this.scrub = { active: false, moved: false }; this.root.classList.remove('is-scrubbing');
      this.emit('scrub-end');
    };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    track.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); if (!this.guidedBlock()) this.step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); if (!this.guidedBlock()) this.step(-1); }
    });
    this.el.play.addEventListener('click', () => this.state.playing ? this.stop() : this.play());
  }

  buildTicks() {
    const f = this.frames();
    this.el.ticks.innerHTML = f.map((k, i) => `<button type="button" class="mod-tick${k.year === SCENE_YEAR ? ' is-scene' : ''}${k.minor ? ' is-minor' : ''}" data-year="${k.year}" style="left:${(i / (f.length - 1)) * 100}%"><span class="mod-tick-mark"></span><span class="mod-tick-label">${k.label}</span></button>`).join('');
    // Pointer input on ticks is handled by the track (so drags can start on a tick);
    // keyboard activation of a tick button still selects its year.
    this.el.ticks.querySelectorAll('.mod-tick').forEach(b => b.addEventListener('click', e => { if (e.detail === 0 && !this.guidedBlock()) { this.stop(); this.setYear(+b.dataset.year); } }));
    this.el.timeline.dataset.count = f.length;
    this.updateTimeline();
  }

  setYear(year) {
    if (year === this.state.year) return;
    this.state.year = year;
    // Act II with real data changes with the year (the demo layer did not).
    if (this.state.act === 2 && this.trade) this.applyColors();
    this.updateChrome();
    this.emit('year', { year });
  }

  updateTimeline() {
    const f = this.frames();
    let i = f.findIndex(k => k.year === this.state.year);
    if (i < 0) i = 0;
    if (!this.playSegment) this.paintTimeline(i, f.length);
    this.el.track.setAttribute('aria-valuetext', f[i].label);
    this.el.ticks.querySelectorAll('.mod-tick').forEach(b => {
      b.classList.toggle('is-current', +b.dataset.year === this.state.year);
      b.classList.toggle('is-past', +b.dataset.year < this.state.year);
    });
  }

  paintTimeline(index, count) {
    const pct = `${100 * index / (count - 1)}%`;
    this.el.thumb.style.left = pct;
    this.el.fill.style.width = pct;
  }

  clearPlaySegment() {
    cancelAnimationFrame(this.playProgressRaf);
    this.playSegment = null;
  }

  startPlaySegment(ms) {
    const frames = this.frames();
    const index = frames.findIndex(k => k.year === this.state.year);
    if (this.state.act !== 1 || !this.history || index < 0 || index >= frames.length - 1) return;
    const span = frames[index + 1].year - frames[index].year;
    const transition = this.cfg.timing.transition * Math.max(.85, Math.min(2.2, Math.sqrt(span / 14)));
    const segment = this.playSegment = { transition, changing: false };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const paint = now => {
      if (this.playSegment !== segment) return;
      const progress = Math.min(.985, (now - this.holdStartedAt) / (ms + transition));
      this.paintTimeline(index + Math.max(0, progress), frames.length);
      this.playProgressRaf = requestAnimationFrame(paint);
    };
    this.playProgressRaf = requestAnimationFrame(paint);
  }

  // ── Playback ──────────────────────────────────────────────────────────────
  // Wait for the frame to settle, then read it while the playhead moves towards the next frame.
  // Present (Act I) → "Is it over?" → rewind to 1960 → Act II → keep playing → stop at Present.
  // Every async step carries a token; stop() bumps it, so a stale timer or wait does nothing.
  holdFor(year, act = this.state.act) {
    const t = this.cfg.timing;
    const keys = (act === 2 ? t.keyYearsAct2 : t.keyYears) || [];
    if (act === 1 && this.history) return keys.includes(year) ? t.historyKeyHold : t.historyHold;
    return keys.includes(year) ? t.keyHold : t.hold;
  }

  // Is the frame for the current year fully on screen (loaded, drawn, transition finished)?
  // Act II and demo mode (?history=0) draw synchronously, so they are always ready.
  frameReady() {
    if (this.state.act !== 1 || !this.history) return true;
    if (typeof this.history.isSettled === 'function') return this.history.isSettled();
    const h = this.root.dataset.history;
    if (!h) return true;
    if (h === 'loading') return false;
    if (this.history.transition || this.root.dataset.transition) return false;
    if (h === 'ready' && this.historyFrameYear != null && this.historyFrameYear !== this.state.year) return false;
    return true;   // ready, or an explicit pending / unavailable state (nothing more will load)
  }

  // Resolves true once frameReady() (checked on every 'history-frame' event and every 100 ms),
  // or after timing.readyCap as a safety net; false if playback was stopped meanwhile.
  waitForFrame(token) {
    return new Promise(resolve => {
      let done = false, poll = 0, cap = 0;
      const finish = ok => {
        if (done) return;
        done = true;
        clearInterval(poll); clearTimeout(cap);
        if (this.checkFrameReady === check) this.checkFrameReady = null;
        resolve(ok);
      };
      const check = () => {
        if (token !== this.playToken) finish(false);
        else if (this.frameReady()) finish(true);
      };
      this.checkFrameReady = check;
      poll = setInterval(check, 100);
      const capMs = this.cfg.timing.readyCap;
      const onCap = () => {
        if (token !== this.playToken) { finish(false); return; }
        // A download that is still receiving data is not a failure: keep waiting.
        const idle = this.state.act === 1 ? this.history?.loadIdleMs?.() : null;
        if (idle != null && idle < capMs) { cap = setTimeout(onCap, Math.max(250, capMs - idle)); return; }
        console.warn(`Playback: frame ${this.state.year} not ready after ${capMs} ms without progress, continuing`);
        finish(true);
      };
      cap = setTimeout(onCap, capMs);
      check();
    });
  }

  setPlayPhase(phase) {
    if (phase) this.root.dataset.playPhase = phase; else delete this.root.dataset.playPhase;
  }

  async holdCurrent(token) {
    this.setPlayPhase('wait');
    if (!(await this.waitForFrame(token)) || token !== this.playToken) return;
    this.clearPlaySegment();
    this.updateTimeline();
    const ms = this.holdFor(this.state.year);
    this.setPlayPhase('hold');
    this.holdStartedAt = performance.now();
    this.startPlaySegment(ms);
    this.emit('play-hold', { year: this.state.year, ms });
    this.playTimer = setTimeout(() => this.advance(token), ms);
  }

  advance(token) {
    if (token !== this.playToken || !this.state.playing) return;
    const f = this.frames();
    const i = f.findIndex(k => k.year === this.state.year);
    if (i < f.length - 1) {
      // A stop keyframe (story data "stops") reached by playback hands the map back.
      if (this.state.act === 1 && this.state.year !== this.playFrom && this.story?.isStop(this.state.year)) {
        this.stop();
        this.story.toast(`${this.state.year} · The map is yours again`);
        return;
      }
      // A story segment (story.js) leads into the next keyframe: it takes over from here.
      if (this.story?.takeOver()) return;
      if (this.playSegment) this.playSegment.changing = true;
      this.setYear(f[i + 1].year);
      this.holdCurrent(token);
      return;
    }
    if (this.state.act === 1) { this.finale(token); return; }
    this.stop();
  }

  // Play continues from the year on screen and holds it in full before moving on
  // (also after a pause or a card). Act II at Present starts again from 1960.
  play() {
    if (this.story?.shouldRun()) { this.story.start(); return; }
    if (this.trade?.story?.shouldRun()) { this.trade.story.start(); return; }
    if (this.story?.active || this.trade?.story?.active) return;
    clearTimeout(this.playTimer);
    const token = ++this.playToken;
    this.playFrom = this.state.year;
    this.state.playing = true;
    this.root.classList.add('is-playing');
    this.el.play.querySelector('.mod-play-text').textContent = 'Pause';
    this.el.play.setAttribute('aria-label', 'Pause timeline');
    const f = this.frames();
    if (this.state.year === f[f.length - 1].year && this.state.act === 2) this.setYear(ACT2_START);
    this.emit('play');
    this.holdCurrent(token);
  }

  stop(reason = 'user') {
    const was = this.state.playing;
    this.state.playing = false;
    this.playToken++;
    this.clearPlaySegment();
    this.updateTimeline();
    clearTimeout(this.playTimer);
    if (this.checkFrameReady) this.checkFrameReady();   // settles a pending wait as stopped
    // Pausing during the "Is it over?" hold or the rewind must not leave the plate on screen.
    this.root.classList.remove('is-playing', 'is-finale', 'is-rewinding');
    this.setPlayPhase(null);
    this.el.play.querySelector('.mod-play-text').textContent = 'Play';
    this.el.play.setAttribute('aria-label', 'Play timeline');
    if (was) this.emit('pause', { reason });
  }

  pause(reason) { if (this.state.playing) this.stop(reason); }

  finale(token = this.playToken) {
    // End of Act I: ask the question, rewind to 1960, switch to Act II, keep playing.
    this.root.classList.add('is-finale');
    this.setPlayPhase('finale');
    this.emit('finale');
    this.playTimer = setTimeout(() => {
      if (token !== this.playToken) return;
      this.root.classList.remove('is-finale');
      this.root.classList.add('is-rewinding');
      this.setPlayPhase('rewind');
      const f = KEYFRAMES; let i = f.length - 1;
      const target = f.findIndex(k => k.year === ACT2_START);
      const per = this.cfg.timing.rewind / Math.max(1, i - target);
      const back = () => {
        if (token !== this.playToken) { this.root.classList.remove('is-rewinding'); return; }
        i--; this.setYear(f[i].year);
        if (i > target) { this.playTimer = setTimeout(back, per); return; }
        this.root.classList.remove('is-rewinding');
        this.setAct(2, { fromFinale: true });
        this.playTimer = setTimeout(() => { if (token === this.playToken) this.play(); }, this.cfg.timing.resumeAfterAct);
      };
      this.playTimer = setTimeout(back, per);
    }, this.cfg.timing.finaleHold);
  }

  // ── Chrome sync ────────────────────────────────────────────────────────────
  // The region menu shows its choice in a wrapping line over the (transparent) native select,
  // so a long name ("East Africa & Indian Ocean") is never cut off on a phone.
  syncRegionNav() {
    const text = this.el.regionNav.selectedOptions[0]?.text || 'World';
    if (this.el.regionNavText.textContent !== text) this.el.regionNavText.textContent = text;
  }

  updateChrome() {
    const s = this.state;
    const f = this.frames().find(k => k.year === s.year) || KEYFRAMES.find(k => k.year === s.year);
    this.el.year.textContent = f ? f.label : s.year;
    this.el.yearKicker.textContent = ACTS[s.act].short;
    this.el.yearAct.textContent = ACTS[s.act].title;
    this.el.acts.forEach(b => { const on = +b.dataset.act === s.act; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on); });
    this.root.dataset.view = s.view;
    this.root.dataset.region = s.regionId || '';
    this.root.dataset.year = s.year;
    this.root.classList.toggle('is-scene-year', s.year === SCENE_YEAR);
    const r = s.regionId && this.regionById.get(s.regionId);
    const evs = r ? this.events.filter(e => this.isLocalEvent(e, r)) : [];
    const overview = this.overviewEvents(r);
    this.el.regionName.textContent = r ? r.name : '';
    // A combined (legacy) region an Act II click flew to has a hidden option, so the menu
    // names the region on screen instead of falling back to World.
    this.el.regionNav.value = r ? r.id : '';
    this.syncRegionNav();
    this.el.regionHint.textContent = !r ? '' : evs.length ? (s.cardId ? '' : this.cfg.text.regionHint)
      : overview.length ? this.cfg.text.overviewHint : this.cfg.text.emptyRegionHint;
    this.el.banner.dataset.count = evs.length;
    this.landSel?.classed('in-region', d => this.isLocalCountry(d, r));
    this.regionSel?.classed('is-active', d => !!r && d.id === r.id);
    this.labelSel?.classed('in-region', d => !!r && (d.kind === 'country' ? this.isLocalCountry(d.c, r) : d.region === r.id));
    // In a region only its own markers are tab stops (the others are faint and mostly off screen).
    this.markerSel?.classed('is-local', d => this.isLocalEvent(d, r))
      .attr('tabindex', d => !r || this.isLocalEvent(d, r) || overview.includes(d) ? 0 : -1);
    this.updateTimeline();
  }
}

// ── Boot ─────────────────────────────────────────────────────────────────────
export async function boot(root) {
  const params = new URLSearchParams(location.search);
  const { THEMES } = await import('./themes.js');
  const id = THEMES.some(t => t.id === params.get('theme')) ? params.get('theme') : THEMES[0].id;
  const base = new URL(`../themes/${id}/`, import.meta.url);
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('theme.css', base).href;
  const cssLoaded = new Promise(r => { link.onload = r; link.onerror = r; });
  document.head.appendChild(link);
  const noHistory = params.get('history') === '0';
  // ?trade=0 (or ?history=0) keeps the demo trade layer in Act II.
  const noTrade = noHistory || params.get('trade') === '0';
  const json = file => fetch(new URL(`../data/${file}`, import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null);
  const [mod, topo, history, story, trade, act2Story] = await Promise.all([
    import(new URL('theme.js', base).href),
    fetch(new URL('../data/world.topo.json', import.meta.url)).then(r => r.json()),
    // ?history=0 keeps the demo layer in every year (engine flow tests, comparison).
    params.get('history') === '0' ? null : fetch(new URL('../data/act1-frames.json', import.meta.url))
      .then(response => response.ok ? response.json() : null)
      .catch(() => null),
    // ?story=0 keeps plain playback from 1763 (tests, frame review).
    noHistory || params.get('story') === '0' ? null : fetch(new URL('../data/act1-story.json', import.meta.url))
      .then(response => response.ok ? response.json() : null)
      .catch(() => null),
    noTrade ? null : json('act2-trade.json'),
    noTrade ? null : json('act2-story.json'),
    cssLoaded,
  ]);
  if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]);
  // Act I shows source-review historical frames, Act II demo trade data (see the page description).
  document.title = `Map of Decolonization · ${mod.default.name} preview`;
  const app = new MapApp(root, mod.default, topo, {
    act: params.get('act') === '2' ? 2 : 1,
    year: params.get('year'),
    region: params.get('region'),
    fly: params.get('fly') === '1',
    history,
    story,
    trade,
    act2Story,
    // The opening plays only on a plain link (no year, region or act) and not with ?intro=0.
    intro: !params.has('year') && !params.has('region') && !params.has('act') && params.get('intro') !== '0',
    // Guided viewing on every load of a plain link (author, 2026-12-10: a refresh starts it again;
    // nothing is remembered). ?guided=1 forces it, ?guided=0 turns it off.
    guided: params.get('guided') === '1' || (params.get('guided') !== '0'
      && !params.has('year') && !params.has('region') && !params.has('act') && params.get('intro') !== '0'),
  });
  window.__mod = app;
  return app;
}
