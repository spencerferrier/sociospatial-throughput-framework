// Build the site for GitHub Pages into site/:
//   site/index.html            the index, cases grouped by design type
//   site/assets/               the shared engine (three.js, engine, shared scenes), CSS and fonts,
//                              loaded once and cached for every case page
//   site/<case>/index.html     one scroll page per open case, with its facts, wording and
//                              geography inlined, and its fallback stills in site/<case>/stills/
// The default version sits at the root of site/. Any other version present (src/text/<v>.json)
// is built into site/<v>/. Pass a version name to build one.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { versions, sub } from './versions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'site');
const rel = (p) => path.relative(ROOT, p);
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 8);
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const safe = (t) => t.replace(/<\/(script|style)/gi, '<\\/$1');

const registry = readJSON(path.join(SRC, 'cases', 'cases.json')).cases;
const open = registry.filter((c) => c.status === 'open');
for (const c of open) {
  for (const f of ['case.json', 'story.js', 'entry.js']) {
    if (!fs.existsSync(path.join(SRC, 'cases', c.id, f))) throw new Error(`src/cases/${c.id}/${f} is missing, but cases.json marks ${c.id} open`);
  }
}

// 1. code: one entry per open case, shared code split into chunks that every case page reuses
async function bundle(outdir) {
  const res = await build({
    entryPoints: Object.fromEntries(open.map((c) => [c.id, path.join(SRC, 'cases', c.id, 'entry.js')])),
    bundle: true, splitting: true, format: 'esm', minify: true, outdir,
    entryNames: 'case-[name]-[hash]', chunkNames: 'shared-[hash]',
    target: 'es2020', legalComments: 'none', logLevel: 'warning', metafile: true, absWorkingDir: ROOT,
  });
  const entries = {}, inputs = {};
  for (const [file, o] of Object.entries(res.metafile.outputs)) {
    if (!o.entryPoint) continue;
    const id = path.basename(path.dirname(o.entryPoint));
    entries[id] = path.basename(file);
    // every source file that ends up in this case's page, through its entry and shared chunks
    const seen = new Set(), stack = [file];
    while (stack.length) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      for (const imp of res.metafile.outputs[f].imports ?? []) if (imp.kind === 'import-statement') stack.push(imp.path);
    }
    inputs[id] = [...seen].flatMap((f) => Object.keys(res.metafile.outputs[f].inputs)).filter((f) => f.startsWith('src/'));
  }
  return { entries, inputs };
}

// 2. data: every './…json' or '../…json' literal in the case's source files, resolved from src/,
// plus the case file, the shared wording and the case wording, keyed by the URL the page asks for
function pageJSON(id, version, inputs) {
  const urls = new Set([`./cases/${id}/case.json`, `./text/${version}.json`, `./cases/${id}/text/${version}.json`]);
  for (const f of inputs) {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of t.matchAll(/'(\.\.?\/[^'\s]+\.json)'/g)) urls.add(m[1]);
  }
  const json = {};
  for (const u of urls) {
    const file = path.resolve(SRC, u);
    if (!fs.existsSync(file)) throw new Error(`${u}, named in the ${id} code, is missing`);
    // round coordinates in our own geo files: 5 decimals (about 1 m) is below a pixel at 1:2,000
    const digits = /plate3/.test(u) ? 3 : 5, k = 10 ** digits;
    const round = /\/geo\//.test(u) ? (key, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * k) / k : v) : undefined;
    json[u] = JSON.parse(fs.readFileSync(file, 'utf8'), round);
  }
  return json;
}

// 3. CSS and fonts: fonts become files in assets/fonts/, the CSS one hashed file
function styles(assets) {
  fs.mkdirSync(path.join(assets, 'fonts'), { recursive: true });
  let css = fs.readFileSync(path.join(SRC, 'scroll.css'), 'utf8');
  css = css.replace(/url\('([^']+\.woff2)'\)/g, (m, u) => {
    const name = path.basename(u);
    fs.copyFileSync(path.resolve(SRC, u), path.join(assets, 'fonts', name));
    return `url('fonts/${name}')`;
  });
  const name = `stf-${hash(css)}.css`;
  fs.writeFileSync(path.join(assets, name), css);
  return name;
}

