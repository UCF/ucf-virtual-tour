# UCF Virtual Tour

A standalone 360° tour that runs on a single page of the undergraduate admissions site. It's not a theme or a plugin. It's one JavaScript file, one stylesheet and a `tour.json` content file, all uploaded to the media library. A page holds a single `<div>`, and the page gets the CSS and JS through the UCF Page Assets plugin. Developers edit the content in this repo; nobody edits it in wp-admin.

The current content is a stand-in: a tour of the Enterprise-D from *Star Trek: The Next Generation*. It exercises everything the real tour needs. The descriptions were written from memory and the panoramas are generated placeholders, so **don't publish the example content to the real site**. Paramount owns Star Trek, and the content hasn't been checked.

## How it works

A tour is a list of **locations**. Each location has a title, a description and an optional YouTube video, plus one or more **stops**. A stop is a single 360° panorama inside that location. Visitors move through locations and stops from the drawer on the left, which visitors can hide to give the panorama the full width (on phones it slides in over the panorama), or with the Next and Previous buttons. They look around by dragging, with the arrow keys once the panorama has focus, or with the Look around buttons.

A stop can also have **hotspots**: labeled markers pinned to spots in the panorama, such as a doorway, that go to another stop when clicked. They follow the view as visitors look around and appear only while their spot is on screen. The bridge's three stops in the example content show how they work.

Every stop has its own URL (`…/virtual-tour/#/main-bridge/ready-room`), so stops can be linked to directly and the back button works.

The look comes from the site itself. The markup uses Athena classes (`btn btn-primary`, `card`, `heading-underline`, `font-condensed`), so the tour changes along with the site's styles. `src/styles.css` covers only layout and the overlays on the panorama.

## Working on it

```sh
npm install
npm run dev            # http://localhost:8000/dev/, rebuilds on save; loads the site CSS from local WordPress
npm run build          # validates content/tour.json, then writes dist/
npm run deploy:local   # build + publish to http://localhost/wordpress/admissions/virtual-tour/
```

`deploy:local` expects the lamp-pod containers running and the admissions site pulled locally with `pull-subsite-to-local` from wp-management-scripts. Its first run uploads every file and creates the page. Later runs overwrite the same files in place.

## Editing the content

All content lives in `content/tour.json`. **[docs/content-guide.md](docs/content-guide.md) documents every field**, along with what writers and photographers need to gather for each location and stop. Hand that guide to anyone collecting content. `npm run build` checks the file and stops with a list of problems if anything's wrong: a missing `alt`, a duplicate `id`, or a panorama that isn't 2:1.

**Panoramas** are equirectangular JPEGs at a 2:1 ratio, the standard output of 360° cameras. Keep them **4096×2048 and under about 3 MB**. Many phones can't display anything wider in a 3D viewer, and every stop is a full download.

**Every stop needs `alt` text** describing what the panorama shows. It becomes the panorama's screen reader description, and it appears under "Describe this view" in the info card and in the tour's text version.

## Publishing to the admissions site

1. Run `npm run build`.
2. Upload the panoramas to the media library. Copy `content/tour.json`, change each `panorama` to the uploaded file's URL, and upload the copy. WordPress shrinks images wider than 2560 pixels and gives out a URL ending in `-scaled.jpg`. Drop `-scaled` from the URL so the tour gets the full-resolution original. Relative paths also work, if the panoramas end up in the same folder as `tour.json`.
3. Upload `dist/virtual-tour.css` and `dist/virtual-tour.js`.
4. Create a page with the **Full Screen (No Title)** template from the Admissions child theme. It keeps the site navigation and drops the page title, so the tour fills the screen. If the live theme doesn't have that template yet, use **Full Width**. In the **Text** tab, paste the markup from `dist/page-content.html` and set `data-tour` to the URL of `tour.json`.
5. In the page's **Page Assets** box, choose the CSS and JS files.

To publish a content change, upload the new `tour.json` and update the page's `data-tour` URL. You don't need a new build.

## Built in, for later

- **Audience personas:** `Tour#route` is the single place that decides location order. A persona feature can return a different route there. Per-audience notes would be an extra field on each location.
- **Analytics:** the tour fires `ucf-vt:navigate` and `ucf-vt:video` events on its root element. A GA4 listener can be added later without changing the tour.

## Size

`virtual-tour.js` is about 640 KB, roughly 160 KB compressed in transit. Nearly all of that is three.js and Photo Sphere Viewer. Both are MIT-licensed, and their license notices are kept in the build.
