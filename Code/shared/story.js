// ─────────────────────────────────────────────────────────────────────────────
// Act I story mode (AI-assisted, 2026-12-09). Catalog: data/act1-story.json.
//
// Pressing Play on the first Act I frame (1763) runs a narrated sequence instead of plain
// playback. The map is locked (no drag, zoom, clicks, timeline or act switch) while the year
// counter and the playhead move on their own:
//   lead   1763 → first beat year (counter + playhead only)
//   beat   camera flies to the beat's box, a pin marks the origin, the card is read
//          (readMs, ring countdown, Continue skips), then the counter runs from → to while
//          the beat's unit (taken from a later snapshot) spreads over the 1763 map from the
//          origin; the card stays for afterMs
//   tail   camera back to the world, counter → end, the real `end` frame is switched in and
//          the beat overlays fade under it; the map unlocks.
// A beat may set its own readMs (data timing.readMs otherwise). A beat with several dated units
// (beat.units) runs its counter at an even pace and lets each unit spread for its full partMs.
// Skip story (or Escape) jumps straight to `end` and unlocks. Reduced motion: no flights, no
// spread, counters jump; the cards still wait for reading. ?story=0 turns the mode off.
// The overlays are display only: the shapes come unchanged from the frame snapshot named in
// the beat (polygons filtered by centroid longitude, nothing is traced or redrawn).
// ─────────────────────────────────────────────────────────────────────────────
const d3 = window.d3;
const SVG = 'http://www.w3.org/2000/svg';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = d3.easeCubicInOut;

