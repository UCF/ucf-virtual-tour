import { h, icon, nextId } from './dom.js';
import { Panorama } from './panorama.js';

const MOBILE = '(max-width: 860px)';

/**
 * The tour UI: a drawer of locations and their stops, a 360° panorama stage, an info card
 * for the current location, and dialogs for the video and the text version.
 *
 * URLs look like #/<location-id>/<stop-id>, so every stop can be linked to and the
 * browser's back button walks back through the tour.
 *
 * The root element fires `ucf-vt:navigate` and `ucf-vt:video` events, so analytics can be
 * added later without touching this code.
 */
export class Tour {
  constructor(root, data) {
    this.root = root;
    this.data = data;
    this.loc = 0;
    this.stop = 0;
    this.mobile = window.matchMedia(MOBILE);

    root.classList.add('ucf-vt');
    root.replaceChildren(this.build());
    this.panorama = new Panorama(this.viewerEl);

    window.addEventListener('hashchange', () => this.fromHash());
    window.addEventListener('resize', () => this.fitHeight());
    document.addEventListener('fullscreenchange', () => this.onFullscreen());
    // The drawer starts open beside the panorama on larger screens, and closed on phones,
    // where it slides in over the panorama. Crossing the breakpoint resets it.
    this.mobile.addEventListener('change', () => this.setDrawer(!this.mobile.matches, { moveFocus: false }));
    this.setDrawer(!this.mobile.matches, { moveFocus: false });

    this.fitHeight();
    if (!this.fromHash()) this.render();
  }

  /** Location order. A future audience/persona feature can return a different route here. */
  get route() {
    return this.data.locations;
  }

  get location() { return this.route[this.loc]; }
  get current() { return this.location.stops[this.stop]; }

  // -------------------------------------------------------------------------------------------
  // Building the DOM

  build() {
    const { title, subtitle, ctas } = this.data;
    this.drawerId = nextId('drawer');
    const infoTitleId = nextId('info-title');

    // Drawer
    this.locationEls = this.route.map((loc, i) => {
      const stopLinks = loc.stops.map((stop) =>
        h('li', {}, h('a', { class: 'ucf-vt__stop-link', href: hashFor(loc, stop), onclick: () => this.afterPick() }, stop.title)));
      const stopsList = h('ol', { class: 'ucf-vt__stops', 'aria-label': `${loc.title} stops` }, stopLinks);
      const link = h('a', { class: 'ucf-vt__location-link', href: hashFor(loc, loc.stops[0]), onclick: () => this.afterPick() },
        h('span', { class: 'ucf-vt__location-num', 'aria-hidden': 'true' }, String(i + 1)),
        h('span', { class: 'ucf-vt__location-name' }, loc.title),
        loc.stops.length > 1 && h('span', { class: 'ucf-vt__location-count' }, `${loc.stops.length} stops`));
      const item = h('li', { class: 'ucf-vt__location' }, link, stopsList);
      return { item, link, stopsList, stopLinks: stopLinks.map((li) => li.firstChild) };
    });

    this.drawerClose = h('button', { type: 'button', class: 'close ucf-vt__drawer-close', 'aria-label': 'Hide the list of locations', 'aria-controls': this.drawerId, onclick: () => this.setDrawer(false) }, icon('prev'));
    this.drawer = h('nav', { class: 'ucf-vt__drawer bg-faded', id: this.drawerId, 'aria-label': 'Tour locations' },
      h('div', { class: 'ucf-vt__drawer-head' },
        h('div', {},
          h('h2', { class: 'ucf-vt__title h4 font-condensed text-uppercase mb-0' }, title),
          subtitle && h('p', { class: 'ucf-vt__subtitle small text-muted mb-0' }, subtitle)),
        this.drawerClose),
      h('ol', { class: 'ucf-vt__locations' }, this.locationEls.map((l) => l.item)));
    this.scrim = h('div', { class: 'ucf-vt__scrim', hidden: true, onclick: () => this.setDrawer(false) });

    // Stage
    this.viewerHelpId = nextId('viewer-help');
    this.viewerEl = h('div', { class: 'ucf-vt__viewer', tabindex: '0', role: 'region', 'aria-roledescription': '360° panorama', 'aria-describedby': this.viewerHelpId });

    this.menuBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm ucf-vt__menu-btn', 'aria-controls': this.drawerId, 'aria-expanded': 'false', onclick: () => this.setDrawer(!this.drawerOpen) },
      icon('menu'), h('span', {}, 'Locations'));
    this.crumb = h('p', { class: 'ucf-vt__crumb' });
    const topbar = h('div', { class: 'ucf-vt__topbar' },
      this.menuBtn,
      this.crumb,
      ctas.length > 0 && h('ul', { class: 'ucf-vt__ctas' }, ctas.map((c) =>
        h('li', {}, h('a', { class: `btn btn-sm ${c.primary ? 'btn-primary' : 'btn-outline-inverse'}`, href: c.url }, c.label)))));

