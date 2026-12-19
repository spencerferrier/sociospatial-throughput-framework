// Copy the shared code from this repository (the academic version, home of the engine) to the
// public version's repository, so a fix is made once.
// Usage: node scripts/sync-public.mjs ../where-the-cloud-lands
//
// Copied (mirrored, so files deleted here are deleted there): src/ and scripts/, except each
// version's own wording, src/text/*.json and src/cases/*/text/*.json, and src/version.js.
// Also copied: CLAUDE.md, LICENSE, .github/, .gitignore, package-lock.json, and the dependencies
// in package.json (the public package keeps its own name and description).
// Never copied: README.md, renders/, export/, site/, docs/ and the wording files. Those belong to
// each version. After a sync, run the build in the public repository and check its pages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] && path.resolve(process.argv[2]);
if (!target || !fs.existsSync(path.join(target, 'src', 'version.js'))) {
  throw new Error('Give the path of the public repository, for example ../where-the-cloud-lands');
}
if (target === ROOT) throw new Error('The target is this repository');

const own = (rel) => /^src\/text\/[^/]+\.json$/.test(rel) || /^src\/cases\/[^/]+\/text\/[^/]+\.json$/.test(rel) || rel === 'src/version.js';
const walk = (dir, base = dir) => !fs.existsSync(dir) ? [] : fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
});

let copied = 0, removed = 0, same = 0;
const copy = (rel) => {
  const from = path.join(ROOT, rel), to = path.join(target, rel);
  if (fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(from))) { same++; return; }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  copied++;
};

for (const dir of ['src', 'scripts', '.github']) {
  const mine = new Set(walk(path.join(ROOT, dir)).map((f) => `${dir}/${f}`));
  for (const rel of mine) if (!own(rel)) copy(rel);
  for (const rel of walk(path.join(target, dir)).map((f) => `${dir}/${f}`)) {
    if (!mine.has(rel) && !own(rel)) { fs.rmSync(path.join(target, rel)); removed++; }
  }
}
for (const rel of ['CLAUDE.md', 'LICENSE', '.gitignore', 'package-lock.json']) if (fs.existsSync(path.join(ROOT, rel))) copy(rel);

// package.json: same scripts and dependencies, the public repository's own name and description
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const theirsFile = path.join(target, 'package.json');
const theirs = JSON.parse(fs.readFileSync(theirsFile, 'utf8'));
const merged = { ...pkg, name: theirs.name, description: theirs.description };
const out = JSON.stringify(merged, null, 2) + '\n';
if (out !== fs.readFileSync(theirsFile, 'utf8')) { fs.writeFileSync(theirsFile, out); copied++; }

// remove folders the mirror left empty
const prune = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) prune(path.join(dir, e.name));
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
};
for (const dir of ['src', 'scripts']) prune(path.join(target, dir));

// wording files the public repository still needs
const missing = [];
for (const f of walk(path.join(ROOT, 'src'))) {
  const rel = `src/${f}`;
  if (!own(rel) || rel === 'src/version.js') continue;
  const dir = path.dirname(rel);
  const has = fs.existsSync(path.join(target, dir)) && fs.readdirSync(path.join(target, dir)).some((x) => x.endsWith('.json'));
  if (!has) missing.push(dir + '/');
}
console.log(`synced to ${target}: ${copied} written, ${removed} removed, ${same} unchanged`);
if (missing.length) console.log(`wording still to write there: ${[...new Set(missing)].join(', ')}`);