export class Story {
  constructor(app, data) {
    this.app = app;
    this.data = data;
    this.beats = data.beats || [];
    this.timing = { lead: 2600, tail: 3200, readMs: 30000, changeMs: 5200, afterMs: 4000, ...(data.timing || {}) };
    this.active = false;
    this.token = 0;
    this.overlays = [];
    this.serial = 0;
    this.buildDom();
    // While the story runs, keys are the story's: Escape skips, arrows and the like do nothing
    // (Tab, Enter and Space still work on the story's own buttons).
    // Last input kind, so focus goes back to Play after the story only for keyboard users
    // (a self-starting opening or a pointer start leaves no ring on Play).
    window.addEventListener('pointerdown', () => { this.lastInput = 'pointer'; }, true);
    window.addEventListener('keydown', e => {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) this.lastInput = 'key';
      if (!this.active) return;
      // Focus rests on the story layer, not on Skip: Space / Enter there do nothing (no skip, no scroll).
      if ((e.key === ' ' || e.key === 'Enter') && e.target === this.layer) { e.preventDefault(); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.skip(); return; }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown', '+', '-', '='].includes(e.key)) {
        e.preventDefault(); e.stopImmediatePropagation();
      }
    }, true);
    // A resize while the story runs: the engine refits the projection and puts the camera back
    // on the world. Once it has (next frame), the beat's camera box comes back and every overlay,
    // tag and the pin are projected again, so nothing is left where the old map was.
    window.addEventListener('resize', () => {
      cancelAnimationFrame(this.resizeRaf);
      this.resizeRaf = requestAnimationFrame(() => this.onResize());
    });
  }

  // Segments: the beats leading into one Act I keyframe (beat.into), played between the keyframe
  // before it and that keyframe. Play on a segment's first keyframe runs it; normal playback
  // hands over to it when it reaches that keyframe (core advance → takeOver).
  segmentAt(year) {
    const frames = this.app.frames();
    const i = frames.findIndex(k => k.year === year);
    if (i < 0 || i >= frames.length - 1) return null;
    const to = frames[i + 1].year;
    const beats = this.beats.filter(b => b.into === to);
    return beats.length ? { from: year, to, beats } : null;
  }

  // Story mode takes over Play on a keyframe that starts a segment (Act I, historical layer on).
  shouldRun() {
    const { state } = this.app;
    if (this.resuming) { this.resuming = false; return false; }
    return !this.active && state.act === 1 && !!this.app.history && !!this.segmentAt(state.year);
  }

  // Normal playback reached a segment's first keyframe and its hold is over: run the segment.
  takeOver() {
    if (!this.shouldRun()) return false;
    this.start();
    return true;
  }

  buildDom() {
    const root = this.app.root;
    this.layer = document.createElement('div');
    this.layer.className = 'story-layer';
    this.layer.hidden = true;
    this.layer.innerHTML = `
      <button type="button" class="story-skip">Skip story <span class="story-key" aria-hidden="true">Esc</span></button>
      <div class="story-pin" aria-hidden="true"><span class="story-pin-dot"></span><span class="story-pin-label"></span></div>
      <section class="story-card" role="region" aria-live="polite" aria-labelledby="story-card-title">
        <p class="story-kicker"></p>
        <h2 class="story-title" id="story-card-title"></h2>
        <div class="story-body"></div>
        <p class="story-map-note"></p>
        <footer class="story-foot">
          <span class="story-ring" aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="story-ring-track" cx="12" cy="12" r="10"></circle><circle class="story-ring-fill" cx="12" cy="12" r="10" pathLength="100"></circle></svg></span>
          <span class="story-phase"></span>
          <button type="button" class="story-continue">Continue</button>
        </footer>
      </section>
      <div class="story-toast" aria-live="polite"></div>
      <div class="story-veil" aria-hidden="true"></div>
      <div class="story-era" aria-live="polite">
        <p class="story-era-kicker"></p><p class="story-era-year"></p><span class="story-era-rule" aria-hidden="true"></span><p class="story-era-sub"></p>
      </div>
      <section class="story-overview" role="region" aria-live="polite" aria-labelledby="story-overview-title">
        <p class="story-kicker"></p><h2 class="story-title" id="story-overview-title"></h2><div class="story-body"></div>
        <p class="story-draft">Draft text · to be replaced by the author</p>
        <footer class="story-foot"><span class="story-ring" aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="story-ring-track" cx="12" cy="12" r="10"></circle><circle class="story-ring-fill" cx="12" cy="12" r="10" pathLength="100"></circle></svg></span><span class="story-phase"></span><button type="button" class="story-continue">Continue</button></footer>
      </section>
      <section class="story-caption" role="region" aria-live="polite">
        <span class="story-caption-swatch" aria-hidden="true"></span>
        <div class="story-caption-text"><h2 class="story-caption-name"></h2><p class="story-caption-line"></p><p class="story-draft">Draft text · to be replaced by the author</p></div>
        <footer class="story-foot"><span class="story-ring" aria-hidden="true"><svg viewBox="0 0 24 24"><circle class="story-ring-track" cx="12" cy="12" r="10"></circle><circle class="story-ring-fill" cx="12" cy="12" r="10" pathLength="100"></circle></svg></span><button type="button" class="story-continue">Continue</button></footer>
      </section>`;
    for (const type of ['pointerdown', 'wheel', 'click', 'dblclick']) this.layer.addEventListener(type, e => e.stopPropagation());
    root.append(this.layer);
    const $ = s => this.layer.querySelector(s);
    this.el = {
      skip: $('.story-skip'), pin: $('.story-pin'), pinLabel: $('.story-pin-label'), card: $('.story-card'),
      kicker: $('.story-card .story-kicker'), title: $('.story-card .story-title'), body: $('.story-card .story-body'), mapNote: $('.story-map-note'),
      ringFill: $('.story-card .story-ring-fill'), phase: $('.story-card .story-phase'), next: $('.story-card .story-continue'), toast: $('.story-toast'),
      veil: $('.story-veil'), era: $('.story-era'), overview: $('.story-overview'), caption: $('.story-caption'),
    };
    this.el.skip.addEventListener('click', () => this.skip());
    this.layer.querySelectorAll('.story-continue').forEach(b => b.addEventListener('click', () => this.onContinue?.()));
    // Map-space overlays: above the history washes and the theme's spotlight, below place names.
    this.group = this.app.viewport.insert('g', '.layer-maplabels').attr('class', 'story-overlays').attr('aria-hidden', 'true');
  }

  // ── Run ────────────────────────────────────────────────────────────────────
  async start() {
    if (this.active) return;
    const app = this.app;
    const seg = this.segmentAt(app.state.year);
    if (!seg) return;
    this.segment = seg;
    const token = ++this.token;
    const alive = () => token === this.token;
    this.active = true;
    this.mode = 'story';
    app.stop('story');
    app.history.closeDetails?.();
    app.history.closeChooser?.();
    app.history.clearPowerPreview?.();
    if (app.state.cardId) app.closeCard({ silent: true });
    this.clearOverlays();
    this.lock(true);
    const frames = new Map();
    const frameFor = year => {
      if (!frames.has(year)) {
        const entry = app.history.entryFor(year);
        frames.set(year, entry?.file ? app.history.load(entry.file).catch(() => null) : Promise.resolve(null));
      }
      return frames.get(year);
    };
    seg.beats.filter(b => b.frame).forEach(b => frameFor(b.frame));
    if (app.state.view === 'region') {
      await app.backToWorld();
      if (!alive()) return;
    }
    let year = seg.from;
    for (const beat of seg.beats) {
      // A beat that began before the segment's first keyframe (Algeria 1954 in 1960 → 1975)
      // counts from that keyframe; its card still names its own years.
      const from = Math.max(year, beat.from);
      if (!(await this.runYears(year, from, this.timing.lead))) return;
      if (!(await this.playBeat(beat, beat.frame ? await frameFor(beat.frame) : null, token, from))) return;
      year = Math.max(from, beat.to);
    }
    await this.backToWorld();
    if (!alive()) return;
    if (!(await this.runYears(year, seg.to, this.timing.tail))) return;
    await this.finish(token);
  }

  // Skip: drop every pending step, jump to the end frame, unlock.
  async skip() {
    if (!this.active) return;
    const token = ++this.token;
    if (this.mode === 'intro') { this.endIntro(); return; }
    this.hideBeat();
    this.app.stopCamera();
    this.backToWorld(true);
    await this.finish(token, true);
  }

  // The segment's end keyframe takes over (overlays fade under it once it has settled). At a
  // stop year (data.stops, e.g. 1826) or after Skip the map unlocks and waits; otherwise
  // playback goes on from that keyframe.
  async finish(token, quick = false) {
    const app = this.app;
    const end = this.segment?.to ?? app.state.year;
    this.el.phase.textContent = '';
    app.setYear(end);
    app.updateChrome();
    await this.waitSettled(token);
    if (token !== this.token) return;
    this.fadeOverlays(quick ? 0 : 500);
    this.lock(false);
    const stop = quick || this.isStop(end);
    if (stop) { this.toast(`${end} · The map is yours again`); return; }
    this.resuming = true;
    app.play();
  }

  isStop(year) { return (this.data.stops || []).includes(year); }

  waitSettled(token) {
    return new Promise(resolve => {
      const t0 = performance.now();
      const check = () => {
        if (token !== this.token) return resolve(false);
        if (this.app.frameReady() || performance.now() - t0 > 15000) return resolve(true);
        setTimeout(check, 80);
      };
      check();
    });
  }

  lock(on) {
    const { root, el } = this.app;
    // Taken before the layer / Skip are hidden, which drops focus to the body.
    const focused = document.activeElement;
    this.active = on;
    root.classList.toggle('is-story', on);
    this.layer.hidden = !on && !this.toastShown;
    el.play.querySelector('.mod-play-text').textContent = on ? (this.mode === 'intro' ? 'Intro' : 'Story') : 'Play';
    this.el.skip.firstChild.textContent = this.mode === 'intro' ? 'Skip intro ' : 'Skip story ';
    el.play.setAttribute('aria-label', on ? 'Story playing' : 'Play timeline');
    // Everything but the story's own buttons is out of reach (pointer and keyboard) while it runs.
    const locked = [el.stage, el.timeline, el.legend, el.legendToggle, el.back,
      root.querySelector('.mod-acts'), root.querySelector('.mod-region-nav-box'),
      this.app.history?.details, this.app.history?.powerPreview];
    for (const node of locked) if (node) node.inert = on;
    if (on) {
      this.layer.hidden = false;
      this.el.skip.hidden = false;
      // Not on Skip: a Space meant as "play / continue" would end the whole story.
      this.layer.tabIndex = -1;
      this.layer.focus({ preventScroll: true });
    } else {
      this.el.skip.hidden = true;
      this.hideBeat();
      // Whatever was up when the story ended or was skipped (an era card and its veil mid-way,
      // the tour caption) goes too; it would come back with the layer next time.
      for (const n of [this.el.era, this.el.overview, this.el.caption, this.el.veil]) n.classList.remove('is-on', 'is-deep');
      root.classList.remove('is-intro');
      delete root.dataset.storyYear;
      this.app.updateChrome();
      const inLayer = this.layer.contains(focused) || this.layer.contains(document.activeElement);
      if (inLayer && (focused !== this.layer || this.lastInput === 'key')) el.play.focus({ preventScroll: true });
      else if (document.activeElement === this.layer) this.layer.blur();
    }
  }

  toast(text) {
    if (!text) return;
    this.toastShown = true;
    this.layer.hidden = false;
    this.el.toast.textContent = text;
    this.el.toast.classList.add('is-on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('is-on');
      this.toastShown = false;
      setTimeout(() => { if (!this.active && !this.toastShown) this.layer.hidden = true; }, 500);
    }, 2600);
  }

  // ── Opening (data.opening) ─────────────────────────────────────────────────
  // Plays once on a plain link to Act I: era card → overview → empire tour, map locked, then the
  // map waits at 1763 for Play. Skip (or Escape) ends it at once; the year never changes.
  shouldIntro() {
    const { state } = this.app;
    return !!this.data.opening && !this.active && state.act === 1 && state.year === this.data.start && state.view === 'world';
  }

  async intro() {
    if (!this.shouldIntro()) return;
    const o = this.data.opening;
    const t = { eraMs: 4200, overviewMs: 16000, powerMs: 9000, ...(o.timing || {}) };
    const token = ++this.token;
    const alive = () => token === this.token;
    this.mode = 'intro';
    this.lock(true);
    this.app.root.classList.add('is-intro');
    if (!(await this.eraCard({ year: String(this.data.start), ...o.era }, t.eraMs, token))) return;
    // Overview: one panel over the dimmed map.
    if (o.overview) {
      const ov = this.el.overview;
      ov.querySelector('.story-kicker').textContent = o.overview.kicker || '';
      ov.querySelector('.story-title').textContent = o.overview.title || '';
      ov.querySelector('.story-body').replaceChildren(...(o.overview.body || []).map(text => Object.assign(document.createElement('p'), { textContent: text })));
      ov.querySelector('.story-draft').hidden = !o.overview.draft;
      this.el.veil.classList.remove('is-deep');
      ov.classList.add('is-on');
      ov.querySelector('.story-continue').focus({ preventScroll: true });
      if (!(await this.wait(t.overviewMs, token, ov.querySelector('.story-ring-fill')))) return;
      ov.classList.remove('is-on');
    }
    this.el.veil.classList.remove('is-on');
    // The tour needs the 1763 frame on screen (its units and power colours).
    if (!(await this.waitSettled(token)) || !alive()) return;
    for (const stop of o.tour || []) {
      if (!(await this.tourStop(stop, t.powerMs, token, o.tour.some(s => s.draft !== false)))) return;
    }
    this.endIntro(o.end);
  }

  // Era card: dark veil, kicker, year, rule, subtitle (CSS staggers them). Leaves the veil on
  // (deep) for what follows; resolves false if the story was skipped.
  async eraCard(spec, ms, token) {
    const era = this.el.era;
    era.querySelector('.story-era-kicker').textContent = spec.kicker || '';
    era.querySelector('.story-era-year').textContent = spec.year || '';
    era.querySelector('.story-era-sub').textContent = spec.subtitle || '';
    era.classList.toggle('is-range', (spec.year || '').length > 6);
    this.el.veil.classList.add('is-on', 'is-deep');
    await new Promise(r => requestAnimationFrame(r));
    era.classList.add('is-on');
    const ok = await this.wait(ms, token);
    era.classList.remove('is-on');
    return ok;
  }

  async tourStop(stop, ms, token, draft) {
    const app = this.app, history = app.history;
    const frame = history.frame;
    if (!frame) return true;
    const units = frame.features.filter(f => f.properties.administeringPower === stop.power || history.homeOf(f.properties) === stop.power);
    if (!units.length) { console.warn(`Story: no 1763 units for ${stop.power}`); return true; }
    const g = this.group.append('g').attr('class', 'story-tour').attr('data-power', stop.power);
    // Veil over everything but the power's units (map space, so it follows the map exactly).
    const id = `story-tour-mask-${++this.serial}`;
    const mask = app.svg.select('defs').append('mask').attr('id', id).attr('class', 'story-mask').attr('maskUnits', 'userSpaceOnUse');
    const maskRect = mask.append('rect').attr('fill', '#fff');
    const maskHole = mask.append('path').attr('fill', '#000');
    const veil = g.append('path').attr('class', 'story-tour-veil').attr('mask', `url(#${id})`);
    const rim = g.append('path').attr('class', 'story-tour-rim').attr('fill', 'none').attr('filter', 'url(#history-glow)');
    // Flows: curved arrows from each colony point to the home port, drawn in turn.
    const flowSpecs = stop.home ? (stop.flows || []) : [];
    const flowPaths = flowSpecs.map((f, i) => g.append('path').attr('class', 'story-flow')
      .attr('marker-end', 'url(#story-arrow)').style('animation-delay', `${400 + i * 350}ms`));
    // Projected geometry; drawn again by reproject() after a resize.
    const draw = () => {
      const d = units.map(f => history.pathFor(f).d).join(' ');
      const [[x0, y0], [x1, y1]] = app.path.bounds({ type: 'Sphere' });
      for (const node of [mask, maskRect]) node.attr('x', x0 - 50).attr('y', y0 - 50).attr('width', x1 - x0 + 100).attr('height', y1 - y0 + 100);
      maskHole.attr('d', d);
      veil.attr('d', app.path({ type: 'Sphere' }));
      rim.attr('d', d);
      const home = stop.home && app.projection(stop.home.at);
      flowSpecs.forEach((f, i) => {
        const p = home && app.projection(f.at);
        if (!p) { flowPaths[i].attr('d', null); return; }
        const [ax, ay] = p, [bx, by] = home;
        const len = Math.hypot(bx - ax, by - ay);
        const nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
        const bend = 0.18 * len * (ny > 0 ? -1 : 1);   // bow the curve upwards (north) on screen
        const cx = (ax + bx) / 2 + nx * bend, cy = (ay + by) / 2 + ny * bend;
        flowPaths[i].attr('d', `M${ax},${ay} Q${cx},${cy} ${bx},${by}`);
      });
    };
    draw();
    const home = stop.home && app.projection(stop.home.at);
    const flows = flowSpecs.map(f => ({ f, p: app.projection(f.at) })).filter(x => x.p && home);
    this.ensureArrow();
    const entry = { wrap: g, mask, reproject: draw };
    this.overlays.push(entry);
    g.style('opacity', 0).transition('story').duration(reducedMotion() ? 0 : 500).style('opacity', 1);
    if (stop.home) this.tag(stop.home.at, stop.home.label, 'home');
    // Staggered tags: their timers are cancelled with the tags (clearTags), so a Continue pressed
    // before they appear cannot leave them on the next card at a stale place (bug, 2026-12-10).
    this.tagTimers = (this.tagTimers || []).concat(flows.map(({ f }, i) => setTimeout(() => { if (token === this.token) this.tag(f.tagAt || f.at, f.label); }, reducedMotion() ? 0 : 400 + i * 350)));
    // Caption: the power's name in its wash, one line, ring and Continue.
    const cap = this.el.caption;
    const colour = history.display?.(stop.power)?.color || history.powers.get(stop.power)?.color || '#ccc';
    cap.querySelector('.story-caption-swatch').style.background = colour;
    cap.querySelector('.story-caption-name').textContent = stop.name || history.powerName?.(stop.power) || stop.power;
    cap.querySelector('.story-caption-line').textContent = stop.text || '';
    cap.querySelector('.story-draft').hidden = !draft;
    cap.classList.add('is-on');
    const ok = await this.wait(ms, token, cap.querySelector('.story-ring-fill'));
    this.clearTags();
    this.fadeOverlays(ok ? 300 : 0);
    return ok;
  }

  ensureArrow() {
    const defs = this.app.svg.select('defs');
    if (defs.select('#story-arrow').node()) return;
    defs.append('marker').attr('id', 'story-arrow').attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5)
      .attr('markerWidth', 7).attr('markerHeight', 7).attr('orient', 'auto-start-reverse').attr('markerUnits', 'userSpaceOnUse')
      .append('path').attr('d', 'M0,0 L10,5 L0,10 z').attr('class', 'story-arrow-head');
  }

  endIntro(text) {
    this.clearTags();
    this.fadeOverlays(0);
    for (const n of [this.el.era, this.el.overview, this.el.caption, this.el.veil]) n.classList.remove('is-on', 'is-deep');
    this.onContinue = null;
    this.app.root.classList.remove('is-intro');
    this.lock(false);
    this.mode = null;
    this.app.root.classList.add('is-play-hint');
    this.app.el.play.addEventListener('click', () => this.app.root.classList.remove('is-play-hint'), { once: true });
    this.toast(text || 'Press Play to begin');
  }

  // ── Year counter and playhead ───────────────────────────────────────────────
  // Moves the counter (header year) and the playhead between two years, resolving true when
  // done or false when the story was skipped meanwhile.
  runYears(from, to, ms, onYear = null, easing = ease) {
    const token = this.token;
    const app = this.app;
    const show = y => {
      app.el.year.textContent = Math.round(y);
      app.root.dataset.storyYear = Math.round(y);
      this.paintPlayhead(y);
      onYear?.(y);
    };
    if (from === to) { show(to); return Promise.resolve(token === this.token); }
    if (reducedMotion() || !ms) { show(to); return Promise.resolve(token === this.token); }
    return new Promise(resolve => {
      const t0 = performance.now();
      const tick = now => {
        if (token !== this.token) return resolve(false);
        const t = Math.min(1, (now - t0) / ms);
        show(from + (to - from) * easing(t));
        if (t < 1) requestAnimationFrame(tick); else resolve(true);
      };
      requestAnimationFrame(tick);
    });
  }

  paintPlayhead(year) {
    const f = this.app.frames();
    let i = 0;
    while (i < f.length - 2 && year >= f[i + 1].year) i++;
    const span = f[i + 1].year - f[i].year;
    const frac = Math.max(0, Math.min(1, (year - f[i].year) / span));
    this.app.paintTimeline(i + frac, f.length);
  }

  // ── One beat ───────────────────────────────────────────────────────────────
  // Kinds of beat: overlay (unit / units from `frame` laid over the current map while the counter
  // runs), switch (`switch: true`: the real `into` keyframe is switched in while the camera stays
  // on the beat), or focus only (neither: camera and card).
  async playBeat(beat, frame, token, from = beat.from) {
    const alive = () => token === this.token;
    const app = this.app;
    // A transition beat opens with its own era card (e.g. 1826 – 1914 before the Berlin card).
    if (beat.era) {
      const eraMs = reducedMotion() ? 1500 : (this.data.opening?.timing?.eraMs ?? 4200);
      if (!(await this.eraCard(beat.era, eraMs, token))) return false;
      this.el.veil.classList.remove('is-on', 'is-deep');
    }
    this.app.root.classList.add('is-story-beat');
    this.fillCard(beat);
    const T = this.boxTransform(beat.camera);
    if (T) {
      this.cameraBox = beat.camera;
      await app.animateTo(T, { duration: reducedMotion() ? 1 : 1900 });
      if (!alive()) return false;
      // A resize during the flight interrupted it (the engine reset the camera): land now.
      if (!app.state.flying && !this.sameTransform(app.transform, this.boxTransform(beat.camera))) this.onResize();
    }
    // A beat changes one unit (the beat's own unit fields) or several in turn (beat.units, each
    // revealed when the counter reaches its `at` year); `keep` parts only get an outline, at the end.
    const changeMs = reducedMotion() ? 0 : beat.changeMs ?? this.timing.changeMs;
    const specs = beat.units || (beat.unit ? [beat] : []);
    const parts = frame ? specs.map(spec => ({ spec, shape: this.drawOverlay(spec, frame, beat) })).filter(p => p.shape) : [];
    const timed = parts.filter(p => !p.spec.keep);
    const partMs = beat.units ? Math.min(changeMs, beat.partMs ?? changeMs * 0.3) : changeMs;
    this.pin(beat);
    this.el.card.classList.add('is-on');
    // Reading: ring counts down, Continue cuts it short.
    this.el.phase.textContent = 'Reading';
    if (!(await this.wait(beat.readMs ?? this.timing.readMs, token, true))) return false;
    // Focus only: the card was the beat.
    if (!beat.switch && !parts.length && from === beat.to) { this.hideBeat(); return true; }
    // Change: the counter runs while the unit spreads from the origin (overlay), or while the real
    // keyframe switches in under the camera (switch).
    this.el.phase.textContent = from === beat.to ? `${beat.to}` : `${from} → ${beat.to}`;
    this.el.next.hidden = true;
    this.setRing(1);
    const started = new Set();
    let revealEnd = 0;
    const onYear = y => {
      for (const part of timed) {
        if (started.has(part) || y < (part.spec.at ?? from)) continue;
        started.add(part);
        // Every part spreads for its full partMs, also one dated at the end year (Africa 1884):
        // clipped to the time left, those popped in with no spread. The beat waits for them below.
        part.shape.reveal(partMs);
        revealEnd = Math.max(revealEnd, performance.now() + partMs);
        // tags: "labelled" names only the parts that carry their own label (Africa: many units).
        if (beat.units && (beat.tags !== 'labelled' || part.spec.label)) this.tag(part.spec.tagAt || part.shape.at, part.shape.label);
      }
    };
    if (beat.switch) {
      // The real frame comes in; overlays of earlier beats in this segment fade under it.
      app.setYear(beat.into);
      const years = this.runYears(from, beat.to, changeMs);
      if (!(await this.waitSettled(token))) return false;
      this.fadeOverlays(500);
      if (!(await years)) return false;
      app.el.year.textContent = beat.to;
    } else {
      onYear(from);
      // Several units dated in turn: the counter runs at an even pace, so each one arrives at its
      // own year's share of the change (eased, the Berlin fill crawled 1884 → 1885 for 4 s and
      // then crowded 28 of its 34 units into 7 s).
      if (!(await this.runYears(from, beat.to, changeMs, onYear, beat.units ? d3.easeLinear : ease))) return false;
      const rest = revealEnd - performance.now();
      if (rest > 30 && !(await this.wait(rest, token))) return false;
    }
    parts.forEach(p => { if (!p.spec.keep) p.shape.settle(); });
    for (const part of parts.filter(p => p.spec.keep)) {
      part.shape.reveal(reducedMotion() ? 0 : 900);
      if (part.spec.label) this.tag(part.shape.at, part.spec.label, true);
    }
    if (beat.endPin?.at) this.pin({ origin: beat.endPin.at, originLabel: beat.endPin.label });
    this.el.next.hidden = false;
    this.el.phase.textContent = '';
    if (!(await this.wait(this.timing.afterMs, token, true))) return false;
    this.hideBeat();
    return true;
  }

  // Resolves after ms (true), on Continue (true) or when the story is skipped (false).
  wait(ms, token, ring = false) {
    const ringEl = ring === true ? this.el.ringFill : ring || null;
    return new Promise(resolve => {
      const t0 = performance.now();
      let raf = 0, done = false;
      const finish = ok => {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        this.onContinue = null;
        resolve(ok);
      };
      this.onContinue = () => finish(token === this.token);
      const tick = now => {
        if (token !== this.token) return finish(false);
        const t = Math.min(1, (now - t0) / ms);
        if (ringEl) ringEl.style.strokeDashoffset = String(100 * t);
        if (t >= 1) return finish(true);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
  }

  setRing(left) {
    this.el.ringFill.style.strokeDashoffset = String(100 * (1 - left));
  }

  fillCard(beat) {
    this.el.kicker.textContent = beat.kicker || `${beat.from} – ${beat.to}`;
    this.el.title.textContent = beat.title;
    this.el.body.replaceChildren(...(beat.body || []).map(text => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    }));
    this.el.mapNote.textContent = beat.mapNote || '';
    this.el.next.hidden = false;
    this.setRing(1);
    this.el.card.scrollTop = 0;
  }

  hideBeat() {
    this.clearTags();
    this.el.card.classList.remove('is-on');
    this.el.pin.classList.remove('is-on');
    this.pinAt = null;
    this.onContinue = null;
    this.app.root.classList.remove('is-story-beat');
  }

  sameTransform(a, b) {
    return !!a && !!b && Math.abs(a.k - b.k) < 1e-3 && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
  }

  async backToWorld(instant = false) {
    const app = this.app;
    this.cameraBox = null;
    if (instant || reducedMotion()) { app.stopCamera(); app.svg.call(app.zoom.transform, d3.zoomIdentity); return true; }
    return app.animateTo(d3.zoomIdentity, { isBack: true, duration: 1500 });
  }

  // The card's settled right edge in stage px (the card sits in from the left edge on desktop).
  // Layout offsets, not the on-screen box: its slide-in transform must not move the camera, and
  // under the plate's screen scale (CSS zoom, --ui) the offsets are in the card's own px.
  cardRight(fallback) {
    const card = this.el.card;
    if (!card.offsetWidth) return fallback;
    const ui = parseFloat(this.app.root.style.getPropertyValue('--ui')) || 1;
    return (card.offsetLeft + card.offsetWidth) * ui;
  }

  // Portrait tablet: the card's settled top edge in stage px (the card sits under the map).
  cardTop(fallback) {
    const card = this.el.card;
    if (!card.offsetHeight) return fallback;
    const ui = parseFloat(this.app.root.style.getPropertyValue('--ui')) || 1;
    // The card grows up from a fixed bottom edge to at most 40% of the height: keep room for
    // the tallest card, so the camera does not depend on this card's length.
    return (card.offsetTop + card.offsetHeight) * ui - this.app.height * 0.4;
  }

  // Room the card leaves the camera: beside it on a desktop, above it on a portrait tablet.
  besideCard(ins, fallback) {
    const app = this.app;
    const ui = parseFloat(app.root.style.getPropertyValue('--ui')) || 1;
    if (app.root.classList.contains('is-portrait')) {
      ins.left = 24 * ui; ins.right = 24 * ui;
      ins.bottom = Math.max(ins.bottom, app.height - this.cardTop(app.height * 0.55) + 20);
    } else ins.left = Math.max(ins.left, this.cardRight(fallback) + 40);
    return ins;
  }

  // Camera box: like the engine's region frame, but leaving room for the story card.
  boxTransform(bbox) {
    if (!bbox) return null;
    const app = this.app;
    const [w, s, e, n] = bbox;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const lon = w + (e - w) * i / 12, lat = s + (n - s) * i / 12;
      pts.push([lon, s], [lon, n], [w, lat], [e, lat]);
    }
    const xy = pts.map(p => app.projection(p)).filter(Boolean);
    const x0 = d3.min(xy, p => p[0]), x1 = d3.max(xy, p => p[0]);
    const y0 = d3.min(xy, p => p[1]), y1 = d3.max(xy, p => p[1]);
    const ins = { ...app.insets('regionInsets') };
    const narrow = app.root.classList.contains('is-narrow');
    const card = this.el.card.getBoundingClientRect();
    if (narrow) ins.bottom = Math.max(ins.bottom, (card.height || app.height * 0.46) + 24);
    else this.besideCard(ins, 440);
    const aw = app.width - ins.left - ins.right, ah = app.height - ins.top - ins.bottom;
    const k = Math.max(1, Math.min(app.cfg.camera.maxScale, Math.min(aw / (x1 - x0), ah / (y1 - y0))));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return d3.zoomIdentity.translate(ins.left + aw / 2 - k * cx, ins.top + ah / 2 - k * cy).scale(k);
  }

  onResize() {
    if (!this.active && !this.overlays.length) return;
    const app = this.app;
    if (this.active && this.cameraBox && !app.state.flying) {
      const T = this.boxTransform(this.cameraBox);
      if (T) { app.stopCamera(); app.svg.call(app.zoom.transform, T); }
    }
    for (const o of this.overlays) o.reproject?.();
    this.placePin();
    this.placeTags();
  }

  pin(beat) {
    if (!beat.origin) return;
    this.pinAt = beat.origin;
    this.el.pinLabel.textContent = beat.originLabel || '';
    this.placePin();
    this.el.pin.classList.add('is-on');
  }

  placePin() {
    if (!this.pinAt) return;
    const app = this.app;
    const p = app.projection(this.pinAt);
    if (!p) return;
    const t = app.transform || d3.zoomIdentity;
    const stage = app.el.stage.getBoundingClientRect(), root = app.root.getBoundingClientRect();
    const x = stage.left - root.left + t.applyX(p[0]);
    // Near the right edge the label sits on the left of the dot.
    this.el.pin.classList.toggle('is-flipped', x > root.width - 230);
    this.el.pin.style.left = `${x}px`;
    this.el.pin.style.top = `${stage.top - root.top + t.applyY(p[1])}px`;
  }

  // ── Overlays ───────────────────────────────────────────────────────────────
  // One unit from a snapshot (spec: unit, clipBox | clipLon, origin, paint, settler, keep), laid
  // over the 1763 map: wash, settler hatch, rim. A `keep` spec only gets a dashed outline (what
  // the old power still holds at the end of the beat). Returns { at, label, reveal(ms), settle() }.
  drawOverlay(spec, frame, beat = spec) {
    const app = this.app, history = app.history;
    const feature = frame?.features?.find(f => f.properties.id === spec.unit);
    if (!feature) { console.warn(`Story: unit ${spec.unit} not in the ${beat.frame} frame`); return null; }
    const g = feature.geometry;
    const polygons = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    // Keep the unit's own polygons whose centroid lies in clipBox [w, s, e, n] (or clipLon).
    const [lo, hi] = spec.clipLon || [-180, 180];
    const [w, s, e, n] = spec.clipBox || [lo, -90, hi, 90];
    const kept = polygons.filter(poly => {
      const [lon, lat] = d3.geoCentroid({ type: 'Polygon', coordinates: poly });
      return lon >= w && lon <= e && lat >= s && lat <= n;
    });
    if (!kept.length) return null;
    const shape = { type: 'Feature', properties: feature.properties, geometry: { type: 'MultiPolygon', coordinates: kept } };
    const at = spec.origin || feature.properties.label || d3.geoCentroid(shape);
    // Everything projected lives in `geo`, rebuilt by reproject() after a resize; the reveal
    // reads geo.R on every tick, so a disc still growing keeps growing on the new map.
    const pad = 20;
    const measure = () => {
      const d = app.path(shape);
      const [[x0, y0], [x1, y1]] = app.path.bounds(shape);
      const origin = app.projection(at) || app.path.centroid(shape);
      const R = Math.max(...[[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => Math.hypot(x - origin[0], y - origin[1]))) * 1.2 + 8;
      return { d, box: [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad], origin, R };
    };
    let geo = measure();
    const wrap = this.group.append('g').attr('class', 'story-overlay').attr('data-beat', beat.id).attr('data-unit', spec.unit);
    const label = spec.label || feature.properties.name;
    if (spec.keep) {
      const rim = wrap.append('path').attr('class', 'story-keep').attr('d', geo.d).attr('fill', 'none').style('opacity', 0);
      this.overlays.push({ wrap, mask: null, beat, reproject() { geo = measure(); rim.attr('d', geo.d); } });
      return {
        at, label,
        reveal(ms) { rim.transition('story').duration(ms).style('opacity', 1); },
        settle() { rim.interrupt('story').style('opacity', 1); },
      };
    }
    const id = `story-mask-${beat.id}-${++this.serial}`;
    const defs = app.svg.select('defs');
    // mask-type alpha: a white disc with a soft alpha edge (same picture, no luminance pass).
    const mask = defs.append('mask').attr('id', id).attr('class', 'story-mask').attr('maskUnits', 'userSpaceOnUse').style('mask-type', 'alpha');
    const disc = mask.append('circle').attr('r', 0).attr('fill', 'url(#history-spread-disc)');
    const placeMask = () => {
      const [x, y, w, h] = geo.box;
      mask.attr('x', x).attr('y', y).attr('width', w).attr('height', h);
      disc.attr('cx', geo.origin[0]).attr('cy', geo.origin[1]);
    };
    placeMask();
    const body = wrap.append('g').attr('mask', `url(#${id})`);
    // Once the disc covers the shape (its opaque core reaches past every corner of the bounds)
    // the mask changes nothing: drop it, so a settled overlay paints as a plain path (47 masked
    // groups made every camera frame over Africa re-rasterise 47 masks).
    let masked = true;
    const unmask = () => { masked = false; body.attr('mask', null); mask.remove(); };
    // paint "independent": the shape is drawn as an independent state whatever its status in
    // the frame it was taken from (Saint-Domingue's 1763 outline for Haiti in 1804).
    const paint = spec.paint ?? beat.paint;
    const independent = paint === 'independent' || feature.properties.status === 'independent';
    const fill = independent ? app.theme.palette?.independent || '#f4ecd6' : history.fill(feature.properties);
    const washPath = body.append('path').attr('class', 'story-fill').attr('d', geo.d).attr('fill', fill);
    const settler = paint === 'independent' ? !!spec.settler : history.isSettler(feature.properties, frame);
    const hatch = settler ? body.append('path').attr('class', 'story-settler history-settler').attr('d', geo.d)
      .attr('fill', 'url(#pat-settler)').style('filter', frame.snapshotDate < '1914' ? 'grayscale(1)' : null).style('opacity', 0) : null;
    // Rims share one glow filter (one group above every overlay wash) instead of one each.
    const rim = this.rimLayer().append('path').attr('class', 'story-rim').attr('d', geo.d).attr('fill', 'none')
      .attr('data-beat', beat.id).attr('data-unit', spec.unit).style('opacity', 0);
    const reproject = () => {
      geo = measure();
      for (const node of [washPath, hatch, rim]) node?.attr('d', geo.d);
      if (masked) placeMask();
    };
    this.overlays.push({ wrap, mask, rim, beat, reproject });
    return {
      at, label,
      reveal(ms) {
        if (!ms) { this.settle(); return; }
        disc.transition('story').duration(ms).ease(d3.easeCubicInOut)
          .tween('r', function () { return t => this.setAttribute('r', geo.R * t); }).on('end', unmask);
        hatch?.transition('story').delay(ms * 0.55).duration(ms * 0.45).style('opacity', 1);
        rim.transition('story').delay(ms * 0.7).duration(ms * 0.3).style('opacity', 1);
      },
      settle() {
        disc.interrupt('story');
        unmask();
        hatch?.interrupt('story').style('opacity', 1);
        rim.interrupt('story').style('opacity', 1);
      },
    };
  }

  // A small screen-space name tag ("Chile · 1818") at a map point, for multi-unit beats.
  // keep: true = what an old power keeps (carmine), 'home' = a home port in the opening tour.
  tag(lonlat, text, keep = false) {
    if (!lonlat || !text) return;
    const app = this.app;
    const p = app.projection(lonlat);
    if (!p) return;
    const t = app.transform || d3.zoomIdentity;
    const stage = app.el.stage.getBoundingClientRect(), root = app.root.getBoundingClientRect();
    const node = document.createElement('span');
    node.className = `story-tag${keep === 'home' ? ' is-home' : keep ? ' is-keep' : ''}`;
    node.setAttribute('aria-hidden', 'true');
    node.textContent = text;
    node.__lonlat = lonlat;
    node.style.left = `${stage.left - root.left + t.applyX(p[0])}px`;
    node.style.top = `${stage.top - root.top + t.applyY(p[1])}px`;
    this.layer.append(node);
    requestAnimationFrame(() => node.classList.add('is-on'));
  }

  // Tags back on their map points (after a resize or a camera change).
  placeTags() {
    const app = this.app;
    const tags = this.layer.querySelectorAll('.story-tag');
    if (!tags.length) return;
    const t = app.transform || d3.zoomIdentity;
    const stage = app.el.stage.getBoundingClientRect(), root = app.root.getBoundingClientRect();
    for (const node of tags) {
      const p = node.__lonlat && app.projection(node.__lonlat);
      if (!p) continue;
      node.style.left = `${stage.left - root.left + t.applyX(p[0])}px`;
      node.style.top = `${stage.top - root.top + t.applyY(p[1])}px`;
    }
  }

  clearTags() {
    (this.tagTimers || []).forEach(clearTimeout);
    this.tagTimers = [];
    this.layer.querySelectorAll('.story-tag').forEach(n => n.remove());
  }

  // The shared rim group (one glow filter for every overlay rim), kept above the washes.
  rimLayer() {
    if (!this.rims?.node()?.isConnected) {
      this.rims = this.group.append('g').attr('class', 'story-rims').attr('filter', 'url(#history-glow)');
    }
    this.group.node().append(this.rims.node());
    return this.rims;
  }

  fadeOverlays(ms) {
    const list = this.overlays;
    this.overlays = [];
    for (const { wrap, mask, rim } of list) {
      const drop = () => { wrap.remove(); rim?.remove(); mask?.remove(); };
      if (!ms) { wrap.interrupt('story-out'); rim?.interrupt('story'); drop(); continue; }
      rim?.interrupt('story').transition('story-out').duration(ms).style('opacity', 0);
      wrap.transition('story-out').duration(ms).style('opacity', 0).on('end.drop', drop).on('interrupt.drop', drop);
    }
  }

  clearOverlays() { this.fadeOverlays(0); }
}
