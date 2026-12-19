// Plate 1, Locale, Meta Prometheus (New Albany), 1:20,000. Measured drawing from Census TIGER/Line
// 2025 (legal boundaries as of January 1, 2025), with Meta's sites and the Intel site as mapped in
// OpenStreetMap and the plant points from the EPA Facility Registry Service. Drawn flat: the relief
// is stated in the plate's note, not modeled.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, lineLayer, ribbonMesh, pointOn, centroidOf } from '../lib/geo3d.js';
import { COLORS, ring, flowLine, arrowHead, flag, claimedTent } from '../lib/parts.js';

export async function buildPlate1({ data }) {
  const F = data.facts;
  const geo = await loadJSON('./cases/new-albany/geo/plate1.json');
  const proj = makeProjection('tm', geo.center);
  const W = 18500, D = 16500;
  const g = new THREE.Group();
  const anchors = {};
  // layers the scroll turns on by step: fiscal (who captures R, step 6), contest (S and P, step 7)
  const fiscal = new THREE.Group(), contest = new THREE.Group();
  g.add(fiscal, contest);
  const V = (ll, y = 0) => { const [x, z] = proj(ll); return new THREE.Vector3(x, y, z); };
  const ringFeature = (r) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [r] } });
  const dashedRings = (parent, rings, y, color, width, dash, gap) => {
    const segs = [];
    for (const r of rings) { const pts = r.map((ll) => proj(ll)); for (let i = 0; i < pts.length - 1; i++) segs.push(pts[i][0], y, pts[i][1], pts[i + 1][0], y, pts[i + 1][1]); }
    const l = new LineSegments2(new LineSegmentsGeometry().setPositions(segs), new LineMaterial({ color, linewidth: width, dashed: true, dashSize: dash, gapSize: gap }));
    l.computeLineDistances(); parent.add(l); return l;
  };

  // school districts: Licking Heights receives the payment on record (gold tint), measured outlines
  const isLH = (f) => f.properties.name.startsWith('Licking Heights');
  fiscal.add(polygonMesh(geo.schools.features, proj, { color: COLORS.money, opacity: 0.28, y: 2, filter: isLH }));
  fiscal.add(lineLayer(geo.schools.features, proj, { color: 0xb58f3e, width: 2.4, y: 6, filter: isLH }));
  g.add(lineLayer(geo.schools.features, proj, { color: 0x6b6b70, width: 1.6, y: 5.5 }));
  // townships, dashed
  g.add(lineLayer(geo.townships.features, proj, { color: 0x8a8a8d, width: 1, y: 5, dashed: true, dashSize: 220, gapSize: 160 }));
  // cities and villages (boundaries as of Jan 1, 2025): New Albany darker, the host
  const isNA = (f) => f.properties.name === 'New Albany';
  g.add(polygonMesh(geo.places.features, proj, { color: 0xcacac7, y: 3, filter: (f) => !isNA(f) }));
  g.add(polygonMesh(geo.places.features, proj, { color: COLORS.urban, y: 3.2, filter: isNA }));
  g.add(lineLayer(geo.places.features, proj, { color: 0x3a3a3c, width: 1.4, y: 7, filter: isNA }));
  // the city's data center revenue: its outline in gold (R)
  fiscal.add(lineLayer(geo.places.features, proj, { color: 0xb58f3e, width: 2.6, y: 7.5, filter: isNA }));
  // water
  g.add(polygonMesh(geo.areawater.features, proj, { color: COLORS.water, y: 8 }));
  g.add(ribbonMesh(geo.linearwater.features, proj, { color: COLORS.waterLine, width: 26, y: 7 }));
  g.add(ribbonMesh(geo.linearwater.features, proj, { color: 0x6f93a6, width: 40, y: 7.5, filter: (f) => f.properties.name === 'Blacklick Crk' }));
  // roads (widths exaggerated for legibility at 1:20,000)
  g.add(ribbonMesh(geo.roads.features, proj, { color: COLORS.road, width: 16, y: 9, filter: (f) => f.properties.mtfcc === 'S1400' }));
  g.add(ribbonMesh(geo.roads.features, proj, { color: COLORS.roadMajor, width: 42, y: 10, filter: (f) => /^S1[12]00$/.test(f.properties.mtfcc) }));

  // the Intel site as mapped in OSM: a pale outline, for the Green Chapel substation built for it
  const intel = geo.areas.find((a) => a.operator === 'Intel');
  if (intel) {
    g.add(polygonMesh([ringFeature(intel.ring)], proj, { color: 0xdcdbd7, y: 11 }));
    dashedRings(g, [intel.ring], 13, 0x6b6b70, 1.2, 90, 60);
    anchors.intel = centroidOf(ringFeature(intel.ring), proj).setY(12);
  }

  // Meta's sites as mapped in OSM (not parcels): white, with the dashed frame
  const metaF = geo.metaSites.map((s) => ringFeature(s.ring));
  g.add(polygonMesh(metaF, proj, { color: 0xffffff, opacity: 0.8, y: 12 }));
  dashedRings(g, geo.metaSites.map((s) => s.ring), 14, COLORS.fence, 2, 120, 80);
  const site = centroidOf({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: geo.metaSites.map((s) => [s.ring]) } }, proj).setY(14);
  anchors.site = site.clone();

  // the plants: EPA registry points. Socrates South (Plato South) and Socrates North (Plato North)
  const pt = (key) => V(geo.frs.find((p) => p.key === key).lonlat);
  const south = pt('platoSouth'), north = pt('platoNorth');
  const plant = (v) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(260, 60, 260), new THREE.MeshLambertMaterial({ color: 0xe9e8e4 }));
    m.position.set(v.x, 30, v.z); m.castShadow = true; g.add(m);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(14, 16, 160, 10), new THREE.MeshLambertMaterial({ color: 0xd2d1cc }));
      s.position.set(v.x - 90 + i * 60, 80, v.z - 60); s.castShadow = true; g.add(s);
    }
  };
  plant(south); plant(north);
  anchors.south = south.clone().setY(120);
  anchors.north = north.clone().setY(120);

  // the northern tents (16 to 27, Epoch numbering): count from Epoch, positions not mapped. Drawn as
  // claimed tents in a dashed ring beside Socrates North; the placement is SCHEMATIC.
  {
    const c = north.clone().add(new THREE.Vector3(-900, 0, -250));
    const n = F.tents_north.value, cols = 6;
    for (let i = 0; i < n; i++) {
      const x = c.x + ((i % cols) - (cols - 1) / 2) * 120, z = c.z + (Math.floor(i / cols) - 0.5) * 520;
      claimedTent(g, 380, 46, 30, x, z, 12);
    }
    ring(g, c.x, c.z, 820, 16, COLORS.unknown, { width: 1.6, dashed: true, dash: 90, gap: 70 });
    anchors.tentsNorth = c.clone().setY(40).add(new THREE.Vector3(-560, 0, -560));
  }

  // E: Green Chapel substation (OSM), temporary service to the northern tents. Route not mapped: dashed
  const gcS = geo.substations.find((s) => /Green Chapel/.test(s.name));
  if (gcS) {
    const gc = V(gcS.c, 20);
    const sq = new THREE.Mesh(new THREE.BoxGeometry(220, 30, 220), new THREE.MeshLambertMaterial({ color: 0xbdbcb8 }));
    sq.position.set(gc.x, 15, gc.z); g.add(sq);
    const to = north.clone().add(new THREE.Vector3(-900, 30, -250));
    flowLine(g, new THREE.QuadraticBezierCurve3(gc.clone().setY(40), gc.clone().lerp(to, 0.5).setY(260), to).getPoints(30), COLORS.inputInk, { width: 3.6, dashSize: 160, gapSize: 110 });
    anchors.greenChapel = gc.clone().setY(40);
  }

  // R: the payment to Licking Heights, a gold arrow into the district (the district's place is measured;
  // the arrow's route is SCHEMATIC)
  const lh = geo.schools.features.find(isLH);
  if (lh) {
    const lhPt = centroidOf(lh, proj).setY(20);
    const target = lhPt.clone().lerp(site, 0.15).setY(20);
    flowLine(fiscal, [site.clone().setY(20), target], COLORS.money, { width: 3.2, dashSize: 260, gapSize: 160 });
    arrowHead(fiscal, target, target.clone().sub(site.clone().setY(20)), 420, COLORS.money);
    anchors.schools = target.clone();
  }
  const naF = geo.places.features.find(isNA);
  const naC = naF ? centroidOf(naF, proj) : site.clone();
  anchors.city = naC.clone().setY(12);

  // P: the OPSB local hearing on a fourth gas plant (October 6, 2026, documented) in Jersey Township,
  // where Neo is proposed; Neo's site is not mapped, so the flag stands at the township as a whole.
  const jersey = geo.townships.features.find((t) => t.properties.name === 'Jersey');
  const jC = jersey ? centroidOf(jersey, proj) : site.clone();
  anchors.hearing = flag(contest, jC.clone().setY(12), {}).top;
  // council votes on Meta's agreements are not in the case file: a dashed flag at the city
  anchors.council = flag(contest, naC.clone().setY(12), { pending: true }).top;

  const places = [
    { key: 'newalbany', home: true, a: naC.clone().setY(12), cls: 'big', dy: 24 },
    { key: 'sr161', a: pointOn(geo.roads.features, 'State Rte 161', [-82.80, 40.087], proj, 10), along: new THREE.Vector3(100, 0, 0), dy: -12 },
    { key: 'blacklick', a: pointOn(geo.linearwater.features, 'Blacklick Crk', [-82.77, 40.03], proj, 8), cls: 'dim', dy: 12 },
    { key: 'intel', a: anchors.intel?.clone(), cls: 'dim' },
    ...['Johnstown', 'Columbus'].map((n) => {
      const f = geo.places.features.find((p) => p.properties.name === n);
      return f && { key: n.toLowerCase(), a: centroidOf(f, proj).setY(6), cls: 'dim' };
    }),
    ...['Jersey', 'Plain', 'Monroe', 'Harrison', 'St. Albans'].map((n) => {
      const f = geo.townships.features.find((t) => t.properties.name === n);
      return f && { key: `twp_${n.replace(/\W/g, '')}`, a: centroidOf(f, proj).setY(6), cls: 'dim' };
    }),
    ...[['Licking Heights', 'lhsd'], ['New Albany-Plain', 'napsd'], ['Johnstown-Monroe', 'jmsd']].map(([n, key]) => {
      const f = geo.schools.features.find((s) => s.properties.name.startsWith(n));
      return f && { key, a: centroidOf(f, proj).setY(6), cls: 'dim', dy: 16 };
    }),
  ].filter((p) => p && p.a && Math.abs(p.a.x) < W / 2 && Math.abs(p.a.z) < D / 2);

  return {
    group: g, anchors, denom: 20000, w: W, d: D, places, layers: { fiscal, contest },
    scaleBar: { length: 2000, label: { first: '400', last: '2 km' } },
    refs: ['census-tiger', 'osm', 'epa-frs'],
  };
}
