// Build the geographic layers for Plates 0 to 2 from Census TIGER/Line 2025.
// Downloads into data/raw/ (not committed), writes small GeoJSON files to src/data/geo/.
// Usage: node scripts/build-geo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as shp from 'shapefile';
import { feature as topoFeature } from 'topojson-client';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const OUT = path.join(ROOT, 'src', 'data', 'geo');
const BASE = 'https://www2.census.gov/geo/tiger/TIGER2025';
const FILES = {
  place39: 'PLACE/tl_2025_39_place', place18: 'PLACE/tl_2025_18_place',
  cousub39: 'COUSUB/tl_2025_39_cousub', unsd39: 'UNSD/tl_2025_39_unsd',
  areawater: 'AREAWATER/tl_2025_39161_areawater', linearwater: 'LINEARWATER/tl_2025_39161_linearwater',
  roads: 'ROADS/tl_2025_39161_roads', prisec39: 'PRISECROADS/tl_2025_39_prisecroads', prisec18: 'PRISECROADS/tl_2025_18_prisecroads',
};

fs.mkdirSync(RAW, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

async function load(key) {
  const name = path.basename(FILES[key]);
  const dir = path.join(RAW, name);
  if (!fs.existsSync(path.join(dir, name + '.shp'))) {
    const zip = path.join(RAW, name + '.zip');
    execFileSync('curl', ['-s', '-f', '-o', zip, `${BASE}/${FILES[key]}.zip`]);
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);
  }
  return (await shp.read(path.join(dir, name + '.shp'), path.join(dir, name + '.dbf'))).features;
}

// ---------- geometry helpers ----------
const coordsOf = (g) => (g.type === 'Point' ? [[g.coordinates]] : g.type === 'LineString' ? [g.coordinates]
  : g.type === 'MultiLineString' || g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());
