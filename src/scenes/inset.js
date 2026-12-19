// Inset: one hall, one rack, at 1:50. A cutaway, entirely SCHEMATIC. No hall plan, rack count,
// rack type, chip or tenant is disclosed for Van Wert, so the hall shell is a pale ghost (projected)
// and the racks are dashed wireframes (not disclosed). Sizes are generic placeholders, not case facts,
// and no number from them appears on screen.
import * as THREE from 'three';
import { COLORS, ghostBox, dashedBox, flowLine, arrowHead } from '../lib/parts.js';

export async function buildInset() {
  const W = 20, D = 14;
  const g = new THREE.Group();
  const anchors = {};
  const parts = {};

  // hall shell, cut away: floor, back wall and left wall only
  ghostBox(g, W - 2, 0.3, D - 2, 0, 0, 0);
  ghostBox(g, W - 2, 7, 0.3, 0, 0.3, -D / 2 + 1.15);
  ghostBox(g, 0.3, 7, D - 2, -W / 2 + 1.15, 0.3, 0);

  // two rows of racks facing a shared aisle (count not disclosed)
  const rack = { w: 0.6, h: 2.2, d: 1.2 };
  const rowsZ = [-1.6, 1.6];
  const xs = [];
  for (let i = 0; i < 12; i++) xs.push(-6.6 + i * (rack.w + 0.55));
  for (const z of rowsZ) for (const x of xs) dashedBox(g, rack.w, rack.h, rack.d, x, 0.3, z, { width: 1.3, dash: 0.25, gap: 0.18 });
  // the one rack the story follows: front row, drawn heavier
  const fx = xs[7], fz = rowsZ[1];
  dashedBox(g, rack.w + 0.08, rack.h + 0.08, rack.d + 0.08, fx, 0.26, fz, { width: 2.6, dash: 0.25, gap: 0.16 });
  anchors.rack = new THREE.Vector3(fx, 1.6, fz + rack.d / 2);

  // E: overhead busway in from the left wall, down into the rack
  const busY = 3.4;
  parts.e = flowLine(g, [new THREE.Vector3(-W / 2 + 1.2, busY, fz), new THREE.Vector3(fx, busY, fz), new THREE.Vector3(fx, 2.55, fz)], COLORS.input, { width: 4, dashSize: 0.5, gapSize: 0.3 });
  anchors.power = new THREE.Vector3(-3.5, busY, fz);

  // W: closed loop pipe along the row and back out through the back wall (claimed)
  const pY = 4.3;
  parts.w = flowLine(g, [
    new THREE.Vector3(fx - 0.9, pY, -D / 2 + 1.3), new THREE.Vector3(fx - 0.9, pY, fz), new THREE.Vector3(fx - 0.9, 2.5, fz),
    new THREE.Vector3(fx + 0.9, 2.5, fz), new THREE.Vector3(fx + 0.9, pY, fz), new THREE.Vector3(fx + 0.9, pY, -D / 2 + 1.3),
  ], COLORS.input, { width: 4, dashSize: 1.2, gapSize: 0.5 });
  anchors.water = new THREE.Vector3(fx + 0.9, pY, -2.5);

  // H: heat rises from the rack and leaves (cooling plant not disclosed, so dashed)
  const hb = new THREE.Vector3(fx + 0.15, 2.7, fz), ht = new THREE.Vector3(fx + 0.15, 9.2, fz);
  parts.h = flowLine(g, [hb, ht], COLORS.burden, { width: 3.6, dashSize: 0.45, gapSize: 0.3 });
  arrowHead(g, ht.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Vector3(0, 1, 0), 0.7, COLORS.burden);
  anchors.heat = new THREE.Vector3(fx + 0.15, 7.6, fz);

  // D: compute leaves upward, through the open roof
  const db = new THREE.Vector3(fx - 0.15, 2.7, fz), dt = new THREE.Vector3(fx - 0.15, 11.5, fz);
  flowLine(g, [db, dt], COLORS.compute, { width: 2.4 });
  arrowHead(g, dt.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Vector3(0, 1, 0), 0.7, COLORS.compute);
  anchors.compute = new THREE.Vector3(fx - 0.15, 10.2, fz);

  return {
    group: g, anchors, parts, denom: 50, w: W, d: D, places: [],
    scaleBar: { length: 5, label: { first: '1', last: '5 m' } },
    refs: [],
  };
}
