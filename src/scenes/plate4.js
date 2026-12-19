// Plate 4, National policy regime, 1:5,000,000. A diagram placed on a map.
// Lower 48 from us-atlas (Census cartographic boundaries), Albers equal-area. Rules float over Ohio
// as stacked layers, each drawn by its status; the federal layer is a dashed sheet over the nation.
import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import { loadJSON } from '../lib/text.js';
import { makeProjection, polygonMesh, lineLayer } from '../lib/geo3d.js';
import { COLORS, ghostMat, flowLine } from '../lib/parts.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const NOT_48 = new Set(['02', '15', '60', '66', '69', '72', '78']);

// The rule layers and the case's pin come from the case's story.js (PLATES.p4.opts):
// layers, lowest first, each { fact, key }, drawn by that fact's status; home, the pin's label key.
export async function buildPlate4({ data, geoMeta, opts = {} }) {
  const us = await loadJSON('../node_modules/us-atlas/states-10m.json');
  const proj = makeProjection('albers', [-96, 38.5]);
  const W = 4900000, D = 3150000;
  const g = new THREE.Group();
  const anchors = {};
  const f = data.facts;

  const states = feature(us, us.objects.states).features.filter((s) => !NOT_48.has(s.id));
  const isOH = (s) => s.id === '39';
  // land sits 0.6 mm above the plinth top so the two never z-fight
  g.add(polygonMesh(states, proj, { color: COLORS.ground, y: 3000, filter: (s) => !isOH(s) }));
  g.add(polygonMesh(states, proj, { color: 0xaeaeab, y: 3000, extrude: 9000, castShadow: true, filter: isOH }));
  const inner = mesh(us, us.objects.states, (a, b) => a !== b && !NOT_48.has(a.id) && !NOT_48.has(b.id));
  g.add(lineLayer([{ type: 'Feature', geometry: inner }], proj, { color: 0x8c8c8f, width: 1, y: 12500 }));

  // federal layer: the lower 48's outer edge, dashed (not yet in the case file)
  const nation = mesh(us, us.objects.states, (a, b) => a === b && !NOT_48.has(a.id));
  g.add(lineLayer([{ type: 'Feature', geometry: nation }], proj, { color: COLORS.unknown, width: 1.6, y: 13000, dashed: true, dashSize: 30000, gapSize: 22000 }));
  const [fx, fz] = proj([-120.5, 47.2]);
  anchors.federal = new THREE.Vector3(fx, 13000, fz);

  // Ohio's outline, enlarged K times about its center, lifted into a stack of rule layers.
  // A diagram on the map: the enlargement and the spacing are not data.
  const K = 1.3;
  const oh = states.find(isOH);
  const ohRings = (oh.geometry.type === 'Polygon' ? [oh.geometry.coordinates] : oh.geometry.coordinates);
  // Ohio is a MultiPolygon (Lake Erie islands): use the mainland, the ring with the most points
  const raw = ohRings.map((poly) => poly[0]).reduce((m, r) => (r.length > m.length ? r : m)).map((ll) => proj(ll));
  const box = raw.reduce((m, [x, z]) => [Math.min(m[0], x), Math.min(m[1], z), Math.max(m[2], x), Math.max(m[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
  const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2;
  const ohShape = new THREE.Shape(raw.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * K, -(cz + (z - cz) * K))));
  const halfW = ((box[2] - box[0]) / 2) * K, halfD = ((box[3] - box[1]) / 2) * K;
  const T = 14000;
  const layerGeo = () => { const gg = new THREE.ExtrudeGeometry(ohShape, { depth: T, bevelEnabled: false }); gg.rotateX(-Math.PI / 2); return gg; };
  // status -> look, per "Honest drawing"
  const sheets = [];
  const layer = (y, status, key, side) => {
    const g0 = g;
    const gl = new THREE.Group();
    g0.add(gl);
    sheets.push(gl);
    { const g = gl;   // this sheet's parts go into its own group, so the scroll can drop it in
    const geo = layerGeo();
    if (status === 'documented') {
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xf7f6f2, emissive: 0x202020 }));
      m.position.y = y; g.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: 0x3a3a3c }));
      e.position.y = y; g.add(e);
    } else if (status === 'projected') {
      const m = new THREE.Mesh(geo, ghostMat()); m.position.y = y; m.renderOrder = 2; g.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: COLORS.ghostEdge, transparent: true, opacity: 0.85 }));
      e.position.y = y; e.renderOrder = 3; g.add(e);
    } else {
      const e = new THREE.EdgesGeometry(geo, 20);
      const ls = new LineSegments2(new LineSegmentsGeometry().setPositions(e.attributes.position.array), new LineMaterial({ color: COLORS.unknown, linewidth: 1.6, dashed: true, dashSize: 14000, gapSize: 10000 }));
      ls.computeLineDistances(); ls.position.y = y; g.add(ls);
    }
    }
    anchors[key] = new THREE.Vector3(cx + side * halfW * 0.92, y + T, cz + halfD * 0.1);
  };
  const base = 180000, step = 380000;
  (opts.layers ?? []).forEach(({ fact, key }, j) => layer(base + j * step, f[fact].status, key, 1));
  // a dashed post from the state up to the stack, so the stack reads as "over Ohio"
  const post = flowLine(g, [new THREE.Vector3(cx, 12000, cz), new THREE.Vector3(cx, base, cz)], 0x4a4a4d, { width: 1.2, halo: false, dashSize: 12000, gapSize: 9000 });

  // the case's pin on the state
  const [vx, vz] = proj(geoMeta.derived.site_frame_centroid);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(9000, 9000, 30000, 16), new THREE.MeshLambertMaterial({ color: COLORS.compute }));
  pin.position.set(vx, 27000, vz); g.add(pin);
  const front = box[3];

  const places = [
    { key: 'ohio', a: new THREE.Vector3(cx, 12000, front + 70000), cls: 'big' },
    { key: opts.home ?? 'home', home: true, a: new THREE.Vector3(vx, 40000, vz), dx: -50, dy: 4 },
  ];
  // scroll state: rules from 0 to 1. Each sheet falls from above into place, the lowest first.
  const DROP = 900000;
  const update = (st) => {
    const r = st.rules ?? 0;
    post.visible = r > 0.1;
    sheets.forEach((gl, j) => {
      const p = Math.max(0, Math.min(1, (r - j * 0.16) / 0.5));
      const e = 1 - (1 - p) ** 3;
      gl.position.y = (1 - e) * DROP;
      gl.visible = p > 0.01;
    });
  };
  return {
    group: g, anchors, update, denom: 5000000, w: W, d: D, places, topColor: 0xdedfdc,
    scaleBar: { length: 500000, label: { first: '100', last: '500 km' } },
    refs: ['census-cb'],
  };
}
