// Plate 1, Locale, 1:20,000. Measured drawing from Census TIGER/Line 2025.
// Legal boundaries in TIGER are as of January 1, 2025, before the May 2026 annexation.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, lineLayer, ribbonMesh, pointOn, centroidOf } from '../lib/geo3d.js';
import { COLORS, ring, flowLine, arrowHead, flag } from '../lib/parts.js';

const ACRE_M2 = 4046.8564224;

export async function buildPlate1({ data, geoMeta }) {
  const F = data.facts;
  const geo = await loadJSON('./data/geo/plate1.json');
  const proj = makeProjection('tm', [-84.585, 40.874]);
  const W = 18500, D = 16500;
  const g = new THREE.Group();
  const anchors = {};
  // layers the scroll turns on by step: fiscal (who captures R, step 6), contest (S and P, step 7).
  // The still frame shows both.
  const fiscal = new THREE.Group(), contest = new THREE.Group();
  g.add(fiscal, contest);
  const V = (ll, y = 0) => { const [x, z] = proj(ll); return new THREE.Vector3(x, y, z); };

  // school districts: R is set to land in Lincolnview (gold tint), measured outlines
  const isLV = (f) => f.properties.name.startsWith('Lincolnview');
  fiscal.add(polygonMesh(geo.schools.features, proj, { color: COLORS.money, opacity: 0.28, y: 2, filter: isLV }));
  fiscal.add(lineLayer(geo.schools.features, proj, { color: 0xb58f3e, width: 2.4, y: 6, filter: isLV }));
  g.add(lineLayer(geo.schools.features, proj, { color: 0x6b6b70, width: 1.6, y: 5.5 }));
  // townships, dashed
  g.add(lineLayer(geo.townships.features, proj, { color: 0x8a8a8d, width: 1, y: 5, dashed: true, dashSize: 220, gapSize: 160 }));
  // city of Van Wert (boundary as of Jan 1, 2025)
  const city = geo.places.features.filter((f) => f.properties.name === 'Van Wert');
  g.add(polygonMesh(city, proj, { color: COLORS.urban, y: 3 }));
  g.add(lineLayer(city, proj, { color: 0x3a3a3c, width: 1.4, y: 7 }));
  // water
  g.add(polygonMesh(geo.areawater.features, proj, { color: COLORS.water, y: 8 }));
  g.add(ribbonMesh(geo.linearwater.features, proj, { color: COLORS.waterLine, width: 26, y: 7 }));
  g.add(ribbonMesh(geo.linearwater.features, proj, { color: 0x6f93a6, width: 40, y: 7.5, filter: (f) => f.properties.name === 'Town Crk' }));
  // roads (widths exaggerated for legibility at 1:20,000)
  g.add(ribbonMesh(geo.roads.features, proj, { color: COLORS.road, width: 16, y: 9, filter: (f) => f.properties.mtfcc === 'S1400' }));
  g.add(ribbonMesh(geo.roads.features, proj, { color: COLORS.roadMajor, width: 42, y: 10, filter: (f) => /^S1[12]00$/.test(f.properties.mtfcc) }));

  // the site: documented area inside its road frame, parcel lines not mapped
  g.add(polygonMesh([geo.siteFrame], proj, { color: 0xffffff, opacity: 0.75, y: 12 }));
  const fr = geo.siteFrame.geometry.coordinates[0].map((ll) => proj(ll));
  const frl = new Line2(new LineGeometry().setPositions(fr.flatMap(([x, z]) => [x, 14, z])), new LineMaterial({ color: COLORS.fence, linewidth: 2, dashed: true, dashSize: 120, gapSize: 80 }));
  frl.computeLineDistances();
  g.add(frl);
  const siteC = centroidOf(geo.siteFrame, proj);
  anchors.site = siteC.clone().setY(14);

  // 684 ac adjoining annexation: area true (dashed circle), outline and position not mapped.
  // Placed east of Mendon Rd in Ridge Twp, as reported.
  const r684 = Math.sqrt((F.annex_684.value * ACRE_M2) / Math.PI);
  const c684 = V([-84.552, 40.893]).add(new THREE.Vector3(r684 + 120, 0, 0));
  ring(g, c684.x, c684.z, r684, 15, COLORS.unknown, { width: 1.6, dashed: true, dash: 90, gap: 70 });
  anchors.annex684 = c684.clone().setY(15).add(new THREE.Vector3(r684 * 0.7, 0, -r684 * 0.7));

  // R: PILOT to Lincolnview (amount not disclosed) drawn as a dashed gold arrow into the district
  const lv = geo.schools.features.find(isLV);
  const lvPt = V([-84.505, 40.845], 20);
  flowLine(fiscal, [siteC.clone().setY(20), lvPt], COLORS.money, { width: 3.2, dashSize: 260, gapSize: 160 });
  arrowHead(fiscal, lvPt, lvPt.clone().sub(siteC.clone().setY(20)), 420, COLORS.money);
  anchors.schools = lvPt.clone();

  // the city: territory and the community fund (placement schematic: the city as a whole)
  const cityC = V([-84.5855, 40.8665], 12);
  anchors.city = cityC.clone().add(new THREE.Vector3(-420, 8, 260));

  // P, S: petition. Dashed ring in the city (placement schematic: the city as a whole)
  ring(contest, cityC.x, cityC.z, 700, 16, COLORS.compute, { width: 1.8, dashed: true, dash: 90, gap: 60 });
  anchors.petition = cityC.clone().add(new THREE.Vector3(495, 4, -495));
  // flags: decided actions fly solid, pending ones dashed (placements schematic)
  anchors.council = flag(contest, cityC.clone().setY(12), {}).top;
  anchors.hearing684 = flag(contest, c684.clone().setY(15), {}).top;
  anchors.lvvote = flag(contest, V([-84.52, 40.902], 6), { pending: true }).top;

  // reservoirs: the two large area-water polygons south of the city (TIGER, unnamed)
  anchors.reservoirs = V([-84.5762, 40.8395], 8);

  const places = [
    { key: 'vanwert', home: true, a: V([-84.600, 40.872], 12), cls: 'big' },
    { key: 'us30', a: pointOn(geo.roads.features, 'US Hwy 30', [-84.525, 40.8848], proj, 10), along: new THREE.Vector3(100, 0, 0), dy: -12 },
    { key: 'us127', a: pointOn(geo.roads.features, 'US Hwy 127', [-84.572, 40.935], proj, 10), along: new THREE.Vector3(0, 0, 100), dx: -12 },
    { key: 'towncreek', a: pointOn(geo.linearwater.features, 'Town Crk', [-84.655, 40.858], proj, 8), cls: 'dim', dy: 12 },
    { key: 'lvsd', a: V([-84.505, 40.93], 6), cls: 'dim' },
    { key: 'vwsd', a: V([-84.655, 40.815], 6), cls: 'dim' },
    ...['Pleasant', 'Ridge', 'Hoaglin', 'Union'].map((n) => {
      const f = geo.townships.features.find((t) => t.properties.name === n);
      return f && { key: `twp_${n}`, a: centroidOf(f, proj).setY(6), cls: 'dim', dy: n === 'Ridge' ? 120 : n === 'Pleasant' ? 175 : 0 };
    }),
  ].filter((p) => p && p.a);

  return {
    group: g, anchors, denom: 20000, w: W, d: D, places, layers: { fiscal, contest },
    scaleBar: { length: 2000, label: { first: '400', last: '2 km' } },
    refs: ['census-tiger'],
  };
}
