// Frame 6: the closing view. Straight above the table, on a grayscale field, the six scale models read as the six
// STF rings (after Fig. 1 of the framework). Rings are evenly spaced, not to scale; each carries the
// ratio of its scale model. Flows follow the framework's central asymmetry: inputs converge on the node,
// compute leaves, burdens pool at the commons, rents stay in the locale only if the deal holds them.
import * as THREE from 'three';
import { COLORS, flowLine, ring, arrowHead } from '../lib/parts.js';

// Grayscale field: rings and neutral lines in dark gray; flow colors kept for inputs, burdens and rents.
const LINE = 0x3a3a3c;

export const RADII = [0.07, 0.135, 0.2, 0.265, 0.33, 0.395];

export async function buildPlate6() {
  const g = new THREE.Group();
  const anchors = {};
  const y = 0;
  const P = (r, deg, yy = y) => { const a = THREE.MathUtils.degToRad(deg); return new THREE.Vector3(Math.cos(a) * r, yy, -Math.sin(a) * r); };

  // the six rings; the commons ring is drawn as the band where burdens pool
  RADII.forEach((r, i) => ring(g, 0, 0, r, y, LINE, { width: i === 0 ? 2.4 : 1.3, opacity: i === 0 ? 1 : 0.62, segments: 220 }));
  // node core
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.018, 48), new THREE.MeshBasicMaterial({ color: LINE }));
  core.rotation.x = -Math.PI / 2; g.add(core);

  // inputs K E W M L: blue, from beyond the outer ring, converging on the node (left side)
  const inputs = ['K', 'E', 'W', 'M', 'L'];
  inputs.forEach((t, i) => {
    const deg = 146 + i * 17;
    const a = P(0.43, deg), b = P(0.03, deg);
    flowLine(g, [a, b], COLORS.input, { width: 2.2, halo: false });
    arrowHead(g, b, b.clone().sub(a), 0.016, COLORS.input);
    anchors['in' + t] = P(0.452, deg);
  });

  // D: compute exits, a black line leaving past the outer ring (top)
  const d0 = P(0.03, 54), d1 = P(0.44, 54);
  flowLine(g, [d0, d1], COLORS.compute, { width: 2.6, halo: false });
  arrowHead(g, d1, d1.clone().sub(d0), 0.02, COLORS.compute);
  anchors.D = P(0.468, 54);

  // H C Δ: burdens pool at the commons, an orange band on ring 3 (right side), fed from the node
  const arc = [];
  for (let k = 0; k <= 80; k++) arc.push(P(RADII[3], -62 + (k / 80) * 124));
  flowLine(g, arc, COLORS.burden, { width: 9, halo: false, opacity: 0.9 });
  ['H', 'C', 'Δ'].forEach((t, i) => {
    const deg = -26 + i * 26;
    const a = P(0.03, deg), b = P(RADII[3] - 0.012, deg);
    flowLine(g, [a, b], COLORS.burden, { width: 1.8, halo: false, dashSize: 0.008, gapSize: 0.006 });
    arrowHead(g, b, b.clone().sub(a), 0.014, COLORS.burden);
    anchors['b' + t] = P(RADII[3] + 0.03, deg);
  });

  // R: rents, a gold band on the locale ring (bottom), "if its deal structure can hold them"
  const rArc = [];
  for (let k = 0; k <= 60; k++) rArc.push(P(RADII[1], -156 + (k / 60) * 50));
  flowLine(g, rArc, COLORS.money, { width: 7, halo: false });
  anchors.R = P(RADII[1], -131);

  // S P: sign value and politics, a dashed ring just outside the locale
  ring(g, 0, 0, RADII[1] + 0.022, y, LINE, { width: 1.4, dashed: true, dash: 0.008, gap: 0.007, segments: 220, opacity: 0.85 });
  anchors.S = P(RADII[1] + 0.022, 171.5);
  anchors.P = P(RADII[1] + 0.022, 188.5);

  // P7: two loops as circular arrows. Reinforcing (gold, solid) right of the locale; balancing (gray, dashed) left.
  // each loop has a small runner that circles it in the scroll (the still shows it at rest)
  const runners = [];
  const loop = (cx, cz, r, color, dashed, speed) => {
    const pts = [];
    for (let k = 0; k <= 60; k++) { const a = THREE.MathUtils.degToRad(20 + (k / 60) * 300); pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz - Math.sin(a) * r)); }
    flowLine(g, pts, color, { width: 2.4, halo: false, ...(dashed ? { dashSize: 0.007, gapSize: 0.006 } : {}) });
    const end = pts[pts.length - 1], prev = pts[pts.length - 3];
    arrowHead(g, end, end.clone().sub(prev), 0.014, color);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 24), new THREE.MeshBasicMaterial({ color }));
    dot.rotation.x = -Math.PI / 2;
    dot.position.copy(pts[0]).setY(y + 0.001);
    g.add(dot);
    runners.push({ dot, pts, t: 0, speed });
  };
  const rl = P(0.362, -130), bl = P(0.362, -50);
  loop(rl.x, rl.z, 0.03, COLORS.money, false, 0.32);
  loop(bl.x, bl.z, 0.03, LINE, true, 0.2);   // the balancing loop runs slower: it has not closed
  anchors.reinforcing = rl.clone();
  anchors.balancing = bl.clone();

  // ring names along the top, Van Wert notes along the bottom (screen space handled by the overlay)
  const names = RADII.map((r, i) => ({ key: 'ring' + i, a: P(r, 90).add(new THREE.Vector3(0, 0, 0.0)), dy: -9, dx: 0, cls: 'ringname' }));
  const notes = RADII.map((r, i) => ({ key: 'note' + i, a: P(r, -90), dy: 10, cls: 'ringnote' }));
  const toks = [
    ...inputs.map((t) => ({ token: t, a: anchors['in' + t] })),
    { token: 'D', a: anchors.D },
    ...['H', 'C', 'Δ'].map((t) => ({ token: t, a: anchors['b' + t] })),
    { token: 'R', a: P(RADII[1], -160) },
    { token: 'S', a: anchors.S }, { token: 'P', a: anchors.P },
  ];
  const keys = [
    { key: 'dOut', a: P(0.468, 54), dx: 74, dy: 0, cls: 'keynote' },
  ];

  // advance the runners along their loops (dt in seconds); returns true while animating
  const tick = (dt) => {
    for (const r of runners) {
      r.t = (r.t + dt * r.speed) % 1;
      const f = r.t * (r.pts.length - 1), i = Math.floor(f);
      r.dot.position.copy(r.pts[i]).lerp(r.pts[Math.min(i + 1, r.pts.length - 1)], f - i).setY(y + 0.001);
    }
    return true;
  };

  return {
    group: g, anchors, tick, denom: 1, w: 1, d: 1, plinth: false,
    places: [...names, ...notes, ...toks, ...keys],
    refs: [],
  };
}
