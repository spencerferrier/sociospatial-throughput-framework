// Frame 4: Plate 4, National policy regime, 1:5,000,000.
import { runFrame } from '../lib/stage.js';
import { buildPlate4 } from '../scenes/plate4.js';

runFrame({
  textKey: 'frame4',
  build: buildPlate4,
  cam: { az: 4, el: 36, dist: 4.0, fov: 24, shiftY: 32, target: [0.09, 0.08, 0] },
  interpTokens: ['E', 'P'],
  labels: [
    { key: 'federal', tokens: ['P'], color: 'var(--ink)', facts: ['federal_rules', 'btm_gas'], x: 56, y: 262 },
    { key: 'opsb', tokens: ['E', 'P'], color: 'var(--ink)', facts: ['opsb_filing_target', 'opsb_26_0276'], x: 806, y: 262 },
    { key: 'hb646', tokens: ['R'], color: 'var(--money)', facts: ['hb646'], x: 806, y: 420 },
    { key: 'dcste', tokens: ['R'], color: 'var(--money)', facts: ['dcste_pause', 'qts_announce', 'dcste_approvals'], x: 806, y: 534 },
    { key: 'puco', tokens: ['Δ'], color: 'var(--out)', facts: ['puco_min_demand', 'puco_terms'], x: 806, y: 728 },
  ],
});
