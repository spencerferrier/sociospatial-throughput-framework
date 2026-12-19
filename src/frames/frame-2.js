// Frame 2: Plate 2, MCMR edge, 1:150,000.
import { runFrame } from '../lib/stage.js';
import { buildPlate2 } from '../scenes/plate2.js';

runFrame({
  textKey: 'frame2',
  build: buildPlate2,
  cam: { az: 10, el: 44, dist: 3.9, fov: 24, shiftY: 34 },
  interpTokens: ['L', 'E'],
  labels: [
    { key: 'fw', tokens: ['L'], color: 'var(--ink)', facts: ['dist_fort_wayne'], x: 56, y: 280 },
    { key: 'site', tokens: ['n'], color: 'var(--ink)', facts: ['line_length'], x: 430, y: 280 },
    { key: 'lima', tokens: ['E'], color: 'var(--ink)', facts: ['dist_lima', 'lima_need'], x: 806, y: 760 },
    { key: 'ties', tokens: ['E'], color: 'var(--in)', facts: ['maddox_ties', 'tie_routes'], x: 806, y: 280 },
  ],
});
