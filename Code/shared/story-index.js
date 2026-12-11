// Story cards index (free mode, 2026-12-10). AI-assisted (front-end code); the card text is the
// author's, read from the story data, unchanged.
//
// A "Story cards" button in the title plate lists every card of both acts in story order.
// A card with a place goes to its year, flies there and opens on its map mark (the same entry
// the map shows in free mode). A card without one (the openings, the 2008 comparison, the
// ending) opens in the list's own reader.

const datePart = kicker => (kicker || '').split(' · ')[0];

export class StoryIndex {
  constructor(app, act1Story, act2Story) {
    this.app = app;
    this.groups = [];
    const placed = id => app.eventById.get(id);
    if (act1Story?.beats?.length) {
      const items = [];
      const o = act1Story.opening;
      if (o?.overview) items.push({ kicker: o.overview.kicker, title: o.overview.title, body: o.overview.body || [] });
      for (const t of o?.tour || []) items.push({ kicker: o.overview?.kicker, title: t.name, body: [t.text].filter(Boolean) });
      for (const b of act1Story.beats) items.push({ kicker: b.kicker, title: b.title, body: b.body || [], note: b.mapNote, event: placed(`a1-${b.id}`) });
      this.groups.push({ title: 'Act I · Formal Independence', items });
    }
    if (act2Story?.beats?.length) {
      const items = [];
      const o = act2Story.opening?.overview;
      if (o) items.push({ kicker: o.kicker, title: o.title, body: o.body || [] });
      for (const b of act2Story.beats) items.push({ kicker: b.kicker, title: b.title, body: b.body || [], note: b.mapNote, event: placed(`a2-${b.id}`) });
      const e = act2Story.ending;
      if (e) items.push({ kicker: e.kicker, title: e.title, body: e.body || [] });
      this.groups.push({ title: 'Act II · Trade Dependence', items });
    }
    if (!this.groups.length) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mod-credits-open mod-cards-open';
    button.textContent = 'Story cards';
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', e => { e.stopPropagation(); this.open(); });
    app.root.querySelector('.mod-header')?.append(button);
    this.button = button;

    const veil = document.createElement('div');
    veil.className = 'mod-credits-veil mod-cards-veil';
    veil.hidden = true;
    veil.innerHTML = `
      <section class="mod-credits mod-cards" role="dialog" aria-modal="true" aria-labelledby="mod-cards-title" tabindex="-1">
        <button type="button" class="mod-credits-close" aria-label="Close story cards">×</button>
        <div class="mod-cards-view"></div>
      </section>`;
    app.root.append(veil);
    this.veil = veil;
    this.panel = veil.querySelector('.mod-cards');
    this.view = veil.querySelector('.mod-cards-view');
    veil.addEventListener('click', e => { if (e.target === veil) this.close(); });
    for (const type of ['pointerdown', 'wheel', 'keydown']) this.panel.addEventListener(type, e => e.stopPropagation());
    veil.querySelector('.mod-credits-close').addEventListener('click', () => this.close());
    this.panel.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
      if (e.key !== 'Tab') return;
      const stops = [...this.panel.querySelectorAll('button, a[href]')];
      const first = stops[0], last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  showList() {
    const frag = document.createDocumentFragment();
    const h = document.createElement('h2');
    h.id = 'mod-cards-title';
    h.textContent = 'Story cards';
    frag.append(h);
    for (const g of this.groups) {
      const sec = document.createElement('section');
      sec.append(Object.assign(document.createElement('h3'), { textContent: g.title }));
      const list = document.createElement('ol');
      list.className = 'mod-cards-list';
      for (const item of g.items) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mod-cards-item';
        b.innerHTML = '<span class="mod-cards-date"></span><span class="mod-cards-name"></span><span class="mod-cards-where"></span>';
        b.querySelector('.mod-cards-date').textContent = datePart(item.kicker);
        b.querySelector('.mod-cards-name').textContent = item.title;
        b.querySelector('.mod-cards-where').textContent = item.event ? 'On the map' : 'Read here';
        b.addEventListener('click', () => (item.event ? this.go(item.event) : this.read(item)));
        li.append(b);
        list.append(li);
      }
      sec.append(list);
      frag.append(sec);
    }
    this.view.replaceChildren(frag);
    this.panel.scrollTop = 0;
  }

  // A card without a place, in the list's reader: the same kicker, title, text and map note.
  read(item) {
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'mod-cards-back';
    back.textContent = '← All story cards';
    back.addEventListener('click', () => { this.showList(); this.panel.querySelector('.mod-cards-item')?.focus({ preventScroll: true }); });
    const kicker = Object.assign(document.createElement('p'), { className: 'mod-credits-kicker', textContent: item.kicker || '' });
    const h = Object.assign(document.createElement('h2'), { id: 'mod-cards-title', textContent: item.title });
    const body = document.createElement('div');
    body.className = 'mod-cards-body';
    body.append(...item.body.map(t => Object.assign(document.createElement('p'), { textContent: t })));
    const parts = [back, kicker, h, body];
    if (item.note) parts.push(Object.assign(document.createElement('p'), { className: 'mod-cards-note', textContent: item.note }));
    this.view.replaceChildren(...parts);
    this.panel.scrollTop = 0;
    back.focus({ preventScroll: true });
  }

  // A placed card: its act and year, a flight to its region, then the card on its mark.
  async go(ev) {
    const app = this.app;
    this.close(false);
    app.stop();
    if (app.state.cardId) app.closeCard({ silent: true });
    if (app.state.act !== ev.act) app.setAct(ev.act);
    const frames = app.frames().map(f => f.year);
    const year = frames.find(y => y >= ev.year) ?? frames[frames.length - 1];
    if (app.state.year !== year) app.setYear(year);
    const token = this.token = (this.token || 0) + 1;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (let t = 0; t < 60 && !(app.frameReady?.() ?? true); t++) await wait(100);
    if (token !== this.token) return;
    app.refreshEvents();
    if (!app.eventById.get(ev.id) || !app.events.some(e => e.id === ev.id)) return;
    app.flyToRegion(ev.regionId, [ev.lon, ev.lat]);
    await wait(120);
    for (let t = 0; t < 80 && app.state.flying; t++) await wait(100);
    if (token !== this.token) return;
    app.openCard(ev.id);
  }

  open() {
    this.returnTo = document.activeElement;
    this.showList();
    this.veil.hidden = false;
    this.veil.querySelector('.mod-credits-close').focus({ preventScroll: true });
  }

  close(restore = true) {
    if (this.veil.hidden) return;
    this.veil.hidden = true;
    if (restore) (this.returnTo?.isConnected ? this.returnTo : this.button).focus({ preventScroll: true });
  }
}
