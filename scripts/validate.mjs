// Checks content/tour.json before it's uploaded: the schema, that every local panorama
// exists, and that each panorama is a 2:1 equirectangular image.
//
//   node scripts/validate.mjs [path/to/tour.json]

import { readFile, stat } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { normalizeTour, TourDataError } from '../src/data.js';

const file = process.argv[2] || 'content/tour.json';
const baseUrl = pathToFileURL(file).href;

// Reads width and height from a JPEG's SOF marker, or a PNG's IHDR chunk.
function imageSize(buf) {
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

let tour;
try {
  tour = normalizeTour(JSON.parse(await readFile(file, 'utf8')), baseUrl);
} catch (error) {
  console.error(error instanceof TourDataError ? error.message : `Couldn't read ${file}: ${error.message}`);
  process.exit(1);
}

const problems = [];
let stops = 0;
for (const loc of tour.locations) {
  for (const stop of loc.stops) {
    stops += 1;
    if (!stop.panorama.startsWith('file:')) continue;   // remote URLs are checked in the browser
    const path = fileURLToPath(stop.panorama);
    try {
      const { size } = await stat(path);
      const dims = imageSize(await readFile(path));
      if (!dims) problems.push(`${loc.id}/${stop.id}: couldn't read the size of ${stop.source}`);
      else if (dims.width !== dims.height * 2) problems.push(`${loc.id}/${stop.id}: ${stop.source} is ${dims.width}×${dims.height}; panoramas must be 2:1`);
      else if (dims.width > 8192) problems.push(`${loc.id}/${stop.id}: ${stop.source} is ${dims.width}px wide; many phones can't display more than 4096–8192px`);
      if (size > 8 * 1024 * 1024) problems.push(`${loc.id}/${stop.id}: ${stop.source} is ${(size / 1048576).toFixed(1)} MB; aim for under 3 MB`);
    } catch {
      problems.push(`${loc.id}/${stop.id}: ${stop.source} not found`);
    }
  }
}

// Not errors, but each one is an accessibility gap to close before launch (WCAG 1.2.5).
const warnings = tour.locations
  .filter((loc) => loc.video && !loc.video.transcript.length)
  .map((loc) => `${loc.id}: the video has no transcript. Add one unless the video has an audio-described version.`);

if (problems.length) {
  console.error(`${file}:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (warnings.length) console.warn(`Warnings:\n- ${warnings.join('\n- ')}`);
console.log(`${file} is valid: ${tour.locations.length} locations, ${stops} stops.`);
