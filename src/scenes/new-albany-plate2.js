// Plate 2, MCMR edge, Meta Prometheus (New Albany), 1:150,000. A map with relief: terrain from USGS
// 3DEP 1 arc-second elevation (1 km cells, height exaggerated VE times), city footprints (TIGER 2025)
// raised for legibility, county lines (us-atlas, Census cartographic boundaries), interstates (TIGER 2025).
import * as THREE from 'three';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, lineLayer, ribbonMesh, centroidOf } from '../lib/geo3d.js';
import { terrainModel } from '../lib/terrain.js';
import { COLORS, flowLine, flag } from '../lib/parts.js';

export const VE = 10;   // vertical exaggeration of the terrain, printed on the plate

export async function buildPlate2({ data }) {
  const [geo, dem] = await Promise.all([loadJSON('./cases/new-albany/geo/plate2.json'), loadJSON('./cases/new-albany/geo/plate2-terrain.json')]);
  const proj = makeProjection('tm', geo.center);
  const W = 140000, D = 98000;
  const g = new THREE.Group();
  const anchors = {};
  const { terrain, skirt, hAt } = terrainModel(dem, W, D, VE);
  g.add(terrain, skirt);
  const V = (ll, y = 0) => { const [x, z] = proj(ll); return new THREE.Vector3(x, y + hAt(x, z), z); };
  const onGround = (v, y) => v.clone().setY(y + hAt(v.x, v.z));

  g.add(lineLayer([geo.counties], proj, { color: 0x9a9a9d, width: 1, y: 60, yAt: hAt, step: 800 }));
  g.add(ribbonMesh(geo.roads.features, proj, { color: COLORS.roadMajor, width: 420, y: 60, yAt: hAt, step: 800 }));
  const VOTED = ['Sunbury', 'Pataskala', 'Granville'];
  const key = (f) => ['Columbus', 'New Albany'].includes(f.properties.name);
  g.add(polygonMesh(geo.places.features, proj, { color: COLORS.urban, extrude: 500, castShadow: true, filter: (f) => !key(f), yAt: hAt }));
  g.add(polygonMesh(geo.places.features, proj, { color: 0xa9a9a6, extrude: 900, castShadow: true, filter: key, yAt: hAt }));

  // the node: Meta's mapped sites, as one raised white block so it reads at this scale
  const site = V(geo.siteCentroid, 0);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1900, 1500, 3400), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  box.position.set(site.x, site.y + 750, site.z);
  box.castShadow = true;
  g.add(box);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: COLORS.compute }));
  edge.position.copy(box.position);
  g.add(edge);
  anchors.site = site.clone().setY(site.y + 1500);

  // distance to the Columbus city centroid (computed from TIGER and OSM), a dimension line
  const colF = geo.places.features.find((f) => f.properties.name === 'Columbus');
  const col = centroidOf(colF, proj);
  const drape = (a, b, y, n = 60) => Array.from({ length: n + 1 }, (_, k) => onGround(a.clone().lerp(b, k / n), y));
  flowLine(g, drape(site, col, 1600), COLORS.compute, { width: 1.2, halo: false, dashSize: 900, gapSize: 600 });
  anchors.columbus = onGround(col, 900);

  // P: the towns that voted bans on November 3, 2026 (unofficial results): solid flags, documented
  for (const n of VOTED) {
    const f = geo.places.features.find((p) => p.properties.name === n);
    if (!f) continue;
    anchors[n.toLowerCase()] = flag(g, onGround(centroidOf(f, proj), 900), { h: 5200, w: 2600, fh: 1500 }).top;
  }

  const placeAt = (n) => { const f = geo.places.features.find((p) => p.properties.name === n); return f ? onGround(centroidOf(f, proj), 900) : null; };
  const places = [
    { key: 'columbus', a: onGround(col, 900), cls: 'big', dy: 24 },
    { key: 'newalbany', home: true, a: onGround(site, 1500), dx: 40, dy: -18 },
    { fact: 'dist_columbus', a: onGround(site.clone().lerp(col, 0.5), 1600), dy: -12, fixed: true, cls: 'chip' },
    ...VOTED.map((n) => ({ key: n.toLowerCase(), a: placeAt(n), dy: 18 })),
    { key: 'newark', a: placeAt('Newark'), cls: 'dim', dy: 14 },
    { key: 'delaware', a: placeAt('Delaware'), cls: 'dim', dy: 14 },
  ].filter((p) => p.a);

  const barY = Math.max(...Array.from({ length: 41 }, (_, k) => hAt(-W / 2 + W * 0.03 + k * 500, D / 2 - D * 0.025))) + 120;
  return {
    group: g, anchors, denom: 150000, w: W, d: D, places, topColor: COLORS.ground,
    scaleBar: { length: 20000, label: { first: '4', last: '20 km' }, y: barY },
    relief: { ve: VE, min: dem.min, max: dem.max },
    refs: ['census-tiger', 'census-cb', 'usgs-3dep', 'osm'],
  };
}
