// Parts library: geometry drawn by status, shared by every plate.
//   documented -> solid      claimed -> outline + see-through fill
//   projected  -> pale ghost unknown -> dashed wireframe ("not disclosed" in the overlay)
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

export const COLORS = {
  sky: 0xf3f2ee,
  field: 0xd6d5d1,     // grayscale ground of the closing diagram
  ground: 0xcfcfcd,
  groundDim: 0xc4c4c1,
  graded: 0xbcb3a5,
  road: 0xa6a6a3,
  roadMajor: 0x9a9a97,
  water: 0xa9bcc6,        // landscape water: grayer than the flow blue
  waterLine: 0x96adb9,
  urban: 0xbdbdba,
  plinth: 0x2a2a2c,
  fence: 0x2c2c2e,
  tree: 0xa3ab95,
  trunk: 0x8f8a80,
  ghost: 0xffffff,
  ghostEdge: 0x8e8e8e,
  unknown: 0x3a3a3c,
  input: 0x7fa8bd,
  inputInk: 0x4f7e96, // input blue darkened for thin lines on pale ground
  burden: 0xe5683c,
  money: 0xd9b36b,
  compute: 0x1d1d1f,
  boundary: 0x4a4a4d,
};

export const ghostMat = () => new THREE.MeshLambertMaterial({ color: COLORS.ghost, emissive: 0x8a8a8a, transparent: true, opacity: 0.72, depthWrite: false });
const ghostEdgeMat = () => new THREE.LineBasicMaterial({ color: COLORS.ghostEdge, transparent: true, opacity: 0.75 });

export function ghostBox(parent, w, h, d, x, y, z, rotY = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, ghostMat());
  mesh.position.set(x, y + h / 2, z);
  mesh.rotation.y = rotY;
  mesh.renderOrder = 2;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), ghostEdgeMat());
  edges.position.copy(mesh.position);
  edges.rotation.y = rotY;
  edges.renderOrder = 3;
  parent.add(mesh, edges);
  mesh.userData.edges = edges;
  mesh.userData.rise = { y, h };
  return mesh;
}

// Claimed: an ink outline over a see-through fill. The company says it exists; no record shows it.
export const claimedMat = () => new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6a6a6a, transparent: true, opacity: 0.3, depthWrite: false });
const claimedEdgeMat = () => new THREE.LineBasicMaterial({ color: COLORS.unknown, transparent: true, opacity: 0.95 });

export function claimedBox(parent, w, h, d, x, y, z, rotY = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, claimedMat());
  mesh.position.set(x, y + h / 2, z);
  mesh.rotation.y = rotY;
  mesh.renderOrder = 2;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), claimedEdgeMat());
  edges.position.copy(mesh.position);
  edges.rotation.y = rotY;
  edges.renderOrder = 3;
  parent.add(mesh, edges);
  mesh.userData.edges = edges;
  mesh.userData.rise = { y, h };
  return mesh;
}

// A tent: an arched membrane over a long floor (length along z), drawn as claimed (outline over a see-through fill).
// rise() grows it from the ground, like the halls.
export function claimedTent(parent, len, wid, h, x, z, y = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(-wid / 2, 0);
  for (let k = 1; k <= 16; k++) { const a = Math.PI * (1 - k / 16); shape.lineTo(Math.cos(a) * wid / 2, Math.sin(a) * h); }
  shape.lineTo(-wid / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, -h / 2, -len / 2);
  const mesh = new THREE.Mesh(geo, claimedMat());
  mesh.position.set(x, y + h / 2, z);
  mesh.renderOrder = 2;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: COLORS.unknown, transparent: true, opacity: 0.9 }));
  edges.position.copy(mesh.position);
  edges.renderOrder = 3;
  parent.add(mesh, edges);
  mesh.userData.edges = edges;
  mesh.userData.rise = { y, h };
  return mesh;
}

// A footprint (ring of [x, z] in plate meters) raised to height h and drawn by status. Returns the
// mesh, which rise() can grow (for unknown, a dashed outline that rise() cannot grow).
export function prism(parent, ring, h, y, status = 'documented', { color = 0xe6e5e1, dash = 10, gap = 8 } = {}) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -h / 2, 0);
  if (status === 'unknown') {
    const e = new THREE.EdgesGeometry(geo, 30);
    const ls = new LineSegments2(new LineSegmentsGeometry().setPositions(e.attributes.position.array), new LineMaterial({ color: COLORS.unknown, linewidth: 1.4, dashed: true, dashSize: dash, gapSize: gap }));
    ls.computeLineDistances(); ls.position.y = y + h / 2;
    parent.add(ls);
    return ls;
  }
  const mat = status === 'documented' ? new THREE.MeshLambertMaterial({ color }) : status === 'claimed' ? claimedMat() : ghostMat();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y + h / 2;
  if (status === 'documented') { mesh.castShadow = true; mesh.receiveShadow = true; } else mesh.renderOrder = 2;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30),
    status === 'documented' ? new THREE.LineBasicMaterial({ color: 0x6c6c6f, transparent: true, opacity: 0.7 }) : status === 'claimed' ? claimedEdgeMat() : ghostEdgeMat());
  edges.position.copy(mesh.position);
  edges.renderOrder = 3;
  parent.add(mesh, edges);
  mesh.userData.edges = edges;
  mesh.userData.rise = { y, h };
  return mesh;
}

