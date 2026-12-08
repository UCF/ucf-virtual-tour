import { Viewer } from '@photo-sphere-viewer/core';
import { prefersReducedMotion } from './dom.js';

const KEY_STEP = 10;       // degrees per arrow-key press; holding the key repeats it
const BUTTON_STEP = 30;    // degrees per click of an on-screen look button
const ZOOM_STEP = 15;      // zoom levels (0–100) per click of an on-screen zoom button
const DEG = Math.PI / 180;

/**
 * Wraps Photo Sphere Viewer. The library's own keyboard support listens on the whole window,
 * which would steal arrow keys from the rest of the page, so it's off and keys are handled
 * here only while the panorama itself has focus. look() and zoom() back the on-screen
 * buttons, which give a one-pointer alternative to dragging and pinching.
 *
 * Hotspots are elements the caller builds (links to other stops). They live in `layer`, a
 * sibling of the viewer, and are moved to follow their spot in the panorama on every frame.
 * One that's out of view is hidden, which also takes it out of the tab order.
 */
export class Panorama {
  constructor(element, layer) {
    this.element = element;
    this.layer = layer;
    this.viewer = null;
    this.spots = [];
    this.token = 0;
    element.addEventListener('keydown', (e) => this.onKey(e));
  }

  /** @param spots [{ yaw, pitch, el }], positions in degrees */
  show(url, { yaw = 0, pitch = 0 } = {}, spots = []) {
    const position = { yaw: yaw * DEG, pitch: pitch * DEG };
    // The old stop's hotspots go now; the new ones appear once the new panorama is in.
    this.setSpots([]);
    const token = ++this.token;
    const ready = () => { if (token === this.token) this.setSpots(spots); };
    if (!this.viewer) {
      this.viewer = new Viewer({
        container: this.element,
        panorama: url,
        navbar: false,
        keyboard: false,
        mousewheelCtrlKey: true,      // a plain scroll wheel keeps scrolling the page
        touchmoveTwoFingers: false,   // one finger looks around on phones
        defaultYaw: position.yaw,
        defaultPitch: position.pitch,
        defaultZoomLvl: 10,
        canvasBackground: '#000',
        loadingTxt: 'Loading…',
        lang: {
          loadError: 'This view could not be loaded.',
          webglError: 'This device can’t show the 360° view. The description and the text version cover everything in the tour.',
        },
      });
      this.viewer.addEventListener('ready', ready, { once: true });
      this.viewer.addEventListener('render', () => this.placeSpots());
      return;
    }
    this.viewer
      .setPanorama(url, {
        position,
        zoom: 10,
        transition: prefersReducedMotion() ? false : { speed: 700, rotation: false, effect: 'fade' },
      })
      .then(ready)
      .catch(() => {}); // a newer setPanorama call interrupting this one rejects; that's expected
  }

  setSpots(spots) {
    this.spots = spots.map((s) => ({ ...s, position: { yaw: s.yaw * DEG, pitch: s.pitch * DEG } }));
    this.layer.replaceChildren(...this.spots.map((s) => s.el));
    this.placeSpots();
  }

  placeSpots() {
    const v = this.viewer;
    if (!v) return;
    for (const s of this.spots) {
      // isPointVisible is marked internal in Photo Sphere Viewer 5; recheck it on upgrades.
      const visible = v.dataHelper.isPointVisible(s.position);
      if (!visible && s.el.contains(document.activeElement)) this.element.focus();
      s.el.hidden = !visible;
      if (!visible) continue;
      const { x, y } = v.dataHelper.sphericalCoordsToViewerCoords(s.position);
      // On the right half the label goes left of the dot, away from the info card.
      const flip = x > this.layer.clientWidth / 2;
      s.el.classList.toggle('is-flipped', flip);
      s.el.style.transform = `translate(${x}px, ${y}px)${flip ? ' translateX(-100%)' : ''}`;
    }
  }

  /** Turns the view by the given degrees: positive yaw is right, positive pitch is up. */
  look(yaw, pitch, { animate = false } = {}) {
    const v = this.viewer;
    if (!v) return;
    const p = v.getPosition();
    const target = {
      yaw: p.yaw + yaw * DEG,
      pitch: Math.max(-Math.PI / 2, Math.min(Math.PI / 2, p.pitch + pitch * DEG)),
    };
    if (animate && !prefersReducedMotion()) v.animate({ ...target, speed: 300 });
    else v.rotate(target);
  }

  /** Zooms in (dir 1) or out (dir -1) by one on-screen button step. */
  zoom(dir) {
    const v = this.viewer;
    if (!v) return;
    const level = Math.max(0, Math.min(100, v.getZoomLevel() + dir * ZOOM_STEP));
    if (prefersReducedMotion()) v.zoom(level);
    else v.animate({ zoom: level, speed: 300 });
  }

  lookStep(dirYaw, dirPitch) {
    this.look(dirYaw * BUTTON_STEP, dirPitch * BUTTON_STEP, { animate: true });
  }

  onKey(e) {
    const v = this.viewer;
    if (!v || e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowLeft': this.look(-KEY_STEP, 0); break;
      case 'ArrowRight': this.look(KEY_STEP, 0); break;
      case 'ArrowUp': this.look(0, KEY_STEP); break;
      case 'ArrowDown': this.look(0, -KEY_STEP); break;
      case '+': case '=': v.zoomIn(); break;
      case '-': case '_': v.zoomOut(); break;
      default: return;
    }
    e.preventDefault();
  }

  resize() {
    this.viewer?.autoSize();
  }
}
