// Plate 2, MCMR edge, 1:150,000. A map with relief: terrain from USGS 3DEP 1 arc-second elevation
// (1 km cells, height exaggerated VE times), city footprints (TIGER 2025) raised for legibility,
// county and state lines (us-atlas, Census cartographic boundaries), primary roads (TIGER 2025).
import * as THREE from 'three';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, lineLayer, ribbonMesh, centroidOf } from '../lib/geo3d.js';
import { COLORS, flowLine } from '../lib/parts.js';

export const VE = 20;   // vertical exaggeration of the terrain, printed on the plate

export async function buildPlate2({ data, geoMeta }) {
  const [geo, lines, dem] = await Promise.all([loadJSON('./data/geo/plate2.json'), loadJSON('./data/geo/plate2-lines.json'), loadJSON('./data/geo/plate2-terrain.json')]);
  const proj = makeProjection('tm', [-84.65, 40.90]);
  const W = 140000, D = 98000;
  const g = new THREE.Group();
  const anchors = {};

  // ---------- terrain: 1 km grid of mean elevations, heights above the plate's lowest cell ----------
  const { nx, nz, step, min } = dem;
  const elev = (i, j) => dem.z[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  const hAt = (x, z) => {
    const fi = (x + W / 2) / step, fj = (z + D / 2) / step;
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const e = elev(i, j) * (1 - u) * (1 - v) + elev(i + 1, j) * u * (1 - v) + elev(i, j + 1) * (1 - u) * v + elev(i + 1, j + 1) * u * v;
    return (e - min) * VE;
  };
  const tg = new THREE.PlaneGeometry(W, D, nx - 1, nz - 1);
  tg.rotateX(-Math.PI / 2);   // rows now run from -D/2 (back) to +D/2 (front), as in the grid
  const tp = tg.attributes.position;
  for (let k = 0; k < tp.count; k++) tp.setY(k, hAt(tp.getX(k), tp.getZ(k)));
  tg.computeVertexNormals();
  // hillshade baked into vertex colors (light from the north-west, the cartographic convention),
  // so the relief reads under the scene's soft frontal light
  const L = new THREE.Vector3(-1, 1.1, -1).normalize(), flat = L.y, nrm = tg.attributes.normal, base = new THREE.Color(COLORS.ground);
  const col = new Float32Array(tp.count * 3);
  for (let k = 0; k < tp.count; k++) {
    const d = nrm.getX(k) * L.x + nrm.getY(k) * L.y + nrm.getZ(k) * L.z;
    const f = Math.max(0.8, Math.min(1.08, 1 + 2.2 * (d - flat)));
    col[k * 3] = base.r * f; col[k * 3 + 1] = base.g * f; col[k * 3 + 2] = base.b * f;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.receiveShadow = true;
  g.add(terrain);
  // skirts: the cut faces of the relief down to the plinth top
  const skirt = [];
  const skirtEdge = (pts) => { for (let k = 0; k < pts.length - 1; k++) { const [a, b] = [pts[k], pts[k + 1]]; const ha = hAt(a[0], a[1]), hb = hAt(b[0], b[1]); skirt.push(a[0], 0, a[1], b[0], 0, b[1], b[0], hb, b[1], a[0], 0, a[1], b[0], hb, b[1], a[0], ha, a[1]); } };
  const run = (n, f) => Array.from({ length: n + 1 }, (_, k) => f(k / n));
  skirtEdge(run(nx * 2, (t) => [-W / 2 + t * W, D / 2]));
  skirtEdge(run(nx * 2, (t) => [W / 2 - t * W, -D / 2]));
  skirtEdge(run(nz * 2, (t) => [-W / 2, -D / 2 + t * D]));
  skirtEdge(run(nz * 2, (t) => [W / 2, D / 2 - t * D]));
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(skirt, 3));
  sg.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x8e8e8b, side: THREE.DoubleSide }));
  skirtMesh.userData.noClip = true;   // it lies on the clip planes, so clipping would speckle it
  g.add(skirtMesh);

  const V = (ll, y = 0) => { const [x, z] = proj(ll); return new THREE.Vector3(x, y + hAt(x, z), z); };
  const onGround = (v, y) => v.clone().setY(y + hAt(v.x, v.z));

  // county and state lines, cut from us-atlas by scripts/build-geo-lines.mjs
  const { counties, states } = lines;
  g.add(lineLayer([counties], proj, { color: 0x9a9a9d, width: 1, y: 60, yAt: hAt, step: 800 }));
  g.add(lineLayer([states], proj, { color: 0x3a3a3c, width: 2.2, y: 80, yAt: hAt, step: 800 }));

  g.add(ribbonMesh(geo.roads.features, proj, { color: COLORS.roadMajor, width: 420, y: 60, yAt: hAt, step: 800 }));
  const key = (f) => ['Fort Wayne', 'Lima', 'Van Wert'].includes(f.properties.name);
  g.add(polygonMesh(geo.places.features, proj, { color: COLORS.urban, extrude: 500, castShadow: true, filter: (f) => !key(f), yAt: hAt }));
  g.add(polygonMesh(geo.places.features, proj, { color: 0xa9a9a6, extrude: 900, castShadow: true, filter: key, yAt: hAt }));

  // the site: its frame, raised and white, so the node reads at this scale
  const siteF = { type: 'Feature', geometry: { type: 'Point', coordinates: geo.siteCentroid } };
  const site = V(geo.siteCentroid, 0);
  const box = new THREE.Mesh(new THREE.BoxGeometry(2200, 1500, 3300), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  box.position.set(site.x, site.y + 750, site.z);
  box.castShadow = true;
  g.add(box);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: COLORS.compute }));
  edge.position.copy(box.position);
  g.add(edge);
  anchors.site = site.clone().setY(site.y + 1500);

  const fw = centroidOf(geo.places.features.find((f) => f.properties.name === 'Fort Wayne'), proj);
  const lima = centroidOf(geo.places.features.find((f) => f.properties.name === 'Lima'), proj);
  // dimension lines (straight-line distances computed from TIGER), held a fixed height above the ground
  const drape = (a, b, y, n = 60) => Array.from({ length: n + 1 }, (_, k) => onGround(a.clone().lerp(b, k / n), y));
  for (const c of [fw, lima]) flowLine(g, drape(site, c, 1600), COLORS.compute, { width: 1.2, halo: false, dashSize: 900, gapSize: 600 });
  anchors.fw = onGround(fw, 900);
  anchors.lima = onGround(lima, 900);

  // 345 kV ties at Maddox Creek: existence documented by AEP, routes not mapped -> dashed, offset from the dimension lines
  const off = (a, b, k) => { const m = a.clone().lerp(b, 0.5); const n = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(k); return m.add(n); };
  const curve = (a, b, k) => new THREE.QuadraticBezierCurve3(a, off(a, b, k), b).getPoints(40).map((v) => onGround(v, 250));
  const tieFW = curve(site, fw, 9000), tieLima = curve(site, lima, -7000);
  flowLine(g, tieFW, COLORS.inputInk, { width: 4.5, dashSize: 1200, gapSize: 700 });
  flowLine(g, tieLima, COLORS.inputInk, { width: 4.5, dashSize: 1200, gapSize: 700 });
  anchors.ties = tieLima[18];
  anchors.node = onGround(site, 1500);

  const places = [
    { key: 'fw', a: onGround(fw, 900), cls: 'big', dy: -26 },
    { key: 'lima', a: onGround(lima, 900), cls: 'big', dy: -22 },
    { key: 'vanwert', home: true, a: V([-84.585, 40.862], 900), cls: '', dy: 20 },
    { fact: 'dist_fort_wayne', a: onGround(site.clone().lerp(fw, 0.5), 1600), dy: -12, fixed: true, cls: 'chip' },
    { fact: 'dist_lima', a: onGround(site.clone().lerp(lima, 0.5), 1600), dy: -12, fixed: true, cls: 'chip' },
    { key: 'indiana', a: V([-85.30, 40.62], 60), cls: 'dim' },
    { key: 'ohio', a: V([-84.70, 40.55], 60), cls: 'dim' },
  ];

  // the scale bar sits just above the highest ground under it
  const barY = Math.max(...Array.from({ length: 41 }, (_, k) => hAt(-W / 2 + W * 0.03 + k * 500, D / 2 - D * 0.025))) + 120;

  return {
    group: g, anchors, denom: 150000, w: W, d: D, places, topColor: COLORS.ground,
    scaleBar: { length: 20000, label: { first: '4', last: '20 km' }, y: barY },
    relief: { ve: VE, min: dem.min, max: dem.max },
    refs: ['census-tiger', 'census-cb', 'usgs-3dep'],
  };
}
