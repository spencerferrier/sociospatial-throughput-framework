// A relief model from a regular elevation grid (meters above sea level, rows from the back edge to
// the front), as built by the geo scripts from USGS 3DEP. Heights are measured above the grid's
// lowest cell and multiplied by ve. Hillshade is baked into vertex colors (light from the north-west,
// the cartographic convention), and skirts close the cut faces down to the plinth top.
import * as THREE from 'three';
import { COLORS } from './parts.js';

export function terrainModel(dem, W, D, ve, { color = COLORS.ground } = {}) {
  const { nx, nz, step, min } = dem;
  const elev = (i, j) => dem.z[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  const hAt = (x, z) => {
    const fi = (x + W / 2) / step, fj = (z + D / 2) / step;
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const e = elev(i, j) * (1 - u) * (1 - v) + elev(i + 1, j) * u * (1 - v) + elev(i, j + 1) * (1 - u) * v + elev(i + 1, j + 1) * u * v;
    return (e - min) * ve;
  };
  const tg = new THREE.PlaneGeometry(W, D, nx - 1, nz - 1);
  tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position;
  for (let k = 0; k < tp.count; k++) tp.setY(k, hAt(tp.getX(k), tp.getZ(k)));
  tg.computeVertexNormals();
  const L = new THREE.Vector3(-1, 1.1, -1).normalize(), flat = L.y, nrm = tg.attributes.normal, base = new THREE.Color(color);
  const col = new Float32Array(tp.count * 3);
  for (let k = 0; k < tp.count; k++) {
    const d = nrm.getX(k) * L.x + nrm.getY(k) * L.y + nrm.getZ(k) * L.z;
    const f = Math.max(0.8, Math.min(1.08, 1 + 2.2 * (d - flat)));
    col[k * 3] = base.r * f; col[k * 3 + 1] = base.g * f; col[k * 3 + 2] = base.b * f;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.receiveShadow = true;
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
  skirtMesh.userData.noClip = true;
  return { terrain, skirt: skirtMesh, hAt };
}
