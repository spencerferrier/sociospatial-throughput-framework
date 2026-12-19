// Session 4 exports.
// 1. site/: the single-file page for GitHub Pages (built by scripts/build-single.mjs into dist/).
// 2. export/facebook/: the seven still frames at 1080 x 1350 (4:5 portrait), numbered in reading order.
// Run `node scripts/build-single.mjs` and `npm run render -- N` for each frame first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { versions, sub } from './versions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const p = (...a) => path.join(ROOT, ...a);

// The default version is the site root. Any other version sits in a subfolder named after it.
const names = ['node', 'locale', 'mcmr-edge', 'commons', 'national', 'planetary', 'closing-diagram'];
const done = [];
for (const v of versions(ROOT)) {
  const page = p('dist', sub(v), 'index.html');
  if (!fs.existsSync(page)) throw new Error(`${path.relative(ROOT, page)} is missing. Run node scripts/build-single.mjs first.`);
  fs.mkdirSync(p('site', sub(v)), { recursive: true });
  fs.copyFileSync(page, p('site', sub(v), 'index.html'));
  const to = sub(v) ? `facebook-${v}` : 'facebook';
  fs.mkdirSync(p('export', to), { recursive: true });
  names.forEach((n, i) => {
    const src = p('renders', sub(v), `frame-${i}.png`);
    if (!fs.existsSync(src)) throw new Error(`${path.relative(ROOT, src)} is missing. Run node scripts/render-frame.mjs ${i}${sub(v) ? ' ' + v : ''}.`);
    fs.copyFileSync(src, p('export', to, `${String(i + 1).padStart(2, '0')}-${i < 6 ? `plate-${i}-` : ''}${n}.png`));
  });
  done.push(`${path.join('site', sub(v), 'index.html')} (${Math.round(fs.statSync(p('site', sub(v), 'index.html')).size / 1024)} KB) and export/${to}/`);
}
fs.writeFileSync(p('site', '.nojekyll'), '');
console.log('wrote ' + done.join(', '));
