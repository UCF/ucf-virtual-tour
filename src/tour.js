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
    this.pageTitle = document.title;
    // On phones the info card starts collapsed to its title, so the panorama stays in view.
    this.infoCollapsed = true;

    root.classList.add('ucf-vt');
    root.replaceChildren(this.build());
    this.panorama = new Panorama(this.viewerEl, this.hotspotLayer);

    window.addEventListener('hashchange', () => this.fromHash());
    window.addEventListener('resize', () => this.fitHeight());
    document.addEventListener('fullscreenchange', () => this.onFullscreen());
    // The drawer starts open beside the panorama on larger screens, and closed on phones,
    // where it slides in over the panorama. Crossing the breakpoint resets it.
    this.mobile.addEventListener('change', () => {
      this.setDrawer(!this.mobile.matches, { moveFocus: false });
      this.applyInfoCollapse();
    });
    this.setDrawer(!this.mobile.matches, { moveFocus: false });
    this.applyInfoCollapse();
    // A description longer than the card scrolls, and the card then takes focus so keyboard
    // users can scroll it too.
    new ResizeObserver(() => this.syncInfoScroll()).observe(this.info);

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
  //
  // Source order is tab order: the top bar (Locations button, calls to action), then the
  // drawer, the info card, the controls, and the panorama last. CSS places them visually.

  build() {
    const { title, subtitle, ctas } = this.data;
    this.drawerId = nextId('drawer');
    const infoTitleId = nextId('info-title');

    // Top bar
    this.menuBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm ucf-vt__menu-btn', 'aria-controls': this.drawerId, 'aria-expanded': 'false', onclick: () => this.setDrawer(!this.drawerOpen) },
      icon('menu'), h('span', {}, 'Locations'));
    this.crumb = h('p', { class: 'ucf-vt__crumb' });
    this.topbar = h('div', { class: 'ucf-vt__topbar' },
      this.menuBtn,
      this.crumb,
      ctas.length > 0 && h('ul', { class: 'ucf-vt__ctas' }, ctas.map((c) =>
        h('li', {}, h('a', { class: `btn btn-sm ${c.primary ? 'btn-primary' : 'btn-outline-inverse'}`, href: c.url }, c.label)))));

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

    // Info card. The whole card scrolls when the description is long. On phones, everything
    // below the title collapses behind the Details button.
    const detailsId = nextId('info-details');
    this.infoEyebrow = h('p', { class: 'ucf-vt__info-eyebrow small text-uppercase font-weight-bold letter-spacing-2 text-muted mb-2' });
    this.infoTitle = h('h2', { class: 'ucf-vt__info-title h4 heading-underline', id: infoTitleId, tabindex: '-1' });
    this.infoBody = h('div', { class: 'ucf-vt__info-body' });
    this.aboutText = h('p', { class: 'ucf-vt__about-text' });
    this.about = h('details', { class: 'ucf-vt__about' }, h('summary', {}, 'Describe this view'), this.aboutText);
    this.videoBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => this.openVideo() }, icon('play'), h('span', {}, 'Watch the video'));
    this.nextBtn = h('button', { type: 'button', class: 'btn btn-outline-secondary btn-sm ucf-vt__next', onclick: () => this.step(1) });
    this.infoToggle = h('button', { type: 'button', class: 'ucf-vt__info-toggle', 'aria-controls': detailsId, onclick: () => this.setInfoCollapsed(!this.infoCollapsed) },
      h('span', {}, 'Details'), icon('down'));
    this.infoDetails = h('div', { class: 'ucf-vt__info-details', id: detailsId },
      this.infoBody, this.about,
      h('div', { class: 'ucf-vt__info-actions' }, this.videoBtn, this.nextBtn));
    this.info = h('section', { class: 'ucf-vt__info card', 'aria-labelledby': infoTitleId },
      h('div', { class: 'card-block' },
        h('div', { class: 'ucf-vt__info-head' }, h('div', {}, this.infoEyebrow, this.infoTitle), this.infoToggle),
        this.infoDetails));

    // Control bar. Unavailable buttons use aria-disabled, not disabled, so a button that
    // becomes unavailable while it has focus keeps it.
    const lookId = nextId('look');
    this.prevCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', onclick: () => this.step(-1) }, icon('prev'), h('span', {}, 'Previous'));
    this.infoCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', 'aria-pressed': 'true', onclick: () => this.toggleInfo() }, icon('info'), h('span', {}, 'Info'));
    const textCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', onclick: () => this.openText() }, icon('text'), h('span', {}, 'Text version'));
    this.lookCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', 'aria-expanded': 'false', 'aria-controls': lookId, onclick: () => this.setLook(!this.lookOpen) }, icon('move'), h('span', {}, 'Look around'));
    this.fullCtl = document.fullscreenEnabled
      ? h('button', { type: 'button', class: 'ucf-vt__ctl', 'aria-pressed': 'false', onclick: () => this.toggleFullscreen() }, icon('expand'), h('span', {}, 'Full screen'))
      : null;
    this.nextCtl = h('button', { type: 'button', class: 'ucf-vt__ctl', onclick: () => this.step(1) }, icon('next'), h('span', {}, 'Next'));
    const controls = h('div', { class: 'ucf-vt__controls bg-inverse', role: 'group', 'aria-label': 'Tour controls' },
      this.prevCtl, this.infoCtl, textCtl, this.lookCtl, this.fullCtl, this.nextCtl);

    // Look-around pad: one-click alternatives to dragging and pinching.
    const lookBtn = (name, label, cls, action) =>
      h('button', { type: 'button', class: `ucf-vt__look-btn ucf-vt__look-btn--${cls}`, 'aria-label': label, title: label, onclick: action }, icon(name));
    this.lookPanel = h('div', { class: 'ucf-vt__look bg-inverse', id: lookId, role: 'group', 'aria-label': 'Look around', hidden: true,
      onkeydown: (e) => { if (e.key === 'Escape') { this.setLook(false); this.lookCtl.focus(); } } },
      lookBtn('up', 'Look up', 'up', () => this.panorama.lookStep(0, 1)),
      lookBtn('prev', 'Look left', 'left', () => this.panorama.lookStep(-1, 0)),
      lookBtn('down', 'Look down', 'down', () => this.panorama.lookStep(0, -1)),
      lookBtn('next', 'Look right', 'right', () => this.panorama.lookStep(1, 0)),
      lookBtn('plus', 'Zoom in', 'zoom-in', () => this.panorama.zoom(1)),
      lookBtn('minus', 'Zoom out', 'zoom-out', () => this.panorama.zoom(-1)));

    // Panorama. Its name is short; what the photo shows is its description.
    const helpId = nextId('viewer-help');
    const altId = nextId('viewer-alt');
    this.viewerAlt = h('p', { class: 'sr-only', id: altId });
    this.viewerEl = h('div', { class: 'ucf-vt__viewer', tabindex: '0', role: 'region', 'aria-roledescription': '360° panorama', 'aria-describedby': `${altId} ${helpId}` });
    // Visible while the panorama has keyboard focus, so sighted keyboard users learn the keys.
    const help = h('p', { class: 'ucf-vt__viewer-help', id: helpId }, 'Drag, or use the arrow keys, to look around. Plus and minus zoom.');

    // Hotspots: links placed over the panorama that go to other stops (see Panorama).
    this.hotspotLayer = h('div', { class: 'ucf-vt__hotspots' });

    this.live = h('p', { class: 'sr-only', 'aria-live': 'polite' });

    this.videoDialog = this.buildDialog('video', 'Close the video');
    this.textDialog = this.buildDialog('text', 'Close the text version');

    this.stage = h('div', { class: 'ucf-vt__stage' },
      this.info, controls, this.lookPanel, this.viewerEl, this.hotspotLayer, help, this.viewerAlt, this.live);

    return h('div', { class: 'ucf-vt__shell' }, this.topbar, this.drawer, this.scrim, this.stage, this.videoDialog.el, this.textDialog.el);
  }

  buildDialog(kind, closeLabel) {
    const titleId = nextId(`${kind}-title`);
    const title = h('h2', { class: 'ucf-vt__dialog-title h4 heading-underline', id: titleId });
    const body = h('div', { class: 'ucf-vt__dialog-body' });
    const el = h('dialog', { class: `ucf-vt__dialog ucf-vt__dialog--${kind}`, 'aria-labelledby': titleId },
      h('div', { class: 'ucf-vt__dialog-head' }, title,
        h('button', { type: 'button', class: 'close', 'aria-label': closeLabel, onclick: () => el.close() }, h('span', { 'aria-hidden': 'true' }, '×'))),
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

  /** Following a hotspot is like walking into the next stop, so focus lands on its panorama. */
  hotspotLink(spot) {
    return h('a', { class: 'ucf-vt__hotspot', href: `#/${spot.location}/${spot.stop}`, hidden: true,
      onclick: () => { this.focusAfterRender = 'viewer'; } },
      h('span', { class: 'ucf-vt__hotspot-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'ucf-vt__hotspot-label' }, h('span', { class: 'sr-only' }, 'Go to '), spot.label));
  }

  /** Moves focus to the current stop's heading, or to the panorama if the info card is hidden. */
  focusCurrent() {
    if (this.info.hidden) this.viewerEl.focus();
    else this.infoTitle.focus();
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
      if (here) el.link.setAttribute('aria-current', 'location');
      else el.link.removeAttribute('aria-current');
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
    this.aboutText.textContent = stop.alt;
    this.videoBtn.hidden = !loc.video;

    const next = this.neighbor(1);
    const prev = this.neighbor(-1);
    // The card's Next button disappears on the last stop. If it had focus, keep focus in the
    // card instead of letting it fall back to the top of the page.
    const nextHadFocus = this.nextBtn.contains(document.activeElement);
    this.nextBtn.hidden = !next;
    if (next) {
      const sameLoc = next.loc === this.loc;
      const target = sameLoc ? this.route[next.loc].stops[next.stop].title : this.route[next.loc].title;
      this.nextBtn.replaceChildren(h('span', {}, `${sameLoc ? 'Next stop' : 'Next location'}: ${target}`), icon('next'));
    } else if (nextHadFocus) {
      this.focusCurrent();
    }
    setUnavailable(this.prevCtl, !prev);
    setUnavailable(this.nextCtl, !next);

    this.viewerEl.setAttribute('aria-label', count > 1 ? `${loc.title}, ${stop.title}` : loc.title);
    this.viewerAlt.textContent = stop.alt;
    this.panorama.show(stop.panorama, { yaw: stop.yaw, pitch: stop.pitch },
      stop.hotspots.map((spot) => ({ yaw: spot.yaw, pitch: spot.pitch, el: this.hotspotLink(spot) })));

    document.title = `${count > 1 ? `${loc.title}: ${stop.title}` : loc.title} | ${this.pageTitle}`;
    this.live.textContent = `${loc.title}, ${stop.title}.${position ? ` ${position}.` : ''}`;
    this.syncInfoScroll();
    if (this.focusAfterRender) {
      if (this.focusAfterRender === 'viewer') this.viewerEl.focus();
      else this.focusCurrent();
      this.focusAfterRender = null;
    }
    this.root.dispatchEvent(new CustomEvent('ucf-vt:navigate', { bubbles: true, detail: { location: loc.id, stop: stop.id } }));
  }

  /** Makes the info card focusable only while it has something to scroll. */
  syncInfoScroll() {
    const scrolls = !this.info.hidden && this.info.scrollHeight > this.info.clientHeight + 1;
    if (scrolls) this.info.setAttribute('tabindex', '0');
    else this.info.removeAttribute('tabindex');
  }

  // -------------------------------------------------------------------------------------------
  // Drawer, info card, look-around pad, full screen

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
    this.topbar.inert = open && overlay;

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

  setInfoCollapsed(collapsed) {
    this.infoCollapsed = collapsed;
    this.applyInfoCollapse();
  }

  /** The collapsed state only applies on phones; larger screens always show the details. */
  applyInfoCollapse() {
    const phone = this.mobile.matches;
    const collapsed = phone && this.infoCollapsed;
    this.infoToggle.hidden = !phone;
    this.infoToggle.setAttribute('aria-expanded', String(!collapsed));
    this.infoDetails.hidden = collapsed;
    this.info.classList.toggle('is-collapsed', collapsed);
    this.syncInfoScroll();
  }

  toggleInfo() {
    const show = this.info.hidden;
    this.info.hidden = !show;
    this.infoCtl.setAttribute('aria-pressed', String(show));
    this.syncInfoScroll();
  }

  setLook(open) {
    this.lookOpen = open;
    this.lookPanel.hidden = !open;
    this.lookCtl.setAttribute('aria-expanded', String(open));
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else this.root.requestFullscreen?.().catch(() => {});
  }

  onFullscreen() {
    if (!this.fullCtl) return;
    // The label stays "Full screen"; aria-pressed carries the state, and the icon follows it.
    const on = document.fullscreenElement === this.root;
    this.fullCtl.setAttribute('aria-pressed', String(on));
    this.fullCtl.firstChild.replaceWith(icon(on ? 'collapse' : 'expand'));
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
      transcript(video),
      h('p', { class: 'ucf-vt__video-link small mt-3 mb-0' },
        h('a', { href: youtubeUrl(video), target: '_blank', rel: 'noopener' },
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
        loc.video && h('p', {}, h('a', { href: youtubeUrl(loc.video), target: '_blank', rel: 'noopener' },
          `Video: ${loc.video.title}`, h('span', { class: 'sr-only' }, ' (opens YouTube in a new tab)'))),
        loc.video && transcript(loc.video),
        h('ul', { class: 'ucf-vt__text-stops list-unstyled' }, loc.stops.map((stop) => h('li', {},
          h('h4', { class: 'h6 text-uppercase letter-spacing-2 mb-1' }, stop.title),
          h('p', {}, stop.alt),
          h('a', { href: hashFor(loc, stop), onclick: (e) => this.goFromText(e.currentTarget) }, `Go to ${stop.title}`)))))));
    this.openDialog(d);
  }

  /** A "Go to" link in the text version: close the dialog and land on the stop's heading. */
  goFromText(link) {
    this.returnFocus = null;
    this.textDialog.el.close();
    // Focus moves once the new stop has rendered. If it's the stop already showing, the
    // hash won't change, so move it now.
    if (link.getAttribute('href') === window.location.hash) this.focusCurrent();
    else this.focusAfterRender = 'heading';
  }
}

function hashFor(loc, stop) {
  return `#/${loc.id}/${stop.id}`;
}

function youtubeUrl(video) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeId)}`;
}

function transcript(video) {
  if (!video.transcript.length) return null;
  return h('details', { class: 'ucf-vt__transcript' },
    h('summary', {}, `Transcript: ${video.title}`),
    ...video.transcript.map((p) => h('p', {}, p)));
}

/** Marks a button unavailable without taking it out of the focus order. */
function setUnavailable(button, unavailable) {
  if (unavailable) button.setAttribute('aria-disabled', 'true');
  else button.removeAttribute('aria-disabled');
}