    this.infoEyebrow = h('p', { class: 'ucf-vt__info-eyebrow small text-uppercase font-weight-bold letter-spacing-2 text-muted mb-2' });
    this.infoTitle = h('h2', { class: 'ucf-vt__info-title h4 heading-underline', id: infoTitleId });
    this.infoBody = h('div', { class: 'ucf-vt__info-body' });
    this.videoBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => this.openVideo() }, icon('play'), h('span', {}, 'Watch the video'));
    this.nextBtn = h('button', { type: 'button', class: 'btn btn-outline-secondary btn-sm ucf-vt__next', onclick: () => this.step(1) });
    this.info = h('section', { class: 'ucf-vt__info card', 'aria-labelledby': infoTitleId },
      h('div', { class: 'card-block' },
        this.infoEyebrow, this.infoTitle, this.infoBody,
        h('div', { class: 'ucf-vt__info-actions' }, this.videoBtn, this.nextBtn)));

    this.prevCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', onclick: () => this.step(-1) }, icon('prev'), h('span', {}, 'Previous'));
    this.infoCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', 'aria-pressed': 'true', onclick: () => this.toggleInfo() }, icon('info'), h('span', {}, 'Info'));
    const textCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', onclick: () => this.openText() }, icon('text'), h('span', {}, 'Text version'));
    this.fullCtl = document.fullscreenEnabled
      ? h('button', { type: 'button', class: 'ucf-vt__ctl', 'aria-pressed': 'false', onclick: () => this.toggleFullscreen() }, icon('expand'), h('span', {}, 'Full screen'))
      : null;
    this.nextCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', onclick: () => this.step(1) }, icon('next'), h('span', {}, 'Next'));
    const controls = h('div', { class: 'ucf-vt__controls bg-inverse', role: 'group', 'aria-label': 'Tour controls' },
      this.prevCtl, this.infoCtl, textCtl, this.fullCtl, this.nextCtl);

    this.live = h('p', { class: 'sr-only', 'aria-live': 'polite' });

    this.videoDialog = this.buildDialog('video');
    this.textDialog = this.buildDialog('text');

    this.stage = h('div', { class: 'ucf-vt__stage' },
      this.viewerEl,
      h('p', { class: 'sr-only', id: this.viewerHelpId }, 'Drag, or use the arrow keys, to look around. Plus and minus zoom.'),
      topbar, this.info, controls, this.live);

    return h('div', { class: 'ucf-vt__shell' }, this.drawer, this.scrim, this.stage, this.videoDialog.el, this.textDialog.el);
  }

  buildDialog(kind) {
    const titleId = nextId(`${kind}-title`);
    const title = h('h2', { class: 'ucf-vt__dialog-title h4 heading-underline', id: titleId });
    const body = h('div', { class: 'ucf-vt__dialog-body' });
    const el = h('dialog', { class: `ucf-vt__dialog ucf-vt__dialog--${kind}`, 'aria-labelledby': titleId },
      h('div', { class: 'ucf-vt__dialog-head' }, title,
        h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => el.close() }, h('span', { 'aria-hidden': 'true' }, '×'))),
      body);
    // Clicking the backdrop (the dialog element itself, outside its content) closes it.
    el.addEventListener('click', (e) => { if (e.target === el) el.close(); });
    el.addEventListener('close', () => {
      if (kind === 'video') body.replaceChildren();   // stops playback
      this.returnFocus?.focus();
    });
    return { el, title, body };
  }

  // -------------------------------------------------------------------------------------------
  // Navigation

  /** Applies the location/stop in the URL hash. Returns false if the hash isn't a tour hash. */
  fromHash() {
    const match = /^#\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(window.location.hash);
    if (!match) return false;
    const loc = this.route.findIndex((l) => l.id === match[1]);
    if (loc < 0) return false;
    const stop = Math.max(0, this.route[loc].stops.findIndex((s) => s.id === match[2]));
    this.loc = loc;
    this.stop = stop;
    this.render();
    return true;
  }

  goTo(loc, stop) {
    const hash = hashFor(this.route[loc], this.route[loc].stops[stop]);
    if (window.location.hash === hash) return;
    window.location.hash = hash;   // the hashchange listener renders
  }

  /** Moves one stop forward or back, crossing into the next or previous location. */
  step(dir) {
    const target = this.neighbor(dir);
    if (target) this.goTo(target.loc, target.stop);
  }

  neighbor(dir) {
    let { loc, stop } = this;
    stop += dir;
    if (stop >= this.route[loc].stops.length) { loc += 1; stop = 0; }
    if (stop < 0) { loc -= 1; if (loc >= 0) stop = this.route[loc].stops.length - 1; }
    if (loc < 0 || loc >= this.route.length) return null;
    return { loc, stop };
  }

  afterPick() {
    if (this.mobile.matches) this.setDrawer(false);
  }

  // -------------------------------------------------------------------------------------------
  // Rendering

  render() {
    const loc = this.location;
    const stop = this.current;
    const count = loc.stops.length;
    const position = count > 1 ? `Stop ${this.stop + 1} of ${count}` : '';

    this.locationEls.forEach((el, i) => {
      const here = i === this.loc;
      el.item.classList.toggle('is-current', here);
      el.link.toggleAttribute('aria-current', here);
      if (here) el.link.setAttribute('aria-current', 'true');
      el.stopsList.hidden = !here || loc.stops.length < 2;
      el.stopLinks.forEach((a, j) => {
        if (here && j === this.stop) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    });

    this.crumb.replaceChildren(h('strong', {}, loc.title), count > 1 ? ` · ${stop.title}` : '');

    this.infoEyebrow.textContent = [position, count > 1 ? stop.title : ''].filter(Boolean).join(' · ');
    this.infoEyebrow.hidden = count < 2;
    this.infoTitle.textContent = loc.title;
    this.infoBody.replaceChildren(...loc.description.map((p) => h('p', {}, p)));
    this.videoBtn.hidden = !loc.video;

    const next = this.neighbor(1);
    const prev = this.neighbor(-1);
    this.nextBtn.hidden = !next;
    if (next) {
      const sameLoc = next.loc === this.loc;
      const target = sameLoc ? this.route[next.loc].stops[next.stop].title : this.route[next.loc].title;
      this.nextBtn.replaceChildren(h('span', {}, `${sameLoc ? 'Next stop' : 'Next location'}: ${target}`), icon('next'));
    }
    this.prevCtl.disabled = !prev;
    this.nextCtl.disabled = !next;

    this.viewerEl.setAttribute('aria-label', `${loc.title}, ${stop.title}. ${stop.alt}`);
    this.panorama.show(stop.panorama, { yaw: stop.yaw, pitch: stop.pitch });

    this.live.textContent = `${loc.title}, ${stop.title}.${position ? ` ${position}.` : ''}`;
    this.root.dispatchEvent(new CustomEvent('ucf-vt:navigate', { bubbles: true, detail: { location: loc.id, stop: stop.id } }));
  }

  // -------------------------------------------------------------------------------------------
  // Drawer, info card, full screen

  /**
   * Opens or closes the drawer. On larger screens it sits beside the panorama and closing it
   * gives the panorama the full width; on phones it covers the panorama like a dialog.
   */
  setDrawer(open, { moveFocus = true } = {}) {
    const overlay = this.mobile.matches;
    this.drawerOpen = open;
    this.root.classList.toggle('is-drawer-open', open);
    this.menuBtn.setAttribute('aria-expanded', String(open));
    this.scrim.hidden = !(open && overlay);
    this.stage.inert = open && overlay;

    document.removeEventListener('keydown', this.escHandler);
    if (open && overlay) {
      this.escHandler = (e) => { if (e.key === 'Escape') this.setDrawer(false); };
      document.addEventListener('keydown', this.escHandler);
    }

    if (!moveFocus) return;
    // Opening moves focus into the drawer. Closing returns it to the Locations button, since
    // whatever had focus inside the drawer is about to be hidden.
    if (open) this.drawerClose.focus();
    else this.menuBtn.focus();
  }

  toggleInfo() {
    const show = this.info.hidden;
    this.info.hidden = !show;
    this.infoCtl.setAttribute('aria-pressed', String(show));
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else this.root.requestFullscreen?.().catch(() => {});
  }

  onFullscreen() {
    if (!this.fullCtl) return;
    const on = document.fullscreenElement === this.root;
    this.fullCtl.setAttribute('aria-pressed', String(on));
    this.fullCtl.replaceChildren(icon(on ? 'collapse' : 'expand'), h('span', {}, on ? 'Exit full screen' : 'Full screen'));
    requestAnimationFrame(() => this.panorama.resize());
  }

  /** Fills the window below whatever the site puts above the tour (header, admin bar). */
  fitHeight() {
    const top = this.root.getBoundingClientRect().top + window.scrollY;
    this.root.style.setProperty('--ucf-vt-top', `${Math.max(0, Math.round(top))}px`);
  }

  // -------------------------------------------------------------------------------------------
  // Dialogs

  openDialog(dialog) {
    this.returnFocus = document.activeElement;
    dialog.el.showModal();
  }

  openVideo() {
    const { video, title } = this.location;
    if (!video) return;
    const d = this.videoDialog;
    d.title.textContent = video.title;
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.youtubeId)}?autoplay=1&rel=0`;
    d.body.replaceChildren(
      h('div', { class: 'embed-responsive embed-responsive-16by9' },
        h('iframe', { class: 'embed-responsive-item', src, title: `Video: ${video.title}`, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' })),
      h('p', { class: 'ucf-vt__video-link small mt-3 mb-0' },
        h('a', { href: `https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeId)}`, target: '_blank', rel: 'noopener' },
          `Watch "${video.title}" on YouTube`, icon('external'), h('span', { class: 'sr-only' }, ' (opens in a new tab)'))));
    this.openDialog(d);
    this.root.dispatchEvent(new CustomEvent('ucf-vt:video', { bubbles: true, detail: { location: this.location.id, youtubeId: video.youtubeId, title } }));
  }

  openText() {
    const d = this.textDialog;
    d.title.textContent = `${this.data.title}: text version`;
    d.body.replaceChildren(
      h('p', { class: 'ucf-vt__text-intro lead' }, 'Every location and view in the tour, described in text.'),
      ...this.route.map((loc) => h('section', { class: 'ucf-vt__text-loc' },
        h('h3', { class: 'h5 heading-underline' }, loc.title),
        ...loc.description.map((p) => h('p', {}, p)),
        loc.video && h('p', {}, h('a', { href: `https://www.youtube.com/watch?v=${encodeURIComponent(loc.video.youtubeId)}`, target: '_blank', rel: 'noopener' },
          `Video: ${loc.video.title}`, h('span', { class: 'sr-only' }, ' (opens YouTube in a new tab)'))),
        h('ul', { class: 'ucf-vt__text-stops list-unstyled' }, loc.stops.map((stop) => h('li', {},
          h('h4', { class: 'h6 text-uppercase letter-spacing-2 mb-1' }, stop.title),
          h('p', {}, stop.alt),
          h('a', { href: hashFor(loc, stop), onclick: () => d.el.close() }, `Go to ${stop.title}`)))))));
    this.openDialog(d);
  }
}

function hashFor(loc, stop) {
  return `#/${loc.id}/${stop.id}`;
}
