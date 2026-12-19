// County and state lines for Plate 2, cut from us-atlas counties-10m (842 KB) to the plate's
// window so the page does not ship the whole country. Writes src/data/geo/plate2-lines.json.
import fs from 'node:fs';
import { mesh } from 'topojson-client';

const us = JSON.parse(fs.readFileSync('node_modules/us-atlas/counties-10m.json', 'utf8'));
const BOX = [-86.2, 40.1, -83.1, 41.7]; // lon/lat window with margin around Plate 2 (140 x 98 km)
const inBox = ([x, y]) => x >= BOX[0] && x <= BOX[2] && y >= BOX[1] && y <= BOX[3];
const r = (v) => Math.round(v * 1e4) / 1e4;
function cut(geom) {
  const out = [];
  for (const line of geom.coordinates) {
    let cur = [];
    for (let i = 0; i < line.length; i++) {
      const keep = inBox(line[i]) || (i > 0 && inBox(line[i - 1])) || (i < line.length - 1 && inBox(line[i + 1]));
      if (keep) cur.push(line[i].map(r));
      else if (cur.length) { if (cur.length > 1) out.push(cur); cur = []; }
    }
    if (cur.length > 1) out.push(cur);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: out } };
}
const inOHIN = (a, b) => [a, b].some((o) => o && /^(39|18)/.test(o.id));
const out = {
  source: 'us-atlas 3.0.1 counties-10m (Census cartographic boundaries, 2017), cut to the Plate 2 window',
  counties: cut(mesh(us, us.objects.counties, (a, b) => a !== b && inOHIN(a, b))),
  states: cut(mesh(us, us.objects.states, (a, b) => a !== b)),
};
fs.writeFileSync('src/data/geo/plate2-lines.json', JSON.stringify(out));
console.log('wrote src/data/geo/plate2-lines.json', fs.statSync('src/data/geo/plate2-lines.json').size, 'bytes');
