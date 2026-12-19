// Frame 6: the closing view. The six scale models from above become the six STF rings.
import { runFrame } from '../lib/stage.js';
import { buildPlate6 } from '../scenes/plate6.js';

runFrame({
  textKey: 'frame6',
  build: buildPlate6,
  field: true,
  cam: { az: 0, el: 90, dist: 5.0, fov: 24, up: [0, 0, -1], shiftY: 86 },
  interpTokens: ['R', 'S', 'P'],
  labels: [
    { key: 'reinforcing', tokens: ['R', 'L'], color: 'var(--money)', facts: ['annex_684', 'annex_156', 'annex_684_buyer'], x: 56, y: 712 },
    { key: 'balancing', tokens: ['S', 'P'], color: 'var(--ink)', facts: ['petition_valid', 'petition_needed'], x: 806, y: 712 },
  ],
});
