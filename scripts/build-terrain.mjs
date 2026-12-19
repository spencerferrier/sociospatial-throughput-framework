// Terrain for Plates 1 and 2 from USGS 3DEP 1 arc-second elevation (GeoTIFF tiles, USGS S3 mirror).
// Downloads into data/raw/dem/ (not committed). Writes src/data/geo/plate2-terrain.json (a 1 km grid,
// meters above sea level, each cell the mean of the 1 arc-second samples inside it) and prints the
// relief statistics used in the case file.
// Usage: node scripts/build-terrain.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fromFile } from 'geotiff';
import { makeProjection } from '../src/lib/geo3d.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw', 'dem');
const OUT = path.join(ROOT, 'src', 'data', 'geo');
const BASE = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current';
fs.mkdirSync(RAW, { recursive: true });

const tiles = new Map();
async function tile(lat, lon) {   // tile named by its north-west corner, e.g. n41w085
  const name = `n${lat}w${String(-lon).padStart(3, '0')}`;
  if (tiles.has(name)) return tiles.get(name);
  const file = path.join(RAW, `USGS_1_${name}.tif`);
  const legacy = path.join(RAW, `${name}.tif`);
  if (!fs.existsSync(file) && fs.existsSync(legacy)) fs.renameSync(legacy, file);
  if (!fs.existsSync(file)) execFileSync('curl', ['-s', '-f', '--retry', '3', '-o', file, `${BASE}/${name}/USGS_1_${name}.tif`]);
  const img = await (await fromFile(file)).getImage();
  const [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
  const ras = (await img.readRasters({ interleave: true }));
  const t = { w: img.getWidth(), h: img.getHeight(), ox, oy, rx, ry, ras, nodata: Number(img.getGDALNoData() ?? -999999) };
  tiles.set(name, t);
  return t;
}
async function sample(lon, lat) {
  const t = await tile(Math.ceil(lat), Math.floor(lon));
  const c = Math.round((lon - t.ox) / t.rx), r = Math.round((lat - t.oy) / t.ry);
  const v = t.ras[Math.max(0, Math.min(t.h - 1, r)) * t.w + Math.max(0, Math.min(t.w - 1, c))];
  return v <= t.nodata + 1 ? NaN : v;
}

// mean elevation of a cell of size step (m), sampled at sub x sub points
async function grid({ center, W, D, step, sub }) {
  const proj = makeProjection('tm', center);
  const nx = Math.round(W / step) + 1, nz = Math.round(D / step) + 1;
  const z = new Array(nx * nz);
  let min = Infinity, max = -Infinity, minAt = null, maxAt = null;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let s = 0, n = 0;
    for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) {
      const x = -W / 2 + i * step + ((a + 0.5) / sub - 0.5) * step;
      const y = -D / 2 + j * step + ((b + 0.5) / sub - 0.5) * step;
      const [lon, lat] = proj.d3.invert([x, y]);
      const v = await sample(lon, lat);
      if (!Number.isNaN(v)) { s += v; n++; }
    }
    const v = n ? s / n : NaN;
    z[j * nx + i] = Math.round(v * 10) / 10;
    if (v < min) { min = v; minAt = proj.d3.invert([-W / 2 + i * step, -D / 2 + j * step]); }
    if (v > max) { max = v; maxAt = proj.d3.invert([-W / 2 + i * step, -D / 2 + j * step]); }
  }
  return { nx, nz, step, W, D, z, min, max, minAt, maxAt };
}

const p1 = await grid({ center: [-84.585, 40.874], W: 18500, D: 16500, step: 250, sub: 8 });
console.log(`Plate 1 relief: ${p1.min.toFixed(1)} to ${p1.max.toFixed(1)} m (range ${(p1.max - p1.min).toFixed(1)} m), 250 m cells`);
const p2 = await grid({ center: [-84.65, 40.90], W: 140000, D: 98000, step: 1000, sub: 12 });
console.log(`Plate 2 relief: ${p2.min.toFixed(1)} to ${p2.max.toFixed(1)} m (range ${(p2.max - p2.min).toFixed(1)} m), 1 km cells`);
console.log('  lowest near', p2.minAt.map((v) => v.toFixed(3)).join(','), 'highest near', p2.maxAt.map((v) => v.toFixed(3)).join(','));
const meta = { source: 'USGS 3DEP 1 arc-second DEM (USGS_1 tiles n41w084 to n42w086)', date: '2026' };
fs.writeFileSync(path.join(OUT, 'plate2-terrain.json'), JSON.stringify({ ...meta, nx: p2.nx, nz: p2.nz, step: p2.step, W: p2.W, D: p2.D, min: Math.round(p2.min * 10) / 10, max: Math.round(p2.max * 10) / 10, z: p2.z.map((v) => Math.round(v)) }));
fs.writeFileSync(path.join(OUT, 'terrain-stats.json'), JSON.stringify({ ...meta, plate1: { min: p1.min, max: p1.max, step: 250 }, plate2: { min: p2.min, max: p2.max, step: 1000 } }, null, 2) + '\n');
console.log('wrote plate2-terrain.json', (fs.statSync(path.join(OUT, 'plate2-terrain.json')).size / 1024).toFixed(1), 'KB');
