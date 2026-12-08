/**
 * Validates tour.json and turns it into the shape the app renders from.
 * Runs in the browser and in Node (scripts/validate.mjs), so it has no DOM dependencies.
 *
 * Schema (version 1). The full reference, with limits and examples, is docs/content-guide.md;
 * keep the two in step.
 *   title, subtitle               strings shown at the top of the drawer
 *   ctas[]                        { label, url, primary? } links in the top bar
 *   locations[]                   ordered list; each one is a place on the tour
 *     id                          lowercase slug, used in the URL (#/<location>/<stop>)
 *     title                       location name
 *     description                 string or array of paragraphs (plain text, no HTML)
 *     video                       { youtubeId, title, transcript? } or null; transcript is a string
 *                                 or array of paragraphs (plain text)
 *     stops[]                     one or more 360° panoramas inside the location
 *       id, title                 slug and name of the stop
 *       panorama                  image URL; relative paths resolve against tour.json's URL
 *       alt                       what the panorama shows, for screen readers and the text version
 *       view                      optional { yaw, pitch } starting direction in degrees
 *       hotspots[]                optional markers on the panorama that link to other stops:
 *         target                  "stop-id" in the same location, or "location-id/stop-id"
 *         yaw, pitch              where the marker sits, in degrees (same scale as view)
 *         label                   optional; defaults to the target stop's name
 */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

export class TourDataError extends Error {
  constructor(problems) {
    super(`tour.json has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    this.problems = problems;
  }
}

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const paragraphs = (v) => (Array.isArray(v) ? v : [v]).map(text).filter(Boolean);

function isHttpUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * @param {object} raw     parsed tour.json
 * @param {string} baseUrl URL tour.json was loaded from; relative panorama paths resolve against it
 */
export function normalizeTour(raw, baseUrl) {
  const problems = [];
  const need = (ok, message) => ok || problems.push(message);

  if (!raw || typeof raw !== 'object') throw new TourDataError(['the file is not a JSON object']);
  need(raw.schemaVersion === 1, 'schemaVersion must be 1');
  need(Array.isArray(raw.locations) && raw.locations.length > 0, 'locations must be a non-empty array');

  const ctas = (Array.isArray(raw.ctas) ? raw.ctas : []).map((cta, i) => {
    need(text(cta?.label), `ctas[${i}].label is required`);
    need(isHttpUrl(cta?.url), `ctas[${i}].url must be an http(s) URL`);
    return { label: text(cta?.label), url: cta?.url, primary: cta?.primary === true };
  });

  const locationIds = new Set();
  const locations = (raw.locations || []).map((loc, i) => {
    const where = `locations[${i}]${loc?.id ? ` (${loc.id})` : ''}`;
    need(SLUG.test(loc?.id ?? ''), `${where}.id must be a lowercase slug like "main-bridge"`);
    need(!locationIds.has(loc?.id), `${where}.id is used twice`);
    locationIds.add(loc?.id);
    need(text(loc?.title), `${where}.title is required`);

    const description = paragraphs(loc?.description);

    let video = null;
    if (loc?.video) {
      need(YOUTUBE_ID.test(loc.video.youtubeId ?? ''), `${where}.video.youtubeId must be an 11-character YouTube ID`);
      video = {
        youtubeId: loc.video.youtubeId,
        title: text(loc.video.title) || text(loc?.title),
        transcript: paragraphs(loc.video.transcript),
      };
    }

    need(Array.isArray(loc?.stops) && loc.stops.length > 0, `${where}.stops must be a non-empty array`);
    const stopIds = new Set();
    const stops = (loc?.stops || []).map((stop, j) => {
      const at = `${where}.stops[${j}]`;
      need(SLUG.test(stop?.id ?? ''), `${at}.id must be a lowercase slug`);
      need(!stopIds.has(stop?.id), `${at}.id is used twice in this location`);
      stopIds.add(stop?.id);
      need(text(stop?.title), `${at}.title is required`);
      need(text(stop?.alt), `${at}.alt is required: describe what the panorama shows`);
      need(text(stop?.panorama), `${at}.panorama is required`);

      let panorama = '';
      try {
        panorama = new URL(text(stop?.panorama), baseUrl).href;
      } catch {
        problems.push(`${at}.panorama is not a valid URL or path`);
      }
      const view = stop?.view || {};
      return {
        id: stop?.id,
        title: text(stop?.title),
        alt: text(stop?.alt),
        panorama,
        source: text(stop?.panorama),
        yaw: Number.isFinite(view.yaw) ? view.yaw : 0,
        pitch: Number.isFinite(view.pitch) ? view.pitch : 0,
        hotspots: Array.isArray(stop?.hotspots) ? stop.hotspots : [],   // resolved below
      };
    });

    return { id: loc?.id, title: text(loc?.title), description, video, stops };
  });

  // Hotspot targets can point anywhere in the tour, so they're resolved once every stop exists.
  for (const loc of locations) {
    for (const stop of loc.stops) {
      stop.hotspots = stop.hotspots.map((spot, k) => {
        const at = `${loc.id}/${stop.id} hotspots[${k}]`;
        const target = text(spot?.target);
        const [locId, stopId] = target.includes('/') ? target.split('/') : [loc.id, target];
        const toLoc = locations.find((l) => l.id === locId);
        const toStop = toLoc?.stops.find((s) => s.id === stopId);
        need(toStop, `${at}.target "${target}" isn't a stop: use "stop-id" or "location-id/stop-id"`);
        need(Number.isFinite(spot?.yaw) && Number.isFinite(spot?.pitch) && Math.abs(spot.pitch) <= 90,
          `${at} needs a numeric yaw and a pitch between -90 and 90`);
        if (!toStop) return null;
        const label = text(spot.label)
          || (toLoc === loc ? toStop.title : toLoc.stops.length > 1 ? `${toLoc.title}: ${toStop.title}` : toLoc.title);
        return { location: toLoc.id, stop: toStop.id, yaw: spot.yaw, pitch: spot.pitch, label };
      }).filter(Boolean);
    }
  }

  if (problems.length) throw new TourDataError(problems);

  return {
    title: text(raw.title) || 'Virtual Tour',
    subtitle: text(raw.subtitle),
    ctas,
    locations,
  };
}
