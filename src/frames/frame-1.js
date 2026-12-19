// Frame 1: Plate 1, Locale, 1:20,000.
import { runFrame } from '../lib/stage.js';
import { buildPlate1 } from '../scenes/plate1.js';

runFrame({
  textKey: 'frame1',
  build: buildPlate1,
  cam: { az: 14, el: 42, dist: 4.2, fov: 24, shiftY: 124 },
  interpTokens: ['R', 'S', 'P'],
  labels: [
    { key: 'site', tokens: ['n'], color: 'var(--ink)', facts: ['site_area_annexed', 'annexation_date', 'council_vote'], x: 56, y: 262 },
    { key: 'annex684', tokens: ['L', 'P'], color: 'var(--ink)', facts: ['annex_684', 'annex_684_buyer', 'annex_156'], x: 806, y: 262 },
    { key: 'schools', tokens: ['R'], color: 'var(--money)', facts: ['term_sheets_sent', 'pilot_terms', 'revenue_projected'], x: 806, y: 626 },
    { key: 'petition', tokens: ['S', 'P'], color: 'var(--ink)', facts: ['petition_valid', 'petition_needed'], x: 56, y: 540 },
    { key: 'reservoirs', tokens: ['W'], color: 'var(--in)', facts: ['city_source', 'reservoir_capacity', 'tthm_violation', 'tthm_limit'], x: 56, y: 720 },
  ],
});