const hits = (g, [x0, y0, x1, y1]) => coordsOf(g).some((r) => r.some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1));
function bboxOf(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  coordsOf(g).forEach((r) => r.forEach(([x, y]) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }));
  return b;
}
const overlaps = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
function dp(pts, tol) { // Douglas-Peucker in degrees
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
  // A closed ring has first == last, which Douglas-Peucker cannot split: cut it at its midpoint.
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

// Planar area in acres and centroid, by local equirectangular projection.
function ringArea(ring) {
  const lat0 = ring[0][1] * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110574;
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * kx * ring[i + 1][1] * ky - ring[i + 1][0] * kx * ring[i][1] * ky;
  return Math.abs(a / 2) / 4046.8564224;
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

// ---------- load ----------
const roads = await load('roads');
const linearwater = await load('linearwater');
const areawater = await load('areawater');
const place39 = await load('place39');
const place18 = await load('place18');
const cousub = (await load('cousub39')).filter((f) => f.properties.COUNTYFP === '161');
const unsd = await load('unsd39');
const prisec = [...(await load('prisec39')), ...(await load('prisec18'))];

// ---------- site road frame ----------
// The case profile places the site north of US 30 between Stripe Rd and Mendon Rd, with parcels
// addressed on US 127, US 224 and Mendon Rd. TIGER shows Stripe Rd running north to south through
// that block. The land was annexed from Ridge and Hoaglin townships, so the frame's west edge is
// the Pleasant/Ridge township line (also the Lincolnview Local SD line), not the US 127/224 diagonal
// west of it. Frame: US 30 (south), township line (west), US 224 (northwest), Mendon Rd (east).
// The frame is an envelope, not the parcel boundary.
const roadPts = (name, test) => roads.filter((f) => f.properties.FULLNAME === name)
  .flatMap((f) => coordsOf(f.geometry).flat()).filter(test);
const us224 = roadPts('US Hwy 224', ([x, y]) => x > -84.57216 && x <= -84.5523 && y > 40.9 && y < 40.92).sort((a, b) => a[0] - b[0]);
const mendon = roadPts('Mendon Rd', ([x, y]) => y >= 40.8851 && y <= 40.9086).sort((a, b) => b[1] - a[1]);
const us30y = (x) => { // lat of US 30 centerline at lon x (westbound carriageway)
  const pts = roadPts('US Hwy 30', ([px, py]) => px > -84.59 && px < -84.54 && py > 40.884 && py < 40.887).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < pts.length - 1; i++) if (pts[i][0] <= x && pts[i + 1][0] >= x) {
    const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return pts[i][1] + t * (pts[i + 1][1] - pts[i][1]);
  }
  return pts[0][1];
};
const TWP_LINE = -84.5724; // Pleasant/Ridge township line near US 30 (TIGER county subdivisions)
const startX = TWP_LINE;
const frameRing = [
  [startX, us30y(startX)], [-84.57216, 40.90036], ...us224,
  [mendon[0][0], us224[us224.length - 1][1]], ...mendon,
  [mendon[mendon.length - 1][0], us30y(mendon[mendon.length - 1][0])], [startX, us30y(startX)],
].map((p) => p.map((v) => +v.toFixed(6)));
const frameArea = ringArea(frameRing);
const siteFrame = { type: 'Feature', properties: { kind: 'site_frame', area_ac: Math.round(frameArea) }, geometry: { type: 'Polygon', coordinates: [frameRing] } };
const siteC = centroid(siteFrame.geometry);

// ---------- plates ----------
const roadProps = (f) => ({ name: f.properties.FULLNAME || '', mtfcc: f.properties.MTFCC });
function localLayers(bbox, decimals, tol) {
  return {
    roads: fc(roads.filter((f) => hits(f.geometry, bbox) || overlaps(bboxOf(f.geometry), bbox)).map((f) => feat(f, roadProps(f), decimals, tol))),
    linearwater: fc(linearwater.filter((f) => overlaps(bboxOf(f.geometry), bbox)).map((f) => feat(f, { name: f.properties.FULLNAME || '' }, decimals, tol))),
    areawater: fc(areawater.filter((f) => overlaps(bboxOf(f.geometry), bbox)).map((f) => feat(f, { name: f.properties.FULLNAME || '', m2: f.properties.AWATER }, decimals, tol))),
  };
}

const P0 = { bbox: [-84.592, 40.880, -84.540, 40.921] };
const plate0 = { bbox: P0.bbox, center: siteC, ...localLayers(P0.bbox, 6, 0.000006), siteFrame };

const P1 = { bbox: [-84.69, 40.80, -84.47, 40.95] };
const keepPlaces1 = place39.filter((f) => f.properties.COUNTYFP === undefined || true).filter((f) => overlaps(bboxOf(f.geometry), P1.bbox));
const plate1 = {
  bbox: P1.bbox, center: [-84.585, 40.872], ...localLayers(P1.bbox, 5, 0.00006), siteFrame,
  places: fc(keepPlaces1.map((f) => feat(f, { name: f.properties.NAME, namelsad: f.properties.NAMELSAD }, 5, 0.00002))),
  townships: fc(cousub.map((f) => feat(f, { name: f.properties.NAME, namelsad: f.properties.NAMELSAD }, 5, 0.00002))),
  schools: fc(unsd.filter((f) => overlaps(bboxOf(f.geometry), P1.bbox)).map((f) => feat(f, { name: f.properties.NAME, geoid: f.properties.GEOID }, 5, 0.00002))),
};

const P2 = { bbox: [-85.50, 40.45, -83.80, 41.35] };
const bigPlace = (f) => f.properties.ALAND > 8e6 && overlaps(bboxOf(f.geometry), P2.bbox);
const plate2 = {
  bbox: P2.bbox, center: [-84.62, 40.90], siteCentroid: siteC,
  places: fc([...place39, ...place18].filter(bigPlace).map((f) => feat(f, { name: f.properties.NAME, namelsad: f.properties.NAMELSAD, aland: f.properties.ALAND }, 4, 0.0008))),
  roads: fc(prisec.filter((f) => (f.properties.MTFCC === 'S1100' || /^US Hwy (30|24)$/.test(f.properties.FULLNAME || '')) && overlaps(bboxOf(f.geometry), P2.bbox)).map((f) => feat(f, { name: f.properties.FULLNAME || '' }, 4, 0.001))),
};
const fw = place18.find((f) => f.properties.NAME === 'Fort Wayne');
const lima = place39.find((f) => f.properties.NAME === 'Lima');
const derived = {
  site_frame_area_ac: Math.round(frameArea),
  dist_fort_wayne_mi: +distMi(siteC, centroid(fw.geometry)).toFixed(1),
  dist_lima_mi: +distMi(siteC, centroid(lima.geometry)).toFixed(1),
  site_frame_centroid: siteC.map((v) => +v.toFixed(5)),
};

const pt = (list, name) => { const f = list.find((x) => x.properties.NAME === name) ?? list.find((x) => x.properties.NAME.startsWith(name + ' city')); if (!f) { console.warn('no place', name); return null; } return { name, lonlat: centroid(f.geometry).map((v) => +v.toFixed(4)) }; };
const points = [
  ...['Van Wert', 'Lima', 'Findlay', 'Defiance', 'Toledo', 'Columbus', 'Dayton', 'Cincinnati', 'Cleveland', 'New Albany'].map((n) => pt(place39, n)),
  ...['Fort Wayne', 'Indianapolis'].map((n) => pt(place18, n)),
].filter(Boolean);
fs.writeFileSync(path.join(OUT, 'points.json'), JSON.stringify(points, null, 1));
const meta = {
  source: 'U.S. Census Bureau, TIGER/Line Shapefiles 2025 (roads, linear and area water for Van Wert County; places, county subdivisions and unified school districts for Ohio; places and primary roads for Indiana and Ohio). Legal boundaries as of January 1, 2025.',
  cite: 'Census TIGER/Line 2025',
  date: '2025-01-01',
  built: new Date().toISOString().slice(0, 10),
  derived,
};
// Plate 3 (commons, 1:1,000,000): the Great Lakes and Canada, which us-atlas does not cover.
// Lakes: @geo-maps/earth-lakes-10km (OpenStreetMap, ODbL). Canada: world-atlas countries-50m (Natural Earth).
const P3 = { bbox: [-90.5, 36.5, -76.5, 45.5] };
const polysIn = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).filter((poly) => overlaps(bboxOf({ type: 'Polygon', coordinates: poly }), P3.bbox));
const lakesSrc = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/@geo-maps/earth-lakes-10km/map.geo.json')));
const wa = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/world-atlas/countries-50m.json')));
const canada = topoFeature(wa, wa.objects.countries).features.find((f) => f.properties.name === 'Canada');
const plate3 = {
  bbox: P3.bbox,
  lakes: fc([{ type: 'Feature', properties: { src: 'geo-maps earth-lakes-10km (OSM)' }, geometry: { type: 'MultiPolygon', coordinates: lakesSrc.geometries.flatMap(polysIn) } }]),
  canada: fc([{ type: 'Feature', properties: { name: 'Canada' }, geometry: { type: 'MultiPolygon', coordinates: polysIn(canada.geometry) } }]),
};

for (const [name, obj] of Object.entries({ plate0, plate1, plate2, plate3 })) {
  fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(obj));
}
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify(derived), Object.fromEntries(['plate0', 'plate1', 'plate2', 'plate3'].map((n) => [n, (fs.statSync(path.join(OUT, n + '.json')).size / 1024).toFixed(0) + ' KB'])));
