import { Viewer } from '@photo-sphere-viewer/core';
import { prefersReducedMotion } from './dom.js';

const STEP = Math.PI / 18;   // 10° per arrow-key press
const DEG = Math.PI / 180;

/**
 * Wraps Photo Sphere Viewer. The library's own keyboard support listens on the whole window,
 * which would steal arrow keys from the rest of the page, so it's off and keys are handled
 * here only while the panorama itself has focus.
 */
export class Panorama {
  constructor(element) {
    this.element = element;
    this.viewer = null;
    element.addEventListener('keydown', (e) => this.onKey(e));
  }

  show(url, { yaw = 0, pitch = 0 } = {}) {
    const position = { yaw: yaw * DEG, pitch: pitch * DEG };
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
        lang: { loadError: 'This view could not be loaded.' },
      });
      return;
    }
    this.viewer
      .setPanorama(url, {
        position,
        zoom: 10,
        transition: prefersReducedMotion() ? false : { speed: 700, rotation: false, effect: 'fade' },
      })
      .catch(() => {}); // a newer setPanorama call interrupting this one rejects; that's expected
  }

  onKey(e) {
    const v = this.viewer;
    if (!v || e.altKey || e.ctrlKey || e.metaKey) return;
    const turn = (dy, dp) => {
      const p = v.getPosition();
      v.rotate({ yaw: p.yaw + dy, pitch: Math.max(-Math.PI / 2, Math.min(Math.PI / 2, p.pitch + dp)) });
    };
    switch (e.key) {
      case 'ArrowLeft': turn(-STEP, 0); break;
      case 'ArrowRight': turn(STEP, 0); break;
      case 'ArrowUp': turn(0, STEP); break;
      case 'ArrowDown': turn(0, -STEP); break;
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
