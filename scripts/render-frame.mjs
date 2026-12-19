// Render one frame to PNG with headless Chrome (software WebGL).
// Usage: node scripts/render-frame.mjs 0 [public]  ->  renders/frame-0.png (or renders/public/frame-0.png) at 1080 x 1350
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DEFAULT_VERSION, sub } from './versions.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const n = process.argv[2] ?? '0';
const version = process.argv[3] ?? DEFAULT_VERSION;
const W = 1080, H = 1350;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.css': 'text/css' };

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(ROOT, url);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end(); return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => console.log(`[page ${m.type()}] ${m.text()}`));
  page.on('crash', () => console.log('[page crash]'));
  page.on('pageerror', (e) => console.log(`[page error] ${e.message}`));
  await page.goto(`http://127.0.0.1:${port}/src/frame.html?f=${n}${sub(version) ? `&v=${version}` : ''}${process.env.Q || ""}`);
  await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 300000 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
  console.log('stats', JSON.stringify(await page.evaluate(() => window.__stats)));
  const dir = path.join(ROOT, 'renders', sub(version));
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `frame-${n}.png`);
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: W, height: H } });
  console.log('wrote', path.relative(ROOT, out));
} finally {
  await browser.close();
  server.close();
}
