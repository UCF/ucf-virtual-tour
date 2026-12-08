import { normalizeTour, TourDataError } from './data.js';
import { Tour } from './tour.js';
import { h } from './dom.js';

/**
 * Entry point. Finds every element like
 *   <div class="ucf-virtual-tour" data-tour="https://…/tour.json"></div>
 * and turns it into a tour.
 */
async function mount(root) {
  const source = root.dataset.tour;
  root.setAttribute('aria-busy', 'true');
  try {
    if (!source) throw new Error('The tour element is missing its data-tour attribute.');
    const url = new URL(source, document.baseURI).href;
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Couldn't load ${url} (HTTP ${response.status}).`);
    const data = normalizeTour(await response.json(), url);
    root.removeAttribute('aria-busy');
    new Tour(root, data);
  } catch (error) {
    console.error('[virtual tour]', error);
    root.removeAttribute('aria-busy');
    root.classList.add('ucf-vt-error');
    root.replaceChildren(
      h('p', {}, 'Sorry, the virtual tour couldn’t be loaded. Please try again later.'),
      // Details are for developers checking their tour.json; they never contain visitor data.
      error instanceof TourDataError && h('pre', {}, error.message));
  }
}

function start() {
  document.querySelectorAll('.ucf-virtual-tour[data-tour]').forEach(mount);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
