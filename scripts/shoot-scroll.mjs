// Screenshot the scroll page at each section's rest position.
// Usage: node scripts/shoot-scroll.mjs <width> <height> <outdir> [page] [query] [only ids, comma separated]
//   page defaults to src/index.html. query: extra URL query, e.g. "capture=1" or "fallback=nogl".
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [W, H] = [Number(process.argv[2] ?? 390), Number(process.argv[3] ?? 844)];
const OUT = path.resolve(process.argv[4] ?? 'renders/scroll');
const PAGE = process.argv[5] ?? 'src/index.html';
const QUERY = process.argv[6] ?? '';
const ONLY = process.argv[7] ? process.argv[7].split(',') : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(ROOT, url);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(`[page ${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => console.log(`[page error] ${e.message}`));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/${PAGE}?${QUERY}`);
  await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 600000 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  fs.mkdirSync(OUT, { recursive: true });
  const fb = await page.evaluate(() => document.body.classList.contains('fallback'));
  if (fb) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, 'fallback-full.png'), fullPage: true });
    console.log('fallback page captured');
  } else {
    const secs = await page.evaluate(() => window.__stf.sections());
    // BETWEEN="s11>s12@0.4,0.6;s12>close@0.5" also shoots scroll positions part way between two sections
    for (const spec of (process.env.BETWEEN ?? '').split(';').filter(Boolean)) {
      const [pair, fr] = spec.split('@'), [a, b] = pair.split('>').map((id) => secs.find((x) => x.id === id));
      for (const f of fr.split(',').map(Number)) {
        const before = await page.evaluate(() => window.__stf.frames);
        await page.evaluate((y) => { window.scrollTo(0, Math.max(0, y)); window.__stf.render(); }, a.rest + f * (b.rest - a.rest));
        await page.waitForFunction((bf) => window.__stf.frames > bf, before, { timeout: 120000 });
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(OUT, `${a.id}-${b.id}-${f}.png`) });
      }
    }
    for (const s of secs) {
      if (ONLY && !ONLY.includes(s.id)) continue;
      const before = await page.evaluate(() => window.__stf.frames);
      await page.evaluate((y) => { window.scrollTo(0, Math.max(0, y)); window.__stf.render(); }, s.rest);
      await page.waitForFunction((b) => window.__stf.frames > b, before, { timeout: 120000 });
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, `${s.id}.${QUERY.includes('capture') ? 'jpg' : 'png'}`), ...(QUERY.includes('capture') ? { type: 'jpeg', quality: 72 } : {}) });
      if (process.env.DEBUG_LABELS) console.log(await page.evaluate(() => [...document.querySelectorAll('#labels .place, #labels .tick')].filter((e) => getComputedStyle(e).opacity > 0.01).map((e) => { const r = e.getBoundingClientRect(); return `${e.style.visibility[0]} ${e.textContent.slice(0, 22)} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; }).join('\n')));
      const st = await page.evaluate(() => window.__stf.stats());
      console.log(s.id, 'rest', s.rest, 'tris', st.triangles, 'calls', st.calls);
    }
  }
} finally {
  await browser.close();
  server.close();
}
