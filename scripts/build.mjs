// Builds the two files that get uploaded to WordPress:
//   dist/virtual-tour.js   the app, with Photo Sphere Viewer and three.js bundled in
//   dist/virtual-tour.css  its styles
// and dist/page-content.html, the markup to paste into the page (Text tab).
//
//   node scripts/build.mjs            production build (minified)
//   node scripts/build.mjs --serve    dev server at http://localhost:8000/dev/ that rebuilds on change

import * as esbuild from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';

const serve = process.argv.includes('--serve');

const options = {
  entryPoints: { 'virtual-tour': 'src/main.js', 'virtual-tour-styles': 'src/styles.css' },
  outdir: 'dist',
  entryNames: '[name]',
  bundle: true,
  minify: !serve,
  sourcemap: serve ? 'inline' : false,
  target: ['es2020', 'safari15'],
  format: 'iife',
  legalComments: 'eof',   // keeps the MIT notices of the bundled libraries
  logLevel: 'info',
};

// esbuild names the CSS output after its entry; rename it to match the JS file.
const renameCss = {
  name: 'rename-css',
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length || serve) return;
      const { rename } = await import('node:fs/promises');
      await rename('dist/virtual-tour-styles.css', 'dist/virtual-tour.css');
    });
  },
};

await mkdir('dist', { recursive: true });
await writeFile('dist/page-content.html',
  '<div class="ucf-virtual-tour" data-tour="REPLACE-WITH-THE-URL-OF-tour.json"></div>\n');

if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: '.', port: 8000 });
  console.log(`\nDev page: http://localhost:${port}/dev/\n`);
} else {
  await esbuild.build({ ...options, plugins: [renameCss] });
}
