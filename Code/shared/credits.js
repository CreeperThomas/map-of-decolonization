// Sources & Credits panel (2026-12-10). The citations are the author's, verbatim, in
// data/credits.json; this file only lays them out. AI-assisted (front-end code).
//
// A button in the title plate opens a dialog over the map. Web addresses in the entries become
// links; their text is left exactly as written.

const DATA = new URL('../data/credits.json', import.meta.url);
const LINK = /(https?:\/\/[^\s，]+|(?:www\.)?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:org|com|gov|int|ch|at|uk|fr|nz|ca)(?:\/[^\s，]*)?)/g;

function linkify(text) {
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    let url = m[0];
    // A sentence full stop or comma after the address is not part of it.
    while (/[.,;)]$/.test(url)) url = url.slice(0, -1);
    frag.append(text.slice(last, m.index));
    const a = document.createElement('a');
    a.href = /^https?:/.test(url) ? url : `https://${url}`;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = url;
    frag.append(a);
    last = m.index + url.length;
  }
  frag.append(text.slice(last));
  return frag;
}

export class Credits {
  constructor(app) {
    this.app = app;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mod-credits-open';
    button.textContent = 'Sources & Credits';
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', e => { e.stopPropagation(); this.open(); });
    app.root.querySelector('.mod-header')?.append(button);
    this.button = button;

    const veil = document.createElement('div');
    veil.className = 'mod-credits-veil';
    veil.hidden = true;
    veil.innerHTML = `
      <section class="mod-credits" role="dialog" aria-modal="true" aria-labelledby="mod-credits-title" tabindex="-1">
        <button type="button" class="mod-credits-close" aria-label="Close sources and credits">×</button>
        <p class="mod-credits-kicker"></p>
        <h2 id="mod-credits-title">Sources &amp; Credits</h2>
        <div class="mod-credits-body"><p class="mod-credits-loading">Loading…</p></div>
      </section>`;
    app.root.append(veil);
    this.veil = veil;
    this.panel = veil.querySelector('.mod-credits');
    veil.addEventListener('click', e => { if (e.target === veil) this.close(); });
    for (const type of ['pointerdown', 'wheel', 'keydown']) this.panel.addEventListener(type, e => e.stopPropagation());
    veil.querySelector('.mod-credits-close').addEventListener('click', () => this.close());
    this.panel.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
      if (e.key !== 'Tab') return;
      // Keep Tab inside the dialog.
      const stops = [...this.panel.querySelectorAll('button, a[href]')];
      const first = stops[0], last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  async load() {
    if (this.loaded) return;
    this.loaded = true;
    const body = this.panel.querySelector('.mod-credits-body');
    try {
      const data = await fetch(DATA).then(r => r.json());
      this.panel.querySelector('.mod-credits-kicker').textContent = data.kicker || '';
      body.replaceChildren(...data.sections.map(s => {
        const sec = document.createElement('section');
        const h = document.createElement('h3');
        h.textContent = s.heading;
        sec.append(h);
        for (const n of s.notes || []) { const p = document.createElement('p'); p.className = 'mod-credits-note'; p.append(linkify(n)); sec.append(p); }
        for (const e of s.entries || []) { const p = document.createElement('p'); p.className = 'mod-credits-entry'; p.append(linkify(e)); sec.append(p); }
        return sec;
      }));
    } catch (error) {
      this.loaded = false;
      body.replaceChildren(Object.assign(document.createElement('p'), { textContent: 'The source list could not be loaded.' }));
    }
  }

  open() {
    this.returnTo = document.activeElement;
    this.veil.hidden = false;
    this.app.root.classList.add('has-credits');
    this.panel.scrollTop = 0;
    this.load();
    this.veil.querySelector('.mod-credits-close').focus({ preventScroll: true });
  }

  close() {
    if (this.veil.hidden) return;
    this.veil.hidden = true;
    this.app.root.classList.remove('has-credits');
    (this.returnTo?.isConnected ? this.returnTo : this.button).focus({ preventScroll: true });
  }
}