// 4. one case page
function casePage(id, version, text, json, entry, cssName) {
  const caseText = json[`./cases/${id}/text/${version}.json`];
  let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  html = html.replace('<html lang="en">', () => `<html lang="en" data-version="${version}" data-case="${id}">`);
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(caseText.meta.title)}</title>`);
  html = html.replace(/<meta name="claude:search" content="[^"]*">/, () => `<meta name="claude:search" content="${esc(caseText.meta.search)}">`);
  html = html.replace(/<link rel="stylesheet" href="\.\/scroll\.css">/, () => `<link rel="stylesheet" href="../assets/${cssName}">`);
  html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, '');
  html = html.replace(/<script type="module">[\s\S]*?<\/script>/, () =>
    `<script>window.__STF_VERSION=${JSON.stringify(version)};window.__STF_CASE=${JSON.stringify(id)};window.__STF_INLINE=${safe(JSON.stringify({ json }))};</script>\n  <script type="module" src="../assets/${entry}"></script>`);
  return html;
}

// 5. fallback stills, per case and version: renders/stills/<case>/ (default version) or renders/stills-<v>/<case>/
function copyStills(id, version, dir) {
  const from = path.join(ROOT, 'renders', sub(version) ? `stills-${version}` : 'stills', id);
  if (!fs.existsSync(from)) { console.warn(`  no stills for ${id} (${version}) in ${rel(from)}`); return 0; }
  fs.mkdirSync(dir, { recursive: true });
  const files = fs.readdirSync(from).filter((f) => f.endsWith('.jpg'));
  for (const f of files) fs.copyFileSync(path.join(from, f), path.join(dir, f));
  return files.length;
}

// 6. the index: design types in order A to G, each with its cases
function indexPage(text, version, cssName) {
  const X = text.index;
  const byType = {};
  for (const c of registry) (byType[c.type] ??= []).push(c);
  const types = Object.keys(X.types).sort().map((L) => {
    const T = X.types[L];
    const cases = (byType[L] ?? []).map((c) => {
      const C = X.cases[c.id] ?? { name: c.id, place: '' };
      const inner = `<span class="cn">${C.name}</span><span class="cp">${C.place}</span><span class="cs">${X.status[c.status]}</span>`;
      return c.status === 'open' ? `<a class="case open" href="./${c.id}/">${inner}</a>` : `<div class="case ${c.status}">${inner}</div>`;
    }).join('');
    const row = (k) => `<div class="tr"><dt>${X.labels[k]}</dt><dd>${T[k]}</dd></div>`;
    return `<section class="type${(byType[L] ?? []).some((c) => c.status === 'open') ? ' has-open' : ''}" id="type-${L.toLowerCase()}">
      <div class="tl"><span class="letter">${L}</span><h2>${T.name}</h2></div>
      <dl>${row('form')}${row('cooling')}${row('power')}</dl>
      <div class="cases">${cases}</div>
    </section>`;
  }).join('\n');
  return `<!DOCTYPE html>
