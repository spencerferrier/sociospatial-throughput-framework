// Plate 0, Node n, Meta Prometheus (New Albany), scale model at 1:2,000. Built in real meters.
// The southern core of a node about 8 km long: Meta's halls and tents and the Socrates South plant.
// The northern tents and Socrates North sit on Plate 1. Roads and water: Census TIGER/Line 2025.
// Footprints, site outlines, substations and lines: OpenStreetMap (as mapped, not surveyed).
// Plant point: EPA Facility Registry Service. Everything marked SCHEMATIC is a placement or size choice.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, ribbonMesh, pointOn, mulberry32 } from '../lib/geo3d.js';
import { COLORS, claimedTent, dashedBox, flowLine, trees, prism, arrowHead } from '../lib/parts.js';

const ACRE_M2 = 4046.8564224;
const ROAD_W = { S1200: 13, S1400: 8, S1630: 7, S1640: 6 };
const HALL_H = 24;   // SCHEMATIC hall height (not in the record)
const CONTEXT_H = 16; // SCHEMATIC height of other operators' buildings
const CONTEXT = 0xd6d5d1;

function inside([x, z], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const centroid = (ring) => ring.slice(0, -1).reduce((a, [x, z]) => [a[0] + x, a[1] + z], [0, 0]).map((v) => v / (ring.length - 1));
const bounds = (ring) => ring.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);

