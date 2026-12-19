// Frame 3: Plate 3, Megaregional commons, 1:1,000,000.
import { runFrame } from '../lib/stage.js';
import { buildPlate3 } from '../scenes/plate3.js';

runFrame({
  textKey: 'frame3',
  build: buildPlate3,
  cam: { az: 8, el: 46, dist: 3.7, fov: 24, shiftY: 30 },
  interpTokens: ['Δ', 'C'],
  labels: [
    { key: 'loads', tokens: ['E'], color: 'var(--in)', facts: ['load_need_2028', 'load_need_2031', 'lima_need', 'findlay_need'], x: 56, y: 262 },
    { key: 'package', tokens: ['Δ'], color: 'var(--out)', facts: ['pjm_package_cost', 'pjm_in_service'], x: 806, y: 262 },
    { key: 'whopays', tokens: ['Δ'], color: 'var(--out)', facts: ['qts_funds_energy', 'cost_allocation'], x: 806, y: 760 },
    { key: 'basin', tokens: ['W'], color: 'var(--in)', facts: ['basin'], x: 430, y: 262 },
    { key: 'airshed', tokens: ['C'], color: 'var(--out)', facts: ['carbon'], x: 56, y: 790 },
  ],
});
