// Plate 3, Megaregional commons, 1:1,000,000. A map with diagrams on it.
// Land: us-atlas states (Census cartographic boundaries) and Canada (world-atlas, Natural Earth);
// lakes: geo-maps earth-lakes-10km (OpenStreetMap). The plinth top is water, so the lakes read as
// what is left between the shorelines. Columns are PJM load needs, not heights.
import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, lineLayer } from '../lib/geo3d.js';
import { COLORS, flowLine, ghostMat, arrowHead } from '../lib/parts.js';

const BASIN = 0x5f8597; // basin route: the W blue, darkened, long slow dashes
export const MW_TO_M = 100; // column height: 100 m per MW, so 1 mm of model = 10 MW

export async function buildPlate3({ data, geoMeta }) {
  const [geo, us, pts] = await Promise.all([
    loadJSON('./data/geo/plate3.json'),
    loadJSON('../node_modules/us-atlas/states-10m.json'),
    loadJSON('./data/geo/points.json'),
  ]);
  const proj = makeProjection('tm', [-83.9, 41.0]);
  const W = 820000, D = 640000;
  const g = new THREE.Group();
  const anchors = {};
  // the scroll lights the commons up in step 9: the package slab, the airshed, the basin and the load
  // columns, which rise. The still frame shows them all.
  const commons = new THREE.Group(), columns = [];
  g.add(commons);
  const V = (ll, y = 0) => { const [x, z] = proj(ll); return new THREE.Vector3(x, y, z); };
  const P = (name, y = 0) => V(pts.find((p) => p.name === name).lonlat, y);
  const f = data.facts;

  // land and water
  const states = feature(us, us.objects.states).features;
  const isOH = (s) => s.id === '39';
  g.add(polygonMesh(geo.canada.features, proj, { color: 0xd8d8d5, y: 0 }));
  g.add(polygonMesh(geo.lakes.features, proj, { color: COLORS.water, y: 120 }));
  g.add(polygonMesh(states, proj, { color: COLORS.ground, y: 240, filter: (s) => !isOH(s) }));
  g.add(polygonMesh(states, proj, { color: 0xc2c2bf, y: 240, extrude: 1400, castShadow: true, filter: isOH }));
  g.add(lineLayer([{ type: 'Feature', geometry: mesh(us, us.objects.states, (a, b) => a !== b) }], proj, { color: 0x6c6c6f, width: 1.3, y: 1700 }));

  // cities: small pale drums; the three load centers in the package darker
  const drum = (v, r, h, color) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), new THREE.MeshLambertMaterial({ color }));
    m.position.set(v.x, v.y + h / 2, v.z); m.castShadow = true; g.add(m); return m;
  };
  for (const n of ['Toledo', 'Columbus', 'Dayton', 'Cincinnati', 'Cleveland', 'Fort Wayne', 'Indianapolis', 'Defiance']) drum(P(n, 1400), 3200, 900, 0xb2b2af);

  // E: load needs in the PJM package, as projected (ghost) columns. Van Wert stacks 2028 and 2031.
  const col = (v, mwBottom, mwTop, color, opacity) => {
    const h = (mwTop - mwBottom) * MW_TO_M, r = 6000;
    const geo3 = new THREE.CylinderGeometry(r, r, h, 32);
    const mat = ghostMat(); mat.color.set(color); mat.emissive.set(0x3d5866); mat.opacity = opacity;
    const m = new THREE.Mesh(geo3, mat);
    m.position.set(v.x, v.y + mwBottom * MW_TO_M + h / 2, v.z); m.renderOrder = 2;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo3, 30), new THREE.LineBasicMaterial({ color: COLORS.inputInk, transparent: true, opacity: 0.9 }));
    e.position.copy(m.position);
    g.add(m, e);
    columns.push({ objs: [m, e], y0: v.y, b: mwBottom * MW_TO_M, h });
  };
  const site = V(geoMeta.derived.site_frame_centroid, 1400);
  const lima = P('Lima', 1400), findlay = P('Findlay', 1400);
  const n28 = f.load_need_2028.value, n31 = f.load_need_2031.value;
  col(site, 0, n28, COLORS.input, 0.78);
  col(site, n28 + 15, n28 + n31, COLORS.input, 0.55);
  const [limaLo, limaHi] = String(f.lima_need.value).split(/\s*to\s*/).map(Number);
  col(lima, 0, limaLo, COLORS.input, 0.78);
  col(lima, limaLo + 15, limaHi, COLORS.input, 0.4);
  col(findlay, 0, f.findlay_need.value, COLORS.input, 0.78);
  anchors.loads = site.clone().setY(1400 + (n28 + n31) * MW_TO_M);

  // Δ: the combined package, a pale orange slab under the three load centers (projected; status scoping).
  // Its outline is a hull around the three needs, not a service territory.
  const hullPts = [site, lima, findlay];
  const c = hullPts.reduce((a, v) => a.add(v), new THREE.Vector3()).multiplyScalar(1 / 3);
  const shape = new THREE.Shape();
  const pad = 26000;
  // rounded hull: convex hull of a circle of radius pad around each load center
  const cloud = [];
  for (const v of hullPts) for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2; cloud.push([v.x + Math.cos(a) * pad, v.z + Math.sin(a) * pad]); }
  const hull = convexHull(cloud);
  hull.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 500, bevelEnabled: false });
  slabGeo.rotateX(-Math.PI / 2);
  const slab = new THREE.Mesh(slabGeo, new THREE.MeshLambertMaterial({ color: COLORS.burden, transparent: true, opacity: 0.3, depthWrite: false }));
  slab.position.y = 1650; slab.renderOrder = 1;
  commons.add(slab);
  flowLine(commons, [...hull, hull[0]].map(([x, z]) => new THREE.Vector3(x, 2200, z)), COLORS.burden, { width: 2.2, halo: false });
  const front = hull.reduce((m, q) => (q[1] > m[1] ? q : m));
  anchors.package = new THREE.Vector3(front[0], 2200, front[1]);
  // East Lima to Sorenson rebuild: in the package, route not in the case file. Shown only as a note at Lima.

  // W: basin, unconfirmed. Dashed: Van Wert -> Defiance (Auglaize meets the Maumee) -> Toledo -> Lake Erie.
  const basinPts = [site.clone().setY(1800), P('Defiance', 1800), P('Toledo', 1800), V([-83.25, 41.78], 400)];
  const curve = new THREE.CatmullRomCurve3(basinPts).getPoints(60);
  flowLine(commons, curve, BASIN, { width: 3.6, dashSize: 9000, gapSize: 6000, halo: false });
  arrowHead(commons, curve[curve.length - 1], curve[curve.length - 1].clone().sub(curve[curve.length - 4]), 14000, BASIN);
  anchors.basin = curve[34];

  // C: airshed, NW Ohio; carbon not disclosed. Dashed orange ring, schematic radius.
  const air = site.clone().lerp(lima, 0.5);
  const airPts = [];
  for (let k = 0; k <= 96; k++) { const a = (k / 96) * Math.PI * 2; airPts.push(new THREE.Vector3(air.x + Math.cos(a) * 82000, 2600, air.z + Math.sin(a) * 62000)); }
  flowLine(commons, airPts, COLORS.burden, { width: 2, dashSize: 7000, gapSize: 6000, halo: false });
  anchors.airshed = airPts[60];
  anchors.whopays = c.clone().setY(2200);

  const places = [
    { key: 'vanwert', a: site.clone().setY(1400), dx: -58, dy: 10, cls: 'big' },
    { key: 'lima', a: lima.clone(), dx: 30, dy: 18, cls: 'big' },
    { key: 'findlay', a: findlay.clone(), dx: 36, dy: 6, cls: 'big' },
    { key: 'toledo', a: P('Toledo', 2300), dy: -14 },
    { key: 'fw', a: P('Fort Wayne', 2300), dy: -14 },
    { key: 'columbus', a: P('Columbus', 2300), dy: -14 },
    { key: 'cleveland', a: P('Cleveland', 2300), dy: -14 },
    { key: 'cincinnati', a: P('Cincinnati', 2300), dy: -14 },
    { key: 'dayton', a: P('Dayton', 2300), dy: -14 },
    { key: 'indianapolis', a: P('Indianapolis', 2300), dy: -14 },
    { key: 'erie', a: V([-81.6, 42.15], 200), cls: 'water' },
    { key: 'michigan', a: V([-87.1, 43.1], 200), cls: 'water' },
    { key: 'ohio', a: V([-81.9, 39.75], 1500), cls: 'dim' },
    { key: 'indiana', a: V([-86.6, 39.25], 250), cls: 'dim' },
    { key: 'michiganState', a: V([-84.6, 42.6], 250), cls: 'dim' },
    { key: 'ontario', a: V([-81.0, 43.3], 50), cls: 'dim' },
  ];

  // scroll state: commons from 0 to 1 (columns grow from the ground in sequence)
  const update = (st) => {
    const k = st.commons ?? 0;
    commons.visible = k > 0.5;
    columns.forEach((c, i) => {
      const kk = Math.max(0.001, Math.min(1, k * 1.6 - i * 0.12));
      for (const o of c.objs) { o.scale.y = kk; o.position.y = c.y0 + c.b * kk + (c.h * kk) / 2; o.visible = k > 0.02; }
    });
  };

  return {
    group: g, anchors, update, denom: 1000000, w: W, d: D, places, topColor: COLORS.water,
    scaleBar: { length: 100000, label: { first: '20', last: '100 km' } },
    refs: ['census-cb', 'natural-earth', 'osm-lakes'],
  };
}

function convexHull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