export async function buildPlate0({ data }) {
  const F = data.facts;
  const geo = await loadJSON('./cases/new-albany/geo/plate0.json');
  const proj = makeProjection('tm', geo.center);
  const P = (ll) => proj(ll);
  const ringOf = (ll) => ll.map((p) => proj(p));
  const W = 3300, D = 3600;
  const g = new THREE.Group();
  const anchors = {};
  const rand = mulberry32(417);
  const sub = () => { const x = new THREE.Group(); g.add(x); return x; };
  const parts = { halls: [], sub: sub(), power: sub(), water: sub(), unknowns: sub(), compute: sub(), cooling: sub(), plan: sub() };
  const onPlate = ([x, z], m = 15) => Math.abs(x) < W / 2 - m && Math.abs(z) < D / 2 - m;

  // ---------- measured layers (TIGER 2025) ----------
  g.add(polygonMesh(geo.areawater.features, proj, { color: COLORS.water, y: 0.5 }));
  g.add(ribbonMesh(geo.linearwater.features, proj, { color: COLORS.waterLine, width: 5, y: 0.45 }));
  for (const [code, w] of Object.entries(ROAD_W)) {
    g.add(ribbonMesh(geo.roads.features, proj, { color: code === 'S1200' ? COLORS.roadMajor : COLORS.road, width: w, y: 0.6, filter: (f) => f.properties.mtfcc === code }));
  }

  // ---------- Meta's sites as mapped in OSM (not parcel lines): the dashed frame ----------
  const metaRings = geo.metaSites.map((s) => ({ name: s.name, ring: ringOf(s.ring) }));
  const segs = [];
  for (const { ring } of metaRings) for (let i = 0; i < ring.length - 1; i++) segs.push(ring[i][0], 4, ring[i][1], ring[i + 1][0], 4, ring[i + 1][1]);
  const frame = new LineSegments2(new LineSegmentsGeometry().setPositions(segs), new LineMaterial({ color: COLORS.fence, linewidth: 2.2, dashed: true, dashSize: 34, gapSize: 20 }));
  frame.computeLineDistances();
  g.add(frame);
  parts.frame = frame;
  const core = metaRings.find((s) => /Data Center/.test(s.name)) ?? metaRings[0];
  const lco3 = metaRings.find((s) => /LCO 3/.test(s.name));
  const nlh = metaRings.find((s) => /NLH/.test(s.name));
  { const b = bounds(core.ring); anchors.boundary = new THREE.Vector3(b[2], 4, (b[1] + b[3]) / 2); }

  // ---------- construction ground: LCO 3 and NLH are mapped as construction sites ----------
  {
    const shapes = [lco3, nlh].filter(Boolean).map(({ ring }) => new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shapes), new THREE.MeshLambertMaterial({ color: COLORS.graded, transparent: true, opacity: 1 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.9; m.receiveShadow = true;
    g.add(m);
    parts.excavation = m;
    const b = bounds(lco3.ring);
    anchors.grading = new THREE.Vector3((b[0] + b[2]) / 2, 1, b[3] - 40);
  }

  // ---------- other operators' buildings: footprints from OSM, heights SCHEMATIC, context only ----------
  const metaB = [], qtsB = [];
  for (const b of geo.buildings) {
    const ring = ringOf(b.ring);
    if (!ring.every((p) => onPlate(p, 5))) continue;
    if (b.op === 'meta') { metaB.push({ ...b, ring }); continue; }
    if (b.op === 'qts') qtsB.push(ring);
    prism(g, ring, CONTEXT_H, 0, 'documented', { color: CONTEXT });
  }

  // QTS halls: Epoch counts them in Prometheus, but no record names a tenant. A dashed outline.
  if (qtsB.length) {
    const all = qtsB.flat();
    const b = [Math.min(...all.map((p) => p[0])) - 45, Math.min(...all.map((p) => p[1])) - 45, Math.max(...all.map((p) => p[0])) + 45, Math.max(...all.map((p) => p[1])) + 45];
    dashedBox(parts.plan, b[2] - b[0], 2, b[3] - b[1], (b[0] + b[2]) / 2, 1, (b[1] + b[3]) / 2, { width: 1.8, dash: 22, gap: 14 });
    anchors.colo = new THREE.Vector3((b[0] + b[2]) / 2, 20, b[1]);
  }

  // ---------- Meta's halls: footprints from OSM (documented), heights SCHEMATIC ----------
  metaB.sort((a, b) => a.name.localeCompare(b.name));
  for (const b of metaB) parts.halls.push(prism(g, b.ring, HALL_H, 0, 'documented', { color: 0xeeede9 }));
  const hallC = (name) => { const b = metaB.find((x) => x.name.startsWith(name)) ?? metaB[0]; const [x, z] = centroid(b.ring); return new THREE.Vector3(x, HALL_H, z); };
  const nao1 = hallC('NAO 1'), lco1 = hallC('LCO 1');
  anchors.buildings = hallC('NAO 3');
  anchors.lco = hallC('LCO 2');

  // ---------- Socrates South (EPA registry point "Plato South"). Area about 20 ac (OPSB); layout SCHEMATIC ----------
  const [px, pz] = P(geo.frs.find((p) => p.key === 'platoSouth').lonlat);
  const padSide = Math.sqrt(F.socrates_south_acres.value * ACRE_M2);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(padSide, padSide), new THREE.MeshLambertMaterial({ color: 0xc9c8c3 }));
  pad.rotation.x = -Math.PI / 2; pad.position.set(px, 1.2, pz); pad.receiveShadow = true;
  parts.sub.add(pad);
  // turbines: count from Epoch (stacks seen on satellite images), drawn solid; their placement is schematic
  const stacks = [];
  const nT = F.socrates_south_turbines.value;
  for (let i = 0; i < nT; i++) {
    const row = i < nT / 2 ? -1 : 1, k = i % Math.ceil(nT / 2);
    const x = px - padSide / 2 + 40 + k * ((padSide - 80) / Math.max(1, Math.ceil(nT / 2) - 1)), z = pz + row * padSide * 0.18;
    const box = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 26), new THREE.MeshLambertMaterial({ color: 0xe9e8e4 }));
    box.position.set(x, 1.2 + 4.5, z); box.castShadow = true;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 26, 12), new THREE.MeshLambertMaterial({ color: 0xd2d1cc }));
    st.position.set(x, 1.2 + 13, z - row * 16); st.castShadow = true;
    parts.sub.add(box, st);
    stacks.push(new THREE.Vector3(x, 28, z - row * 16));
  }
  anchors.plant = new THREE.Vector3(px + padSide / 2, 20, pz);
  anchors.stacks = stacks[Math.floor(nT / 4)].clone().setY(120);

  // ---------- tents 7 to 12 in the NLH site, west of the plant. Count from Epoch; positions and sizes SCHEMATIC ----------
  const tents = [];
  {
    const nb = bounds(nlh.ring);
    const TW = 46, TH = 15, gap = 34;
    const nTent = F.tents_south.value;
    const zMid = (nb[1] + nb[3]) / 2, len = Math.min(380, (nb[3] - nb[1]) * 0.62);
    let x = px - padSide / 2 - 60 - TW / 2;
    for (let i = 0; i < nTent; i++) {
      // step west until the tent's corners sit inside the mapped NLH outline
      let tries = 0;
      while (tries++ < 40 && ![[x - TW / 2, zMid - len / 2], [x + TW / 2, zMid - len / 2], [x - TW / 2, zMid + len / 2], [x + TW / 2, zMid + len / 2]].every((p) => inside(p, nlh.ring))) x -= 12;
      const t = claimedTent(g, len, TW, TH, x, zMid);
      parts.halls.push(t);
      tents.push(new THREE.Vector3(x, TH, zMid));
      x -= TW + gap;
    }
    anchors.tents = tents[Math.floor(tents.length / 2)].clone().add(new THREE.Vector3(0, 0, -len / 2));
    anchors.hall = tents[1].clone();
  }

  // ---------- substations: footprints from OSM, flat (documented) ----------
  for (const s of geo.substations) {
    const ring = ringOf(s.ring);
    if (!ring.every((p) => onPlate(p, 5))) continue;
    const m = prism(parts.sub, ring, 3, 0.6, 'documented', { color: 0xbdbcb8 });
    m.castShadow = false;
  }
  const babbitt = geo.substations.find((s) => /Babbitt/.test(s.name) && /345/.test(s.voltage)) ?? geo.substations.find((s) => /Babbitt/.test(s.name));
  const brie = geo.substations.find((s) => /Brie/.test(s.name));
  const subC = (s) => { const [x, z] = centroid(ringOf(s.ring)); return new THREE.Vector3(x, 6, z); };
  anchors.grid = babbitt ? subC(babbitt) : nao1.clone();

  // ---------- E: transmission lines as mapped in OSM (documented routes), held at a schematic height ----------
  const LINE_Y = 32;
  const lines = geo.lines.map((l) => ({ ...l, pts: l.line.map((ll) => { const [x, z] = P(ll); return [x, z]; }).filter((p) => onPlate(p, 2)) })).filter((l) => l.pts.length > 1);
  const big = lines.filter((l) => /345/.test(l.voltage));
  parts.eMore = [];
  lines.forEach((l) => {
    const is345 = /345/.test(l.voltage);
    const line = flowLine(parts.power, l.pts.map(([x, z]) => new THREE.Vector3(x, is345 ? LINE_Y + 8 : LINE_Y, z)), is345 ? COLORS.input : COLORS.inputInk,
      is345 ? { width: 3.4, dashSize: 18, gapSize: 10 } : { width: 1.3, halo: false, opacity: 0.7 });
    if (is345) parts.eMore.push(line);
  });
  const longest = big.sort((a, b) => b.pts.length - a.pts.length)[0];
  if (longest) { const p = longest.pts[Math.floor(longest.pts.length / 2)]; anchors.power = new THREE.Vector3(p[0], LINE_Y + 8, p[1]); }
  else anchors.power = anchors.grid.clone();
  // grid feed: Brie substation to the halls (SCHEMATIC route)
  if (brie) parts.eLine = flowLine(parts.power, [subC(brie).setY(8), new THREE.Vector3(subC(brie).x, 8, nao1.z + 160), nao1.clone().setY(8)], COLORS.input, { width: 4, dashSize: 18, gapSize: 10 });
  // behind the meter: Socrates South to the tents (SCHEMATIC route)
  parts.eFeed = flowLine(parts.power, [new THREE.Vector3(px - padSide / 2, 8, pz), ...tents.map((t) => t.clone().setY(8))], COLORS.input, { width: 4, dashSize: 18, gapSize: 10 });
  // gas in: the Aristotle pipeline enters from the south. Its route is not mapped, so a dashed stub ends in the air
  const gasA = new THREE.Vector3(px + 60, 6, D / 2 - 10), gasB = new THREE.Vector3(px + 20, 6, pz + padSide / 2);
  parts.eMore.push(flowLine(parts.power, [gasA, gasB], COLORS.inputInk, { width: 3, dashSize: 26, gapSize: 18 }));
  anchors.gas = gasA.clone().lerp(gasB, 0.35);

  // ---------- W: water from Columbus Water & Power, via the city's system from the west. SCHEMATIC route ----------
  parts.wLine = flowLine(parts.water, [new THREE.Vector3(-W / 2 + 6, 3, nao1.z + 120), new THREE.Vector3(nao1.x - 260, 3, nao1.z + 120), nao1.clone().setY(3)],
    COLORS.input, { width: 4, dashSize: 64, gapSize: 30 });
  anchors.water = new THREE.Vector3(-W / 2 + 420, 3, nao1.z + 120);

  // ---------- unknowns: equipment beside each hall (cooling or generators). Contents not disclosed ----------
  for (const b of metaB) {
    const bb = bounds(b.ring);
    dashedBox(parts.unknowns, (bb[2] - bb[0]) * 0.8, 6, 20, (bb[0] + bb[2]) / 2, 1, bb[3] + 18);
  }
  { const bb = bounds(metaB.find((b) => b.name.startsWith('NAO 1'))?.ring ?? metaB[0].ring); anchors.heat = new THREE.Vector3(bb[2] - 30, 6, bb[3] + 18); }

  // ---------- D: compute leaves upward from the training halls ----------
  const dBase = lco1.clone().setY(HALL_H + 1), dTop = lco1.clone().setY(1150);
  flowLine(parts.compute, [dBase, dTop], COLORS.compute, { width: 2.4 });
  arrowHead(parts.compute, dTop.clone().add(new THREE.Vector3(0, 20, 0)), new THREE.Vector3(0, 1, 0), 48, COLORS.compute);
  anchors.compute = lco1.clone().setY(800);

  // ---------- run: the claimed liquid loop in one tent, heat rising from the tents, exhaust from the stacks. SCHEMATIC ----------
  {
    const t = tents[1], y = 18;
    const loop = [[-70, 120], [-70, -120], [70, -120], [70, 120], [-70, 120]].map(([dx, dz], i) => new THREE.Vector3(t.x + dx * 0.25, i === 0 || i === 3 || i === 4 ? 6 : y, t.z + dz));
    parts.wLoop = flowLine(parts.cooling, loop, COLORS.input, { width: 4, dashSize: 40, gapSize: 22 });
    parts.hLines = [];
    for (const tt of tents.filter((_, i) => i % 2 === 0)) {
      const b = tt.clone().setY(18), top = tt.clone().setY(380);
      parts.hLines.push(flowLine(parts.cooling, [b, top], COLORS.burden, { width: 3.4, dashSize: 22, gapSize: 16 }));
      arrowHead(parts.cooling, top.clone().add(new THREE.Vector3(0, 18, 0)), new THREE.Vector3(0, 1, 0), 40, COLORS.burden);
    }
    for (const s of stacks.filter((_, i) => i % 2 === 0)) {
      const top = s.clone().setY(420);
      parts.hLines.push(flowLine(parts.cooling, [s, top], COLORS.burden, { width: 3, dashSize: 22, gapSize: 16 }));
      arrowHead(parts.cooling, top.clone().add(new THREE.Vector3(0, 18, 0)), new THREE.Vector3(0, 1, 0), 36, COLORS.burden);
    }
    anchors.loop = loop[1].clone();
    anchors.fans = tents[0].clone().setY(300);
    anchors.exhaust = stacks[0].clone().setY(300);
    parts.cooling.visible = false;
  }

  // ---------- trees: SCHEMATIC, along measured creeks, outside the built sites ----------
  const blocked = [...metaRings.map((s) => s.ring), ...geo.otherSites.map((s) => ringOf(s.ring)), ...geo.buildings.map((b) => ringOf(b.ring))];
  const pts = [];
  for (const f of geo.linearwater.features) {
    const ls = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const l of ls) for (let i = 0; i < l.length - 1; i++) {
      const [x1, z1] = proj(l[i]), [x2, z2] = proj(l[i + 1]);
      const len = Math.hypot(x2 - x1, z2 - z1), n = Math.floor(len / 22);
      for (let k = 0; k < n; k++) {
        if (rand() > 0.7) continue;
        const t = k / Math.max(n, 1), side = rand() < 0.5 ? -1 : 1;
        const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
        const x = x1 + (x2 - x1) * t + nx * 12 * side, z = z1 + (z2 - z1) * t + nz * 12 * side;
        if (onPlate([x, z]) && !blocked.some((r) => inside([x, z], r))) pts.push([x, z]);
      }
    }
  }
  trees(g, pts.slice(0, 2400), rand);

  const roadLabel = (name, target, along, key, dx = 0, dy = 0) => {
    const a = pointOn(geo.roads.features, name, target, proj, 1);
    return a ? { key, a, along, dx, dy } : null;
  };
  const places = [
    roadLabel('Beech Rd SW', [-82.7555, 40.0505], new THREE.Vector3(0, 0, 100), 'beech', -12),
    roadLabel('Morse Rd SW', [-82.765, 40.0475], new THREE.Vector3(100, 0, 0), 'morse', 0, 12),
    roadLabel('Harrison Rd SW', [-82.7345, 40.055], new THREE.Vector3(0, 0, 100), 'harrison', 12),
    roadLabel('Worthington Rd', [-82.745, 40.076], new THREE.Vector3(100, 0, 0), 'worthington', 0, -12),
  ].filter(Boolean);

  return {
    group: g, anchors, parts, denom: 2000, w: W, d: D, places,
    scaleBar: { length: 500, label: { first: '100', last: '500 m' } },
    refs: ['census-tiger', 'osm', 'epa-frs'],
  };
}