export function solidBox(parent, w, h, d, x, y, z, color, { cast = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y + h / 2, z);
  m.castShadow = cast; m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function dashedBox(parent, w, h, d, x, y, z, { color = COLORS.unknown, width = 1.6, dash = 10, gap = 8 } = {}) {
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));
  const geo = new LineSegmentsGeometry().setPositions(edges.attributes.position.array);
  const ls = new LineSegments2(geo, new LineMaterial({ color, linewidth: width, dashed: true, dashSize: dash, gapSize: gap }));
  ls.computeLineDistances();
  ls.position.set(x, y + h / 2, z);
  parent.add(ls);
  return ls;
}

// A polyline. Halo gives the Tribune "glow" and separates the line from the ground.
export function flowLine(parent, points, color, { width = 3, dashSize, gapSize, halo = true, opacity = 1 } = {}) {
  const pos = points.flatMap((v) => [v.x, v.y, v.z]);
  if (halo) {
    const hl = new Line2(new LineGeometry().setPositions(pos), new LineMaterial({ color: 0xffffff, linewidth: width + 3, transparent: true, opacity: 0.8, depthWrite: false }));
    hl.renderOrder = 4;
    parent.add(hl);
  }
  const line = new Line2(new LineGeometry().setPositions(pos), new LineMaterial({
    color, linewidth: width, dashed: !!dashSize, dashSize: dashSize || 1, gapSize: gapSize || 1,
    // transparent even when opaque, so it sorts in the same pass as its halo and renderOrder puts it on top
    transparent: true, opacity,
  }));
  line.computeLineDistances();
  line.renderOrder = 5;
  parent.add(line);
  return line;
}

export function ring(parent, cx, cz, r, y, color, { width = 2, dashed = false, dash = 10, gap = 8, segments = 160, opacity = 1 } = {}) {
  const pts = [];
  for (let i = 0; i <= segments; i++) { const a = (i / segments) * Math.PI * 2; pts.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); }
  const l = new Line2(new LineGeometry().setPositions(pts), new LineMaterial({ color, linewidth: width, dashed, dashSize: dash, gapSize: gap, transparent: opacity < 1, opacity }));
  l.computeLineDistances();
  parent.add(l);
  return l;
}

export function arrowHead(parent, at, dir, size, color) {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(size * 0.33, size, 12), new THREE.MeshBasicMaterial({ color }));
  cone.position.copy(at);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(cone);
  return cone;
}

// Instanced low-poly trees at [x, z] points. size scales the tree (1 = about 14 m tall).
export function trees(parent, pts, rand, size = 1) {
  const canopyGeo = new THREE.IcosahedronGeometry(8 * size, 0);
  canopyGeo.translate(0, 13 * size, 0);
  const trunkGeo = new THREE.CylinderGeometry(1.1 * size, 1.4 * size, 7 * size, 5);
  trunkGeo.translate(0, 3.5 * size, 0);
  const canopies = new THREE.InstancedMesh(canopyGeo, new THREE.MeshLambertMaterial({ color: COLORS.tree, flatShading: true }), pts.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: COLORS.trunk }), pts.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  pts.forEach(([x, z], i) => {
    const k = 0.75 + rand() * 0.6;
    q.setFromAxisAngle(up, rand() * Math.PI);
    s.set(k, k * (0.9 + rand() * 0.3), k);
    p.set(x, 0, z);
    m4.compose(p, q, s);
    canopies.setMatrixAt(i, m4);
    trunks.setMatrixAt(i, m4);
  });
  canopies.castShadow = trunks.castShadow = true;
  canopies.receiveShadow = true;
  parent.add(canopies, trunks);
}

export function flat(parent, w, d, color, x, z, y = 0.3, opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Raise a ghostBox or solidBox to fraction k of its height (for build-up animation).
export function rise(mesh, k) {
  const { y, h } = mesh.userData.rise;
  const kk = Math.max(0.001, k);
  for (const o of [mesh, mesh.userData.edges]) {
    if (!o) continue;
    o.scale.y = kk;
    o.position.y = y + (h * kk) / 2;
    o.visible = k > 0.001;
  }
}

// A flag on a pole, for sign value and politics (S, P). Documented events fly a solid ink flag;
// pending or undisclosed ones a white flag with a dashed outline. Sizes in the plate's own units.
export function flag(parent, at, { h = 700, w = 320, fh = 200, pending = false, color = COLORS.compute } = {}) {
  const g = new THREE.Group();
  g.position.copy(at);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.018, h * 0.018, h, 8), new THREE.MeshLambertMaterial({ color }));
  pole.position.y = h / 2;
  pole.castShadow = true;
  g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, fh), new THREE.MeshBasicMaterial({ color: pending ? 0xffffff : color, side: THREE.DoubleSide, transparent: pending, opacity: pending ? 0.85 : 1 }));
  cloth.position.set(w / 2, h - fh / 2, 0);
  g.add(cloth);
  if (pending) {
    const p = [0, h, 0, w, h, 0, w, h - fh, 0, 0, h - fh, 0, 0, h, 0];
    const l = new Line2(new LineGeometry().setPositions(p), new LineMaterial({ color, linewidth: 1.6, dashed: true, dashSize: w / 9, gapSize: w / 14 }));
    l.computeLineDistances();
    g.add(l);
  }
  parent.add(g);
  return { group: g, top: at.clone().add(new THREE.Vector3(w / 2, h - fh / 2, 0)) };
}
