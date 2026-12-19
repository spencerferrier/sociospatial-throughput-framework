// Still images for social media: export/facebook/ holds the seven Van Wert still frames at
// 1080 x 1350 (4:5 portrait), numbered in reading order. Run `npm run render -- N` for each frame first.
// The web pages are built by scripts/build-site.mjs, straight into site/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { versions, sub } from './versions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const p = (...a) => path.join(ROOT, ...a);

// The default version goes in export/facebook/. Any other version goes in export/facebook-<version>/.
const names = ['node', 'locale', 'mcmr-edge', 'commons', 'national', 'planetary', 'closing-diagram'];
const done = [];
for (const v of versions(ROOT)) {
  const to = sub(v) ? `facebook-${v}` : 'facebook';
  fs.mkdirSync(p('export', to), { recursive: true });
  names.forEach((n, i) => {
    const src = p('renders', sub(v), `frame-${i}.png`);
    if (!fs.existsSync(src)) throw new Error(`${path.relative(ROOT, src)} is missing. Run node scripts/render-frame.mjs ${i}${sub(v) ? ' ' + v : ''}.`);
    fs.copyFileSync(src, p('export', to, `${String(i + 1).padStart(2, '0')}-${i < 6 ? `plate-${i}-` : ''}${n}.png`));
  });
  done.push(`export/${to}/`);
}
console.log('wrote ' + done.join(', '));
