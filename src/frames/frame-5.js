// Frame 5: Plate 5, Planetary metabolic regime, 1:40,000,000.
import { runFrame } from '../lib/stage.js';
import { buildPlate5 } from '../scenes/plate5.js';

runFrame({
  textKey: 'frame5',
  build: buildPlate5,
  cam: { az: 4, el: 16, dist: 3.0, fov: 24, shiftY: 56, target: [0, 0.2, 0] },
  interpTokens: ['D', 'C'],
  labels: [
    { key: 'compute', tokens: ['D'], color: 'var(--ink)', facts: ['tenant'], x: 806, y: 262 },
    { key: 'carbon', tokens: ['C'], color: 'var(--out)', facts: ['carbon'], x: 806, y: 560 },
    { key: 'capital', tokens: ['K'], color: 'var(--money)', facts: ['owner'], x: 56, y: 262 },
    { key: 'energy', tokens: ['E'], color: 'var(--in)', facts: ['pjm_fuel_mix', 'btm_gas'], x: 56, y: 470 },
    { key: 'chips', tokens: ['M'], color: 'var(--ink)', facts: ['chip_sourcing'], x: 56, y: 700 },
  ],
});
