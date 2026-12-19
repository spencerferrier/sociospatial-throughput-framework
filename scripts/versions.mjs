// The versions this checkout can build: the default one first, then any other text file present.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_VERSION } from '../src/version.js';
export { DEFAULT_VERSION };
export function versions(root) {
  const have = fs.readdirSync(path.join(root, 'src', 'text')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
  return [DEFAULT_VERSION, ...have.filter((v) => v !== DEFAULT_VERSION).sort()].filter((v) => have.includes(v));
}
// Folder suffix for a version: the default version sits at the root of renders/, dist/, site/ and export/.
export const sub = (v) => (v === DEFAULT_VERSION ? '' : v);
