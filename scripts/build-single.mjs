// Build the scroll page as one self-contained HTML file per version:
// dist/index.html (academic) and dist/public/index.html (public). Pass a version name to build one.
// Bundles the code with esbuild, inlines the CSS with its fonts, every data file the page loads,
// and the still images for the no-WebGL and reduced-motion fallback (renders/stills/*.jpg).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { versions, sub } from './versions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const rel = (p) => path.relative(ROOT, p);

// 1. code
const res = await build({
  entryPoints: [path.join(SRC, 'scroll/entry.js')], bundle: true, format: 'esm', minify: true, write: false,
  target: 'es2020', legalComments: 'none', logLevel: 'warning',
});
const js = res.outputFiles[0].text;

// 2. data files: every loadJSON('<url>') literal in the source, resolved from src/
const urls = new Set();
for (const dir of ['scenes', 'scroll', 'lib', 'story']) {
  for (const f of fs.readdirSync(path.join(SRC, dir))) {
    const t = fs.readFileSync(path.join(SRC, dir, f), 'utf8');
    for (const m of t.matchAll(/loadJSON\('([^']+)'\)/g)) urls.add(m[1]);
  }
}
const json = {};
for (const u of urls) {
  const file = path.resolve(SRC, u);
  if (!fs.existsSync(file)) { console.warn('skip (not used by the scroll page?)', u); continue; }
  // round coordinates in our own geo files: 5 decimals (about 1 m) is below a pixel at 1:2,000
  const digits = /plate3/.test(u) ? 3 : 5, k = 10 ** digits;
  json[u] = JSON.parse(fs.readFileSync(file, 'utf8'), u.startsWith('./data/geo/')
    ? (key, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * k) / k : v) : undefined);
}

// 3. still images, per version, because the labels in them carry each version's wording
function stills(version) {
  const img = {};
  const stillDir = path.join(ROOT, sub(version) ? `renders/stills-${version}` : 'renders/stills');
  if (!fs.existsSync(stillDir)) { console.warn('no stills for', version, 'in', rel(stillDir)); return img; }
  for (const f of fs.readdirSync(stillDir).filter((f) => f.endsWith('.jpg'))) {
    img[`./stills/${f}`] = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(stillDir, f)).toString('base64');
  }
  return img;
}

// 4. CSS with fonts inlined
let css = fs.readFileSync(path.join(SRC, 'scroll.css'), 'utf8');
css = css.replace(/url\('([^']+\.woff2)'\)/g, (m, u) => `url(data:font/woff2;base64,${fs.readFileSync(path.resolve(SRC, u)).toString('base64')})`);

// 5. one page per version. The text file is loaded through textURL(), so it is added here.
const esc = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const safe = (t) => t.replace(/<\/(script|style)/gi, '<\\/$1');
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
const want = process.argv[2] ? [process.argv[2]] : versions(ROOT);
for (const version of want) {
  const textFile = path.join(SRC, 'text', `${version}.json`);
  const text = JSON.parse(fs.readFileSync(textFile, 'utf8'));
  const vjson = { ...json, [`./text/${version}.json`]: text };
  const img = stills(version);
  let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  html = html.replace('<html lang="en">', () => `<html lang="en" data-version="${version}">`);
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(text.meta.title)}</title>`);
  html = html.replace(/<meta name="claude:search" content="[^"]*">/, () => `<meta name="claude:search" content="${esc(text.meta.search)}">`);
  // function replacements, so '$' in the code is never read as a replacement pattern
  html = html.replace(/<link rel="stylesheet" href="\.\/scroll\.css">/, () => `<style>${css}</style>`);
  html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, '');
  html = html.replace(/<script type="module">[\s\S]*?<\/script>/, () =>
    `<script>window.__STF_VERSION=${JSON.stringify(version)};window.__STF_INLINE=${safe(JSON.stringify({ json: vjson, img }))};</script>\n<script type="module">${safe(js)}</script>`);
  const out = path.join(ROOT, 'dist', sub(version), 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  const jsonSize = Object.values(vjson).reduce((a, o) => a + JSON.stringify(o).length, 0);
  const imgSize = Object.values(img).reduce((a, t) => a + t.length, 0);
  console.log(`wrote ${rel(out)}: ${kb(html.length)} (code ${kb(js.length)}, data ${kb(jsonSize)}, css+fonts ${kb(css.length)}, stills ${kb(imgSize)}, ${Object.keys(img).length} images)`);
}
