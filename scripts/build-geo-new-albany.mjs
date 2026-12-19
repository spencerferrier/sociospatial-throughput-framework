// Build the geography for the New Albany case (Plates 0 to 2) and write it to src/cases/new-albany/geo/.
//   Census TIGER/Line 2025: roads, linear and area water (Licking, Franklin and Delaware counties),
//     places, county subdivisions and unified school districts (Ohio), primary roads (Ohio).
//   OpenStreetMap (ODbL), through the OSM editing API: building footprints, mapped site outlines,
//     substations and transmission lines in the business park.
//   USGS 3DEP 1 arc-second elevation: the Plate 2 relief grid and the Plate 1 relief range.
//   us-atlas counties-10m: county lines for Plate 2.
//   EPA Facility Registry Service: the plant points, written out below with their registry ids.
// Downloads go to data/raw/ (not committed).
// Usage: node scripts/build-geo-new-albany.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as shp from 'shapefile';
import { mesh } from 'topojson-client';
import { fromFile } from 'geotiff';
import { makeProjection } from '../src/lib/geo3d.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const OUT = path.join(ROOT, 'src', 'cases', 'new-albany', 'geo');
const TIGER = 'https://www2.census.gov/geo/tiger/TIGER2025';
const COUNTIES = ['39089', '39049', '39041'];   // Licking, Franklin, Delaware
fs.mkdirSync(path.join(RAW, 'osm'), { recursive: true });
fs.mkdirSync(path.join(RAW, 'dem'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

async function tiger(rel) {
  const name = path.basename(rel);
  const dir = path.join(RAW, name);
  if (!fs.existsSync(path.join(dir, name + '.shp'))) {
    const zip = path.join(RAW, name + '.zip');
    execFileSync('curl', ['-s', '-f', '--retry', '3', '-o', zip, `${TIGER}/${rel}.zip`]);
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);
  }
  return (await shp.read(path.join(dir, name + '.shp'), path.join(dir, name + '.dbf'))).features;
}
function osm(bbox) {
  const file = path.join(RAW, 'osm', `map_${bbox.join('_')}.json`);
  if (!fs.existsSync(file)) {
    execFileSync('curl', ['-s', '-f', '--retry', '3', '-A', 'STF-geo-build', '-o', file, `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox.join(',')}`]);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')).elements;
}

// ---------- geometry helpers (as in build-geo.mjs) ----------
const coordsOf = (g) => (g.type === 'Point' ? [[g.coordinates]] : g.type === 'LineString' ? [g.coordinates]
  : g.type === 'MultiLineString' || g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());
function bboxOf(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  coordsOf(g).forEach((r) => r.forEach(([x, y]) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }));
  return b;
}
const overlaps = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
function dp(pts, tol) {
  if (pts.length < 3 || !tol) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let idx = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.abs(dy * x - dx * y + b[0] * a[1] - b[1] * a[0]) / (Math.hypot(dx, dy) || 1e-12);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [a, b];
  return dp(pts.slice(0, idx + 1), tol).slice(0, -1).concat(dp(pts.slice(idx), tol));
}
function clean(g, decimals, tol) {
  const r = (p) => p.map((v) => +v.toFixed(decimals));
  const line = (l) => dp(l, tol).map(r);
  const ring = (l) => {
    if (!tol || l.length < 8) return l.map(r);
    const m = Math.floor(l.length / 2);
    const s = dp(l.slice(0, m + 1), tol).slice(0, -1).concat(dp(l.slice(m), tol)).map(r);
    return s.length >= 4 ? s : l.map(r);
  };
  switch (g.type) {
    case 'LineString': return { type: g.type, coordinates: line(g.coordinates) };
    case 'MultiLineString': return { type: g.type, coordinates: g.coordinates.map(line) };
    case 'Polygon': return { type: g.type, coordinates: g.coordinates.map(ring) };
    case 'MultiPolygon': return { type: g.type, coordinates: g.coordinates.map((p) => p.map(ring)) };
    default: return g;
  }
}
const feat = (f, props, decimals, tol) => ({ type: 'Feature', properties: props, geometry: clean(f.geometry, decimals, tol) });
const fc = (features) => ({ type: 'FeatureCollection', features });
function ringArea(ring) {
  const lat0 = ring[0][1] * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110574;
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * kx * ring[i + 1][1] * ky - ring[i + 1][0] * kx * ring[i][1] * ky;
  return Math.abs(a / 2);   // m²
}
function centroid(g) {
  const pts = coordsOf(g).flat();
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}
function distMi([lon1, lat1], [lon2, lat2]) {
  const R = 3958.7613, t = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * t / 2) ** 2 + Math.cos(lat1 * t) * Math.cos(lat2 * t) * Math.sin((lon2 - lon1) * t / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const r6 = (p) => p.map((v) => +v.toFixed(6));
const lenM = (g) => coordsOf(g).reduce((s, l) => s + l.slice(1).reduce((t, p, i) => t + Math.hypot((p[0] - l[i][0]) * 85000, (p[1] - l[i][1]) * 111000), 0), 0);
// Clip a geometry to a lon/lat box, so a boundary that runs far past the plate ships only its piece.
// Polygons: Sutherland-Hodgman per ring (the plate's own clip planes hide the cut edges). Lines: cut
// into the runs inside the box, keeping one point beyond each end.
function clipRing(ring, [x0, y0, x1, y1]) {
  const edges = [[(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]]];
  let out = ring.slice(0, -1);
  for (const [ins, cut] of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[(i + inp.length - 1) % inp.length], b = inp[i];
      if (ins(b)) { if (!ins(a)) out.push(cut(a, b)); out.push(b); } else if (ins(a)) out.push(cut(a, b));
    }
    if (!out.length) return null;
  }
  return out.length >= 3 ? [...out, out[0]] : null;
}
function clipLine(line, [x0, y0, x1, y1]) {
  const inB = ([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const out = [];
  let cur = [];
  for (let i = 0; i < line.length; i++) {
    const keep = inB(line[i]) || (i > 0 && inB(line[i - 1])) || (i < line.length - 1 && inB(line[i + 1]));
    if (keep) cur.push(line[i]);
    else if (cur.length) { if (cur.length > 1) out.push(cur); cur = []; }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}
function clipTo(f, box) {
  const g = f.geometry;
  if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
    const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((p) => p.map((r) => clipRing(r, box)).filter(Boolean)).filter((p) => p.length);
    return polys.length ? { ...f, geometry: { type: 'MultiPolygon', coordinates: polys } } : null;
  }
  if (g.type === 'LineString' || g.type === 'MultiLineString') {
    const ls = (g.type === 'LineString' ? [g.coordinates] : g.coordinates).flatMap((l) => clipLine(l, box));
    return ls.length ? { ...f, geometry: { type: 'MultiLineString', coordinates: ls } } : null;
  }
  return f;
}
const clipped = (list, box) => list.map((f) => clipTo(f, box)).filter(Boolean);

// ---------- OpenStreetMap: footprints, mapped outlines, substations and lines ----------
const els = new Map();
for (const bbox of [[-82.79, 40.04, -82.73, 40.09], [-82.79, 40.09, -82.73, 40.14], [-82.73, 40.09, -82.70, 40.14], [-82.73, 40.04, -82.70, 40.09]]) {
  for (const e of osm(bbox)) els.set(`${e.type}/${e.id}`, e);
}
const nodes = new Map([...els.values()].filter((e) => e.type === 'node').map((e) => [e.id, [e.lon, e.lat]]));
const ways = [...els.values()].filter((e) => e.type === 'way' && e.nodes.every((n) => nodes.has(n)));
const wayCoords = (w) => w.nodes.map((n) => r6(nodes.get(n)));
const area = (w) => ({ id: w.id, name: w.tags.name ?? '', operator: w.tags.operator ?? '', kind: w.tags.landuse ?? w.tags.power ?? w.tags.building ?? '', voltage: w.tags.voltage ?? '', ring: wayCoords(w) });
const closed = (w) => w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const inBox = (ring, b) => { const c = centroid({ type: 'Polygon', coordinates: [ring] }); return c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3]; };

const OPS = { Meta: 'meta', 'Quality Technology Services': 'qts', Google: 'google', Amgen: 'other', 'Cupertino Electric': 'other' };
const opOf = (t) => (t.operator && OPS[t.operator]) ?? (/^Amazon/.test(t.name ?? '') ? 'amazon' : /^(NAO|LCO)/.test(t.name ?? '') ? 'meta' : /^QTS/.test(t.name ?? '') ? 'qts' : /^Google/.test(t.name ?? '') ? 'google' : /Vantage/.test(t.name ?? '') ? 'vantage' : 'other');
const buildings = (box, minM2) => ways.filter((w) => w.tags?.building && closed(w)).map((w) => ({ ...area(w), op: opOf(w.tags) }))
  .filter((b) => inBox(b.ring, box) && ringArea(b.ring) >= minM2).map((b) => ({ ...b, m2: Math.round(ringArea(b.ring)) }));
const named = (test) => ways.filter((w) => w.tags && closed(w) && test(w.tags)).map((w) => ({ ...area(w), op: opOf(w.tags), m2: Math.round(ringArea(wayCoords(w))) }));
const metaSites = named((t) => t.operator === 'Meta' && (t.landuse === 'industrial' || t.landuse === 'construction'));
const otherSites = named((t) => /industrial|construction/.test(t.landuse ?? '') && t.operator !== 'Meta' && (t.name || t.operator));
const substations = named((t) => t.power === 'substation');
const lines = ways.filter((w) => w.tags?.power === 'line').map((w) => ({ id: w.id, name: w.tags.name ?? '', voltage: w.tags.voltage ?? '', line: wayCoords(w) }));

// EPA Facility Registry Service points (read December 19, 2026). Ohio EPA names the plants "Plato";
// OPSB names them "Socrates". The addresses match; that they are the same plants is not confirmed.
const FRS = [
  { key: 'sidecat', name: 'Sidecat LLC', lonlat: [-82.7495, 40.06899] },
  { key: 'platoSouth', name: 'Will-Power OH LLC, Plato South, 14248 Morse Rd SW', lonlat: [-82.74665, 40.054575] },
  { key: 'platoNorth', name: 'Will-Power OH LLC, Plato North, 13385 Green Chapel Rd NW', lonlat: [-82.74102, 40.12512] },
];

// ---------- the node's mapped outline: Meta's sites as mapped in OSM (not parcel lines) ----------
const nodeRings = metaSites.map((s) => s.ring);
const nodeM2 = metaSites.reduce((s, x) => s + x.m2, 0);
const nodeC = centroid({ type: 'MultiPolygon', coordinates: nodeRings.map((r) => [r]) });

// ---------- TIGER ----------
const roads = (await Promise.all(COUNTIES.map((c) => tiger(`ROADS/tl_2025_${c}_roads`)))).flat();
const linearwater = (await Promise.all(COUNTIES.map((c) => tiger(`LINEARWATER/tl_2025_${c}_linearwater`)))).flat();
const areawater = (await Promise.all(COUNTIES.map((c) => tiger(`AREAWATER/tl_2025_${c}_areawater`)))).flat();
const place39 = await tiger('PLACE/tl_2025_39_place');
const cousub = (await tiger('COUSUB/tl_2025_39_cousub')).filter((f) => ['089', '049', '041'].includes(f.properties.COUNTYFP));
const unsd = await tiger('UNSD/tl_2025_39_unsd');
const prisec = await tiger('PRISECROADS/tl_2025_39_prisecroads');
const roadProps = (f) => ({ name: f.properties.FULLNAME || '', mtfcc: f.properties.MTFCC });
const local = (bbox, decimals, tol, keepRoad = () => true, minWater = 0) => ({
  roads: fc(clipped(roads.filter((f) => keepRoad(f) && overlaps(bboxOf(f.geometry), bbox)), bbox).map((f) => feat(f, roadProps(f), decimals, tol))),
  linearwater: fc(clipped(linearwater.filter((f) => overlaps(bboxOf(f.geometry), bbox)), bbox).map((f) => feat(f, { name: f.properties.FULLNAME || '' }, decimals, tol))),
  areawater: fc(clipped(areawater.filter((f) => f.properties.AWATER >= minWater && overlaps(bboxOf(f.geometry), bbox)), bbox).map((f) => feat(f, { name: f.properties.FULLNAME || '', m2: f.properties.AWATER }, decimals, tol))),
});

// Plate 0, 1:2,000: Meta's southern core. 3,300 x 3,600 m around the core's center.
const P0 = { center: [-82.7515, 40.0615], W: 3300, D: 3600 };
const p0proj = makeProjection('tm', P0.center);
const llAt = (x, y) => p0proj.d3.invert([x, y]);
const [a0, b0] = [llAt(-P0.W / 2 - 100, P0.D / 2 + 100), llAt(P0.W / 2 + 100, -P0.D / 2 - 100)];
P0.bbox = [a0[0], a0[1], b0[0], b0[1]].map((v) => +v.toFixed(4));
const plate0 = {
  center: P0.center, bbox: P0.bbox,
  ...local(P0.bbox, 6, 0.000006),
  buildings: buildings(P0.bbox, 1500),
  metaSites, otherSites: otherSites.filter((s) => inBox(s.ring, P0.bbox)),
  substations: substations.filter((s) => inBox(s.ring, P0.bbox)),
  lines: lines.filter((l) => l.line.some(([x, y]) => x >= P0.bbox[0] && x <= P0.bbox[2] && y >= P0.bbox[1] && y <= P0.bbox[3])),
  frs: FRS,
};

// Plate 1, 1:20,000: the locale. 18,500 x 16,500 m.
const P1 = { center: [-82.745, 40.092], W: 18500, D: 16500 };
const p1proj = makeProjection('tm', P1.center);
const [a1, b1] = [p1proj.d3.invert([-P1.W / 2 - 300, P1.D / 2 + 300]), p1proj.d3.invert([P1.W / 2 + 300, -P1.D / 2 - 300])];
P1.bbox = [a1[0], a1[1], b1[0], b1[1]].map((v) => +v.toFixed(4));
const parkAndIntel = named((t) => t.name === 'New Albany International Business Park' || t.operator === 'Intel');
const plate1 = {
  center: P1.center, bbox: P1.bbox,
  // local roads: only those longer than 600 m, so subdivision streets do not crowd the plate
  ...local(P1.bbox, 4, 0.00012, (f) => /^S1[12]00$/.test(f.properties.MTFCC) || (f.properties.MTFCC === 'S1400' && lenM(f.geometry) > 600), 4000),
  places: fc(clipped(place39.filter((f) => overlaps(bboxOf(f.geometry), P1.bbox)), P1.bbox).map((f) => feat(f, { name: f.properties.NAME, namelsad: f.properties.NAMELSAD }, 5, 0.00002))),
  townships: fc(clipped(cousub.filter((f) => overlaps(bboxOf(f.geometry), P1.bbox)), P1.bbox).map((f) => feat(f, { name: f.properties.NAME, namelsad: f.properties.NAMELSAD, county: f.properties.COUNTYFP }, 5, 0.00002))),
  schools: fc(clipped(unsd.filter((f) => overlaps(bboxOf(f.geometry), P1.bbox)), P1.bbox).map((f) => feat(f, { name: f.properties.NAME, geoid: f.properties.GEOID }, 5, 0.00002))),
  metaSites: metaSites.map(({ name, ring, m2 }) => ({ name, ring: ring.map((p) => p.map((v) => +v.toFixed(5))), m2 })),
  areas: parkAndIntel.map(({ name, operator, ring, m2 }) => ({ name, operator, ring: ring.map((p) => p.map((v) => +v.toFixed(5))), m2 })),
  substations: substations.filter((s) => /Green Chapel|Jug Street|Babbitt/.test(s.name)).map(({ name, voltage, ring }) => ({ name, voltage, c: centroid({ type: 'Polygon', coordinates: [ring] }).map((v) => +v.toFixed(5)) })),
  frs: FRS,
};

// Plate 2, 1:150,000: the northeast edge of metropolitan Columbus. 140 x 98 km.
const P2 = { center: [-82.85, 40.05], W: 140000, D: 98000 };
const p2proj = makeProjection('tm', P2.center);
const [a2, b2] = [p2proj.d3.invert([-P2.W / 2, P2.D / 2]), p2proj.d3.invert([P2.W / 2, -P2.D / 2])];
P2.bbox = [a2[0], a2[1], b2[0], b2[1]].map((v) => +v.toFixed(3));
// towns named in the case: the November 3, 2026 votes and the host
const NAMED = ['New Albany', 'Columbus', 'Sunbury', 'Pataskala', 'Granville', 'Johnstown', 'Newark', 'Delaware', 'Westerville', 'Grove City', 'Ashville'];
const plate2 = {
  center: P2.center, bbox: P2.bbox, siteCentroid: nodeC.map((v) => +v.toFixed(5)),
  places: fc(clipped(place39.filter((f) => (f.properties.ALAND > 8e6 || NAMED.includes(f.properties.NAME)) && overlaps(bboxOf(f.geometry), P2.bbox)), P2.bbox)
    .map((f) => feat(f, { name: f.properties.NAME, namelsad: f.properties.NAMELSAD, aland: f.properties.ALAND }, 4, 0.0008))),
  roads: fc(clipped(prisec.filter((f) => f.properties.MTFCC === 'S1100' && overlaps(bboxOf(f.geometry), P2.bbox)), P2.bbox).map((f) => feat(f, { name: f.properties.FULLNAME || '' }, 4, 0.001))),
};
// county lines cut to the Plate 2 window, from us-atlas
{
  const us = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/us-atlas/counties-10m.json'), 'utf8'));
  const BOX = [P2.bbox[0] - 0.3, P2.bbox[1] - 0.3, P2.bbox[2] + 0.3, P2.bbox[3] + 0.3];
  const inB = ([x, y]) => x >= BOX[0] && x <= BOX[2] && y >= BOX[1] && y <= BOX[3];
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const cut = (geom) => {
    const out = [];
    for (const line of geom.coordinates) {
      let cur = [];
      for (let i = 0; i < line.length; i++) {
        const keep = inB(line[i]) || (i > 0 && inB(line[i - 1])) || (i < line.length - 1 && inB(line[i + 1]));
        if (keep) cur.push(line[i].map(r4));
        else if (cur.length) { if (cur.length > 1) out.push(cur); cur = []; }
      }
      if (cur.length > 1) out.push(cur);
    }
    return { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: out } };
  };
  plate2.counties = cut(mesh(us, us.objects.counties, (a, b) => a !== b && [a, b].some((o) => o && /^39/.test(o.id))));
}

// ---------- terrain (USGS 3DEP 1 arc-second) ----------
const DEM = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current';
const tiles = new Map();
async function tile(lat, lon) {
  const name = `n${lat}w${String(-lon).padStart(3, '0')}`;
  if (tiles.has(name)) return tiles.get(name);
  const file = path.join(RAW, 'dem', `USGS_1_${name}.tif`);
  if (!fs.existsSync(file)) execFileSync('curl', ['-s', '-f', '--retry', '3', '-o', file, `${DEM}/${name}/USGS_1_${name}.tif`]);
  const img = await (await fromFile(file)).getImage();
  const [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
  const ras = await img.readRasters({ interleave: true });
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
async function grid({ center, W, D, step, sub }) {
  const proj = makeProjection('tm', center);
  const nx = Math.round(W / step) + 1, nz = Math.round(D / step) + 1;
  const z = new Array(nx * nz);
  let min = Infinity, max = -Infinity;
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
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { nx, nz, step, W, D, z, min, max };
}
const t1 = await grid({ ...P1, step: 250, sub: 8 });
const t2 = await grid({ ...P2, step: 1000, sub: 12 });
console.log(`Plate 1 relief ${t1.min.toFixed(1)} to ${t1.max.toFixed(1)} m; Plate 2 relief ${t2.min.toFixed(1)} to ${t2.max.toFixed(1)} m`);
const demSrc = 'USGS 3DEP 1 arc-second DEM (USGS_1 tiles n40w083, n40w084, n41w083 and n41w084)';
const terrain2 = { source: demSrc, nx: t2.nx, nz: t2.nz, step: t2.step, W: t2.W, D: t2.D, min: Math.round(t2.min * 10) / 10, max: Math.round(t2.max * 10) / 10, z: t2.z.map((v) => Math.round(v)) };

// ---------- derived values ----------
const columbus = place39.find((f) => f.properties.NAME === 'Columbus');
const meta = {
  source: 'U.S. Census Bureau, TIGER/Line Shapefiles 2025 (roads, linear and area water for Licking, Franklin and Delaware counties; places, county subdivisions, unified school districts and primary roads for Ohio). Legal boundaries as of January 1, 2025. OpenStreetMap contributors (ODbL), footprints and outlines as mapped on the build date. ' + demSrc + '.',
  cite: 'Census TIGER/Line 2025; OpenStreetMap',
  date: '2025-01-01',
  built: new Date().toISOString().slice(0, 10),
  derived: {
    node_mapped_area_ac: Math.round(nodeM2 / 4046.8564224),
    site_frame_centroid: nodeC.map((v) => +v.toFixed(5)),
    dist_columbus_mi: +distMi(nodeC, centroid(columbus.geometry)).toFixed(1),
    dist_plato_mi: +distMi(FRS[1].lonlat, FRS[2].lonlat).toFixed(1),
    relief_plate1_m: +(t1.max - t1.min).toFixed(1),
    relief_plate2_m: +(t2.max - t2.min).toFixed(1),
  },
};
for (const [name, obj] of Object.entries({ plate0, plate1, plate2, 'plate2-terrain': terrain2 })) fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(obj));
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify(meta.derived));
for (const n of ['plate0', 'plate1', 'plate2', 'plate2-terrain']) console.log(n, (fs.statSync(path.join(OUT, n + '.json')).size / 1024).toFixed(0) + ' KB');
console.log('Meta sites:', metaSites.map((s) => `${s.name} ${Math.round(s.m2 / 4046.86)} ac`).join('; '));