<html lang="en" data-version="${version}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(X.title)}</title>
<meta name="claude:search" content="${esc(X.search)}">
<meta name="color-scheme" content="light">
<link rel="stylesheet" href="./assets/${cssName}">
<style>
  body.index{max-width:1120px;margin:0 auto;padding:48px 16px 64px}
  .index header{max-width:720px}
  .index h1{font-family:'Source Serif 4',serif;font-weight:700;font-size:40px;line-height:1.05;margin:10px 0 12px}
  .index .dek{font-family:'Source Serif 4',serif;font-size:19px;line-height:1.45;color:var(--ink)}
  .index .credit{font-family:'Space Mono',monospace;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink3);margin-top:12px}
  .index h3{font-family:'Space Mono',monospace;font-weight:400;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink3);margin:36px 0 8px}
  .index .tnote{font-family:'Archivo',sans-serif;font-size:13px;line-height:1.45;color:var(--ink3);max-width:720px;margin-bottom:14px}
  .types{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
  .type{background:#fff;padding:16px 18px;box-shadow:0 1px 6px rgba(0,0,0,.08);display:flex;flex-direction:column}
  .type .tl{display:flex;align-items:center;gap:10px}
  .letter{flex:none;width:30px;height:30px;border-radius:50%;border:1.5px solid var(--ink);display:grid;place-items:center;font-family:'Space Mono',monospace;font-size:14px}
  .type:not(.has-open) .letter{border-style:dashed;border-color:var(--ink3);color:var(--ink3)}
  .type h2{font-family:'Source Serif 4',serif;font-weight:700;font-size:22px;line-height:1.15}
  .type dl{margin:12px 0 14px;font-size:13.5px;line-height:1.4}
  .tr{display:grid;grid-template-columns:66px 1fr;gap:8px;padding:5px 0;border-top:1px solid var(--hair)}
  .tr dt{font-family:'Space Mono',monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink3);padding-top:2px}
  .tr dd{color:var(--ink2)}
  .cases{margin-top:auto;display:grid;gap:6px}
  .case{display:grid;grid-template-columns:1fr auto;column-gap:10px;padding:9px 11px;border:1px solid var(--hair);text-decoration:none;color:var(--ink)}
  .case .cn{font-weight:700;font-size:15px}
  .case .cp{grid-row:2;font-size:12.5px;color:var(--ink3)}
  .case .cs{grid-row:1 / span 2;grid-column:2;align-self:center;font-family:'Space Mono',monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink3)}
  .case.open{border:1.5px solid var(--ink);background:#fff}
  .case.open .cs{color:var(--ink)}
  .case.open .cs::after{content:" →"}
  .case.open:hover,.case.open:focus-visible{background:var(--ink);color:#fff}
  .case.open:hover .cs,.case.open:hover .cp,.case.open:focus-visible .cs,.case.open:focus-visible .cp{color:#fff}
  .case.planned,.case.research{border-style:dashed}
  .index .about{max-width:720px;font-family:'Source Serif 4',serif;font-size:15px;line-height:1.5;color:var(--ink2)}
  @media (max-width:640px){body.index{padding-top:32px}.index h1{font-size:32px}}
</style>
</head>
<body class="index">
  <header>
    <div class="eyebrow">${X.eyebrow}</div>
    <h1>${X.title}</h1>
    <p class="dek">${X.dek}</p>
    <p class="credit">${text.ui.credit}</p>
  </header>
  <h3>${X.typesTitle}</h3>
  <p class="tnote">${X.typesNote}</p>
  <main class="types">
${types}
  </main>
  <h3>${X.aboutTitle}</h3>
  <p class="about">${text.intro.statement}</p>
</body>
</html>
`;
}

// ---------------------------------------------------------------- run
const want = process.argv[2] ? [process.argv[2]] : versions(ROOT);
for (const version of want) {
  const root = path.join(OUT, sub(version));
  const assets = path.join(root, 'assets');
  // clear what this build writes, and leave other versions' folders alone
  fs.rmSync(assets, { recursive: true, force: true });
  for (const c of registry) fs.rmSync(path.join(root, c.id), { recursive: true, force: true });
  const { entries, inputs } = await bundle(assets);
  const cssName = styles(assets);
  const shared = readJSON(path.join(SRC, 'text', `${version}.json`));
  fs.writeFileSync(path.join(root, 'index.html'), indexPage(shared, version, cssName));
  const report = [`${rel(path.join(root, 'index.html'))}`];
  for (const c of open) {
    if (!fs.existsSync(path.join(SRC, 'cases', c.id, 'text', `${version}.json`))) { console.warn(`  ${c.id} has no ${version} wording, skipped`); continue; }
    const json = pageJSON(c.id, version, inputs[c.id]);
    const html = casePage(c.id, version, shared, json, entries[c.id], cssName);
    const dir = path.join(root, c.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    const n = copyStills(c.id, version, path.join(dir, 'stills'));
    report.push(`${rel(path.join(dir, 'index.html'))} ${kb(html.length)} (${n} stills)`);
  }
  const jsSize = fs.readdirSync(assets).filter((f) => f.endsWith('.js')).reduce((a, f) => a + fs.statSync(path.join(assets, f)).size, 0);
  report.push(`${rel(assets)} js ${kb(jsSize)}`);
  console.log(`${version}: ${report.join(', ')}`);
}
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
