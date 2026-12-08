// Publishes the tour to the local lamp-pod WordPress the same way it will be published on
// the real site: every file goes into the media library, and a Full Width page gets the
// markup plus the CSS and JS attached through the UCF Page Assets plugin.
//
//   node scripts/deploy-local.mjs      (run "npm run build" first; "npm run deploy:local" does both)
//
// Environment:
//   VT_SITE_URL  local subsite (default http://localhost/wordpress/admissions/)
//   LAMP_DIR     lamp-pod checkout (default ~/Projects/lamp-pod)
//
// The first run uploads each file and creates the page. Later runs overwrite the same
// attachments in place, so their URLs don't change. Attachment and page IDs are kept in
// .deploy-local.json (not committed).

import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const SITE = process.env.VT_SITE_URL || 'http://localhost/wordpress/admissions/';
const LAMP = process.env.LAMP_DIR || join(homedir(), 'Projects/lamp-pod');
const CONTAINER_WWW = '/var/www/html';
const STATE_FILE = '.deploy-local.json';
const SLUG = 'virtual-tour';

const state = existsSync(STATE_FILE) ? JSON.parse(await readFile(STATE_FILE, 'utf8')) : { files: {} };

function wp(...args) {
  return execFileSync('docker', ['exec', '-w', `${CONTAINER_WWW}/wordpress`, 'lamp-web', 'wp', ...args, `--url=${SITE}`],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}
const php = (code) => wp('eval', code);

async function upload(localPath, name = basename(localPath)) {
  const known = state.files[name];
  if (known && php(`echo get_post_type(${known.id});`) === 'attachment') {
    const containerPath = php(`echo get_attached_file(${known.id});`);
    await copyFile(localPath, containerPath.replace(CONTAINER_WWW, join(LAMP, 'www')));
    console.log(`  updated  ${name}`);
    return known;
  }
  const staging = join(LAMP, 'share', 'vt-deploy');
  await mkdir(staging, { recursive: true });
  await copyFile(localPath, join(staging, name));
  const id = Number(wp('media', 'import', `/home/docker/share/vt-deploy/${name}`, `--title=Virtual tour: ${name}`, '--porcelain'));
  if (!id) throw new Error(`WordPress refused ${name}`);
  const entry = { id, url: php(`echo wp_get_attachment_url(${id});`) };
  state.files[name] = entry;
  await writeFile(STATE_FILE, JSON.stringify(state, null, 2));   // saved now, so a later failure can't orphan it
  console.log(`  uploaded ${name} (attachment ${id})`);
  return entry;
}

console.log(`Deploying to ${SITE}`);

// 1. Panoramas, then a copy of tour.json that points at their media-library URLs.
const tour = JSON.parse(await readFile('content/tour.json', 'utf8'));
for (const loc of tour.locations) {
  for (const stop of loc.stops) {
    if (/^https?:/.test(stop.panorama)) continue;
    stop.panorama = (await upload(resolve('content', stop.panorama))).url;
  }
}
await writeFile('dist/tour.json', JSON.stringify(tour, null, 2));
const json = await upload('dist/tour.json');
const css = await upload('dist/virtual-tour.css');
const js = await upload('dist/virtual-tour.js');

// 2. The page.
let pageId = state.pageId;
if (!pageId || php(`echo get_post_type(${pageId});`) !== 'page') {
  pageId = Number(wp('post', 'create', '--post_type=page', '--post_status=publish', '--post_title=Virtual Tour', `--post_name=${SLUG}`, '--porcelain'));
  state.pageId = pageId;
  await writeFile(STATE_FILE, JSON.stringify(state, null, 2));
  console.log(`  created page ${pageId}`);
}
// The version query string makes browsers fetch the fresh tour.json after each deploy.
const markup = `<div class="ucf-virtual-tour" data-tour="${json.url}?v=${Date.now()}"></div>`;
wp('post', 'update', String(pageId), `--post_content=${markup}`);
// Prefer the Admissions child theme's Full Screen (No Title) template; fall back to the
// parent theme's Full Width template where the child theme doesn't have it yet.
const template = php("echo isset(wp_get_theme()->get_page_templates()['template-fullscreen-app.php']) ? 'template-fullscreen-app.php' : 'template-fullscreen.php';");
wp('post', 'meta', 'update', String(pageId), '_wp_page_template', template);
console.log(`  page template: ${template}`);
wp('post', 'meta', 'update', String(pageId), 'page_stylesheet', String(css.id));
wp('post', 'meta', 'update', String(pageId), 'page_javascript', String(js.id));

await writeFile(STATE_FILE, JSON.stringify(state, null, 2));
console.log(`\nDone: ${php(`echo get_permalink(${pageId});`)}`);
