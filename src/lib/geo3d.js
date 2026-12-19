// Turn GeoJSON into flat three.js layers. Plates are built in real meters:
// x east, z south (d3 screen y), y up. The stage scales each plate down to model size.
import * as THREE from 'three';
import { geoTransverseMercator, geoConicEqualArea } from 'd3-geo';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

export const EARTH_R = 6371008.8;

export function makeProjection(kind, [lon0, lat0]) {
  const p = kind === 'albers'
    ? geoConicEqualArea().parallels([29.5, 45.5]).rotate([-lon0, 0]).center([0, lat0])
    : geoTransverseMercator().rotate([-lon0, -lat0]);
  p.scale(EARTH_R).translate([0, 0]).precision(0.1);
  const f = (ll) => p(ll);
  f.d3 = p;
  return f;
}

const ringsOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates
  : g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []);

// Filled polygons, merged into one mesh. extrude > 0 makes blocks of that height.
// yAt(x, z), if given, sets each polygon on the ground: a block starts at the lowest ground under
// its outline and is extruded so its top stands extrude above the highest.
export function polygonMesh(features, proj, { color, y = 0, extrude = 0, opacity = 1, filter = () => true, receiveShadow = true, castShadow = false, emissive = 0x000000, yAt = null } = {}) {
  const geos = [];
  for (const f of features) {
    if (!filter(f)) continue;
    for (const poly of ringsOf(f.geometry)) {
      const toV = (ring) => ring.map((ll) => { const [x, z] = proj(ll); return new THREE.Vector2(x, -z); });
      const outer = toV(poly[0]);
      const shape = new THREE.Shape(outer);
      poly.slice(1).forEach((h) => shape.holes.push(new THREE.Path(toV(h))));
      let lo = 0, hi = 0;
      if (yAt) { const hs = outer.map((v) => yAt(v.x, -v.y)); lo = Math.min(...hs); hi = Math.max(...hs); }
      const depth = extrude > 0 ? extrude + (hi - lo) : 0;
      const g = depth > 0 ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2);
      if (yAt && !extrude) {   // flat fill: drape every vertex
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + yAt(p.getX(i), p.getZ(i)));
      } else if (yAt) g.translate(0, lo, 0);
      geos.push(g.index ? g.toNonIndexed() : g);
    }
  }
  if (!geos.length) return new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, emissive });
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), mat);
  mesh.position.y = y;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = castShadow;
  return mesh;
}

// Split a segment into pieces no longer than step, so a draped line follows the ground.
function pieces(x1, z1, x2, z2, step) {
  const n = step ? Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / step)) : 1;
  const out = [];
  for (let k = 0; k < n; k++) out.push([x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n, x1 + ((x2 - x1) * (k + 1)) / n, z1 + ((z2 - z1) * (k + 1)) / n]);
  return out;
}

// Lines (or polygon outlines) as one LineSegments2. width in px unless worldUnits.
// Note: LineMaterial with worldUnits crashes software WebGL (SwiftShader); use ribbonMesh for true widths.
export function lineLayer(features, proj, { color, width = 1, y = 0, dashed = false, dashSize = 1, gapSize = 1, opacity = 1, filter = () => true, yAt = null, step = 0 } = {}) {
  const pos = [];
  const Y = yAt ? (x, z) => y + yAt(x, z) : () => y;
  for (const f of features) {
    if (!filter(f)) continue;
    for (const line of linesOf(f.geometry)) {
      for (let i = 0; i < line.length - 1; i++) {
        const [x1, z1] = proj(line[i]), [x2, z2] = proj(line[i + 1]);
        for (const [a, b, c, d] of pieces(x1, z1, x2, z2, yAt ? step : 0)) pos.push(a, Y(a, b), b, c, Y(c, d), d);
      }
    }
  }
  const geo = new LineSegmentsGeometry().setPositions(pos);
  const mat = new LineMaterial({ color, linewidth: width, dashed, dashSize, gapSize, transparent: opacity < 1, opacity });
  const ls = new LineSegments2(geo, mat);
  if (dashed) ls.computeLineDistances();
  return ls;
}

// Lines as flat ribbons of true width in meters (roads, creeks). One merged mesh.
export function ribbonMesh(features, proj, { color, width, y = 0, filter = () => true, yAt = null, step = 0 } = {}) {
  const pos = [];
  const h = width / 2;
  for (const f of features) {
    if (!filter(f)) continue;
    for (const line of linesOf(f.geometry)) {
      for (let i = 0; i < line.length - 1; i++) {
        const [X1, Z1] = proj(line[i]), [X2, Z2] = proj(line[i + 1]);
        for (const [x1, z1, x2, z2] of pieces(X1, Z1, X2, Z2, yAt ? step : 0)) {
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 1e-6) continue;
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len, nx = -uz * h, nz = ux * h;
        // extend each quad by half a width so joints are covered
        const ax = x1 - ux * h, az = z1 - uz * h, bx = x2 + ux * h, bz = z2 + uz * h;
        const ya = yAt ? y + yAt(x1, z1) : y, yb = yAt ? y + yAt(x2, z2) : y;
        pos.push(ax + nx, ya, az + nz, bx + nx, yb, bz + nz, bx - nx, yb, bz - nz);
        pos.push(ax + nx, ya, az + nz, bx - nx, yb, bz - nz, ax - nx, ya, az - nz);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

// A point on a named feature nearest a target lon/lat, projected. For label anchors.
export function pointOn(features, name, target, proj, y = 0) {
  let best = null, bd = Infinity;
  for (const f of features) {
    if (f.properties.name !== name) continue;
    for (const line of linesOf(f.geometry)) for (const ll of line) {
      const d = (ll[0] - target[0]) ** 2 + (ll[1] - target[1]) ** 2;
      if (d < bd) { bd = d; best = ll; }
    }
  }
  if (!best) return null;
  const [x, z] = proj(best);
  return new THREE.Vector3(x, y, z);
}

export function centroidOf(f, proj) {
  const pts = linesOf(f.geometry).flat();
  const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  const [x, z] = proj(c);
  return new THREE.Vector3(x, 0, z);
}

export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
