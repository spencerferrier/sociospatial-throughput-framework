// Plate 0, Node n, QTS Van Wert, scale model at 1:2,000. Built in real meters.
// Roads, creeks and ponds: Census TIGER/Line 2025 (measured). Parcel lines are not mapped,
// so the site is shown inside its documented road frame. Buildings, substations and ponds are
// traced from the site plan rendering. Everything marked SCHEMATIC is a placement or size choice.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, ribbonMesh, pointOn, mulberry32 } from '../lib/geo3d.js';
import { COLORS, ghostBox, ghostMat, dashedBox, flowLine, trees, flat, arrowHead } from '../lib/parts.js';

const ACRE_M2 = 4046.8564224, FT_M = 0.3048;
const ROAD_W = { S1100: 13, S1200: 13, S1400: 8, S1630: 7, S1640: 7 };

function inside([x, z], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export async function buildPlate0({ data, geoMeta }) {
  const F = data.facts;
  const geo = await loadJSON('./data/geo/plate0.json');
  const ringLL = geo.siteFrame.geometry.coordinates[0];
  const lons = ringLL.map((p) => p[0]), lats = ringLL.map((p) => p[1]);
  const center = [(Math.min(...lons) + Math.max(...lons)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
  const proj = makeProjection('tm', center);
  const P = (lon, lat) => proj([lon, lat]);
  const W = 3300, D = 3600;
  const g = new THREE.Group();
  const anchors = {};
  const rand = mulberry32(902);
  // Named parts, so the scroll can show them step by step. The still frame shows them all.
  const sub = () => { const x = new THREE.Group(); g.add(x); return x; };
  const parts = { halls: [], sub: sub(), power: sub(), water: sub(), unknowns: sub(), compute: sub(), cooling: sub() };

  // ---------- measured layers (TIGER 2025) ----------
  g.add(polygonMesh(geo.areawater.features, proj, { color: COLORS.water, y: 0.5 }));
  g.add(ribbonMesh(geo.linearwater.features, proj, { color: COLORS.waterLine, width: 5, y: 0.45 }));
  for (const [code, w] of Object.entries(ROAD_W)) {
    g.add(ribbonMesh(geo.roads.features, proj, { color: code <= 'S1200' ? COLORS.roadMajor : COLORS.road, width: w, y: 0.6 + (code <= 'S1200' ? 0.1 : 0), filter: (f) => f.properties.mtfcc === code }));
  }

  // ---------- site road frame (documented roads; parcel lines not mapped) ----------
  const ring = ringLL.map((ll) => proj(ll));
  const frameLine = new Line2(
    new LineGeometry().setPositions(ring.flatMap(([x, z]) => [x, 4, z])),
    new LineMaterial({ color: COLORS.fence, linewidth: 2.2, dashed: true, dashSize: 34, gapSize: 20 })
  );
  frameLine.computeLineDistances();
  g.add(frameLine);
  parts.frame = frameLine;
  anchors.boundary = new THREE.Vector3(P(-84.55262, 40.9028)[0], 4, P(-84.55262, 40.9028)[1]);

  // reference positions from the measured roads
  const stripeX = P(-84.56234, 40.8938)[0];
  const us30Z = P(-84.5690, 40.88533)[1];
  const roadLabel = (name, target, along, key, dx = 0, dy = 0) => {
    const a = pointOn(geo.roads.features, name, target, proj, 1);
    return a ? { key, a, along, dx, dy } : null;
  };

  // ---------- the site plan (rendering supplied by the author, publisher to confirm) ----------
  // Traced from the oblique rendering onto the measured roads by a homography fitted to the
  // west road, US 30 and Mendon Rd. Local plan meters: x east of the west road, y north of US 30.
  // Traced positions are approximate (tens of meters). Heights are not in the plan, so SCHEMATIC.
  const KX = 111320 * Math.cos((40.9 * Math.PI) / 180), KY = 110950;
  const L = (x, y) => P(-84.5724 + x / KX, 40.8855 + y / KY);
  const V3 = (x, y, h = 0) => { const [X, Z] = L(x, y); return new THREE.Vector3(X, h, Z); };
  const rect = (x0, x1, y0, y1) => { const [ax, az] = L(x0, y0), [bx, bz] = L(x1, y1); return { x: (ax + bx) / 2, z: (az + bz) / 2, w: Math.abs(bx - ax), d: Math.abs(bz - az) }; };
  const polyFlat = (parent, pts, color, opacity, y) => {
    const shape = new THREE.Shape(pts.map(([x, yy]) => { const [X, Z] = L(x, yy); return new THREE.Vector2(X, -Z); }));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; parent.add(m); return m;
  };
  const outline = (parent, pts, color, { width = 1.4, dash = 14, gap = 10, y = 2 } = {}) => {
    const l = new Line2(new LineGeometry().setPositions([...pts, pts[0]].flatMap(([x, yy]) => { const [X, Z] = L(x, yy); return [X, y, Z]; })),
      new LineMaterial({ color, linewidth: width, dashed: true, dashSize: dash, gapSize: gap }));
    l.computeLineDistances(); parent.add(l); return l;
  };
  parts.plan = sub();

  // ---------- excavation: 220 ac reported, documented -> solid. Drawn under Phase 1 of the plan (placement inferred) ----------
  const exR = rect(890, 1670, 0, 0);
  const exW = exR.w, exD = (F.excavation_area.value * ACRE_M2) / exW;
  const exTop = L(0, 1931)[1];
  parts.excavation = flat(g, exW, exD, COLORS.graded, exR.x, exTop + exD / 2, 0.9);
  anchors.grading = new THREE.Vector3(exR.x - exW * 0.3, 1, exTop + exD * 0.08);

  // ---------- stormwater ponds and green areas in the plan (projected -> pale) ----------
  const pondC = COLORS.water, greenC = 0xb9c2a8;
  [[[-820, 985], [-110, 1760], [-70, 1200], [-90, 950]],
   [[230, 1860], [640, 2250], [880, 2050], [880, 1900]],
   [[1400, 950], [1640, 950], [1640, 1140], [1400, 1140]]].forEach((pp) => { polyFlat(parts.plan, pp, pondC, 0.6, 1.1); outline(parts.plan, pp, COLORS.ghostEdge, { width: 1 }); });
  [[[480, 1000], [860, 1000], [860, 1220], [480, 1220]],
   [[965, 60], [1625, 60], [1625, 150], [965, 150]],
   [[105, 45], [835, 45], [835, 135], [105, 135]]].forEach((pp) => polyFlat(parts.plan, pp, greenC, 0.55, 1.05));

  // ---------- Phase 1 outline from the plan (dashed) ----------
  const ph1 = [[900, 940], [1665, 940], [1665, 1900], [900, 1900]];
  outline(parts.plan, ph1, COLORS.boundary, { width: 1.8, dash: 26, gap: 16, y: 3 });
  anchors.phase1 = V3(900, 1900, 3);

  // ---------- seven buildings: count claimed (QTS), footprints traced from the plan, not yet built -> projected ghosts ----------
  // Order: Phase 1 first (rises first in the scroll), then future development.
  const HALL_H = 24; // SCHEMATIC height
  const BLD = [[925, 1625, 1290, 1530], [925, 1625, 1610, 1850],
    [965, 1625, 630, 910], [965, 1625, 270, 550], [40, 820, 590, 920], [40, 820, 190, 510], [60, 420, 1150, 1420]];
  const blds = BLD.slice(0, F.buildings_planned.value).map(([x0, x1, y0, y1]) => rect(x0, x1, y0, y1));
  blds.forEach((r) => parts.halls.push(ghostBox(g, r.w, HALL_H, r.d, r.x, 1, r.z)));
  const P1 = blds[0], P1N = blds[1];
  anchors.buildings = new THREE.Vector3(P1N.x + P1N.w / 2 - 40, HALL_H, P1N.z);

  // ---------- unknowns: the plan draws equipment rows along each hall (cooling or generators). Contents not disclosed ----------
  for (const r of blds) for (const side of [-1, 1]) dashedBox(parts.unknowns, r.w - 30, 6, 22, r.x, 1, r.z + side * (r.d / 2 + 16));
  anchors.heat = new THREE.Vector3(P1.x + P1.w / 2 - 20, 6, P1.z - P1.d / 2 - 16);

  // ---------- substations in the plan: four on site, and AEP infrastructure off Stripe Rd (projected) ----------
  for (const [x0, x1, y0, y1] of [[1010, 1190, 1010, 1150], [1220, 1400, 1010, 1150], [30, 230, 1500, 1700], [260, 460, 1500, 1700]]) {
    const r = rect(x0, x1, y0, y1);
    ghostBox(parts.sub, r.w, 2, r.d, r.x, 0.5, r.z);
    for (let i = 0; i < 3; i++) ghostBox(parts.sub, 18, 9, 14, r.x - r.w / 3 + (i * r.w) / 3, 2.5, r.z);
  }
  // AEP infrastructure: likely the Norse 345 kV station "off Stripe Rd". Just northwest of US 224 in the plan
  const SUB = rect(465, 765, 2347, 2547);
  ghostBox(parts.sub, SUB.w, 2, SUB.d, SUB.x, 0.5, SUB.z);
  for (let i = 0; i < 3; i++) ghostBox(parts.sub, 26, 12, 18, SUB.x - 80 + i * 80, 2.5, SUB.z + 40);
  for (let i = 0; i < 4; i++) ghostBox(parts.sub, 3, 22, 3, SUB.x - 90 + i * 60, 2.5, SUB.z - 45);
  ghostBox(parts.sub, 190, 2.5, 3, SUB.x, 23, SUB.z - 45);
  anchors.substation = new THREE.Vector3(SUB.x, 20, SUB.z);

  // ---------- 345 kV line from Maddox Creek (projected). Height from AEP; SCHEMATIC route from the back edge ----------
  const poleH = F.line_structure_height.value * FT_M;
  const a0 = new THREE.Vector3(SUB.x + 620, poleH, -D / 2 + 10), a1 = new THREE.Vector3(SUB.x + 20, poleH, SUB.z - 70);
  const poles = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 4, x = a0.x + (a1.x - a0.x) * t, z = a0.z + (a1.z - a0.z) * t;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, poleH, 8), ghostMat());
    pole.position.set(x, poleH / 2, z);
    pole.renderOrder = 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(22, 1.6, 1.6), ghostMat());
    arm.position.set(x, poleH - 3, z);
    arm.lookAt(x + (a1.z - a0.z), poleH - 3, z - (a1.x - a0.x));
    parts.sub.add(pole, arm);
    poles.push(new THREE.Vector3(x, poleH - 3, z));
  }
  const ePts = [];
  for (let i = 0; i < poles.length - 1; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, a = poles[i], b = poles[i + 1];
    ePts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y - Math.sin(Math.PI * t) * 7, a.z + (b.z - a.z) * t));
  }
  ePts.push(poles[4].clone(), new THREE.Vector3(SUB.x, 24, SUB.z - 45));
  parts.eLine = flowLine(parts.power, ePts, COLORS.input, { width: 4, dashSize: 18, gapSize: 10 });
  // feed: AEP station -> Phase 1 substations -> first hall. SCHEMATIC route along the Stripe Rd corridor
  parts.eFeed = flowLine(parts.power, [V3(700, 2300, 3), V3(880, 2150, 3), V3(880, 1080, 3), V3(1010, 1080, 3), V3(1100, 1150, 3), V3(1100, 1290, 3)],
    COLORS.input, { width: 4, dashSize: 18, gapSize: 10 });
  anchors.power = poles[1].clone();

  // ---------- W: initial fill from the city (claimed). The city lies to the southwest. SCHEMATIC route ----------
  const wz = us30Z - 30;
  const [wx880] = L(880, 0);
  parts.wLine = flowLine(parts.water, [new THREE.Vector3(-W / 2 + 6, 3, wz), new THREE.Vector3(wx880, 3, wz), V3(880, 1200, 3), V3(940, 1260, 3), V3(940, 1290, 3)],
    COLORS.input, { width: 4, dashSize: 64, gapSize: 30 });
  anchors.water = new THREE.Vector3(-W / 2 + 420, 3, wz);

  // ---------- D: compute leaves upward ----------
  const dBase = new THREE.Vector3(P1.x, HALL_H + 1, P1.z), dTop = new THREE.Vector3(P1.x, 1150, P1.z);
  flowLine(parts.compute, [dBase, dTop], COLORS.compute, { width: 2.4 });
  arrowHead(parts.compute, dTop.clone().add(new THREE.Vector3(0, 20, 0)), new THREE.Vector3(0, 1, 0), 48, COLORS.compute);
  anchors.compute = new THREE.Vector3(P1.x, 800, P1.z);

  // ---------- closed loop and heat out (scroll step 5 only). Loop route and fan positions SCHEMATIC ----------
  {
    const y = HALL_H + 6, zS = P1.z + P1.d / 2 + 16, zN = P1.z - P1.d / 2 - 16, hx = P1.x - P1.w * 0.15;
    const loop = [[hx - 60, zS], [hx - 60, zN], [hx + 60, zN], [hx + 60, zS], [hx - 60, zS]]
      .map(([x, z], i) => new THREE.Vector3(x, i === 0 || i === 3 || i === 4 ? 8 : y, z));
    parts.wLoop = flowLine(parts.cooling, loop, COLORS.input, { width: 4, dashSize: 40, gapSize: 22 });
    parts.hLines = [];
    for (let i = 0; i < 3; i++) {
      const x = P1.x - 200 + i * 200, b = new THREE.Vector3(x, 10, zS), t = new THREE.Vector3(x, 420, zS);
      parts.hLines.push(flowLine(parts.cooling, [b, t], COLORS.burden, { width: 3.4, dashSize: 22, gapSize: 16 }));
      arrowHead(parts.cooling, t.clone().add(new THREE.Vector3(0, 18, 0)), new THREE.Vector3(0, 1, 0), 40, COLORS.burden);
    }
    anchors.loop = new THREE.Vector3(hx - 60, y, P1.z);
    anchors.fans = new THREE.Vector3(P1.x + 200, 300, zS);
    anchors.hall = new THREE.Vector3(P1.x, HALL_H, P1.z);
    parts.cooling.visible = false;
  }

  // ---------- existing woodlot inside the site (visible in the plan's aerial). SCHEMATIC trees ----------
  const woods = [[480, 1650], [850, 1680], [900, 1240], [500, 1280]];
  const wpts = [];
  for (let i = 0; i < 900 && wpts.length < 420; i++) {
    const x = 480 + rand() * 420, y = 1240 + rand() * 440;
    if (inside([x, y], woods)) wpts.push(L(x, y));
  }

  // ---------- trees: SCHEMATIC, along measured creeks and roads, outside the site frame ----------
  const pts = [];
  const sample = (features, every, off, keep) => {
    for (const f of features) {
      const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const l of lines) for (let i = 0; i < l.length - 1; i++) {
        const [x1, z1] = proj(l[i]), [x2, z2] = proj(l[i + 1]);
        const len = Math.hypot(x2 - x1, z2 - z1), n = Math.floor(len / every);
        for (let k = 0; k < n; k++) {
          if (rand() > keep) continue;
          const t = k / Math.max(n, 1), side = rand() < 0.5 ? -1 : 1;
          const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
          const x = x1 + (x2 - x1) * t + nx * off * side + (rand() - 0.5) * 8, z = z1 + (z2 - z1) * t + nz * off * side + (rand() - 0.5) * 8;
          if (Math.abs(x) < W / 2 - 15 && Math.abs(z) < D / 2 - 15 && !inside([x, z], ring)) pts.push([x, z]);
        }
      }
    }
  };
  sample(geo.linearwater.features, 22, 12, 0.75);
  sample(geo.roads.features.filter((f) => f.properties.mtfcc === 'S1400'), 40, 20, 0.35);
  trees(g, [...pts.slice(0, 2600), ...wpts], rand);

  const places = [
    roadLabel('US Hwy 30', [-84.5585, 40.8851], new THREE.Vector3(100, 0, 0), 'us30', 0, 13),
    roadLabel('Stripe Rd', [-84.5622, 40.9128], new THREE.Vector3(0, 0, 100), 'stripe', -12),
    roadLabel('Mendon Rd', [-84.5527, 40.9005], new THREE.Vector3(0, 0, 100), 'mendon', 12),
    roadLabel('US Hwy 224', [-84.5640, 40.9071], new THREE.Vector3(1, 0, -1), 'us224', -14, -8),
    roadLabel('US Hwy 127', [-84.5720, 40.9095], new THREE.Vector3(0, 0, 100), 'us127', -12),
  ].filter(Boolean);
  // US 224 label follows the road's direction
  const d224a = P(-84.57216, 40.90036), d224b = P(-84.55786, 40.91231);
  places[3] && (places[3].along = new THREE.Vector3(d224b[0] - d224a[0], 0, d224b[1] - d224a[1]));

  return {
    group: g, anchors, parts, denom: 2000, w: W, d: D, places,
    scaleBar: { length: 500, label: { first: '100', last: '500 m' } },
    refs: ['census-tiger', 'site-plan'],
  };
}
