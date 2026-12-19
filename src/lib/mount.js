// Mount one plate on the table: scale it to model size, give it a plinth, clip it at the
// plinth edges and draw its scale bar. Shared by the still frames and the scroll engine.
import * as THREE from 'three';
import { COLORS } from './parts.js';

export const PLINTH_T = 0.045; // model meters (4.5 cm)

// offset: where the plate's center sits on the table, in model meters.
export function mountPlate(scene, plate, { x = 0, z = 0 } = {}) {
  const s = 1 / plate.denom;
  const wm = plate.w * s, dm = plate.d * s;
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const group = plate.group;
  group.scale.setScalar(s);
  root.add(group);

  let plinthFront = null, planes = null, plinth = null;
  if (plate.plinth !== false) {
    const top = new THREE.MeshLambertMaterial({ color: plate.topColor ?? COLORS.ground });
    const side = new THREE.MeshLambertMaterial({ color: COLORS.plinth });
    plinth = new THREE.Mesh(new THREE.BoxGeometry(wm, PLINTH_T, dm), [side, side, top, side, side, side]);
    plinth.position.y = -PLINTH_T / 2;
    plinth.castShadow = plinth.receiveShadow = true;
    root.add(plinth);
    plinthFront = {
      left: new THREE.Vector3(x - wm / 2, -PLINTH_T / 2, z + dm / 2),
      right: new THREE.Vector3(x + wm / 2, -PLINTH_T / 2, z + dm / 2),
    };
    if (plate.clip !== false) {
      // three.js keeps fragments where normal . p + constant >= 0 (world space)
      planes = [
        new THREE.Plane(new THREE.Vector3(1, 0, 0), wm / 2 - x), new THREE.Plane(new THREE.Vector3(-1, 0, 0), wm / 2 + x),
        new THREE.Plane(new THREE.Vector3(0, 0, 1), dm / 2 - z), new THREE.Plane(new THREE.Vector3(0, 0, -1), dm / 2 + z),
      ];
      group.traverse((o) => { if (o.material && !o.userData.noClip) [].concat(o.material).forEach((m) => { m.clippingPlanes = planes; }); });
    }
  }

  // scale bar on the plate, front-left corner, in real units
  let ticks = [];
  if (plate.scaleBar) {
    const { length, label, y: y0 = 0 } = plate.scaleBar;
    const blk = length / 5, x0 = -plate.w / 2 + plate.w * 0.03, zz = plate.d / 2 - plate.d * 0.025;
    const h = plate.d * 0.0007, dz = plate.d * 0.0065;
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(blk, h, dz), new THREE.MeshLambertMaterial({ color: i % 2 ? 0xffffff : COLORS.plinth }));
      m.position.set(x0 + blk / 2 + i * blk, y0 + h / 2 + plate.d * 0.0002, zz);
      group.add(m);
    }
    const o = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(length, h, dz)), new THREE.LineBasicMaterial({ color: COLORS.plinth }));
    o.position.set(x0 + length / 2, y0 + h / 2 + plate.d * 0.0002, zz);
    group.add(o);
    ticks = [[0, '0'], [blk, label.first], [length, label.last]].map(([dx, t]) => ({ t, p: new THREE.Vector3(x0 + dx, y0, zz - dz * 0.9) }));
  }
  root.updateMatrixWorld(true);
  return { root, group, wm, dm, plinth, plinthFront, planes, ticks, center: new THREE.Vector3(x, 0, z) };
}
