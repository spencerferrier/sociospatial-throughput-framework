// Frame 0: Plate 0, Node n, QTS Van Wert, 1:2,000. Layout only; wording in text/<version>.json.
import { runFrame } from '../lib/stage.js';
import { buildPlate0 } from '../scenes/plate0.js';

runFrame({
  textKey: 'frame0',
  build: buildPlate0,
  cam: { az: 16, el: 40, dist: 7.7, fov: 24, shiftY: 100 },
  interpTokens: ['K', 'L', 'R'],
  labels: [
    { key: 'power', tokens: ['E'], color: 'var(--in)', facts: ['norse_substation_voltage', 'line_length', 'load_need_2028'], x: 56, y: 262 },
    { key: 'compute', tokens: ['D'], color: 'var(--ink)', facts: ['tenant'], x: 556, y: 262 },
    { key: 'boundary', tokens: ['n'], color: 'var(--ink)', facts: ['site_area_annexed', 'annexation_date', 'parcel_boundaries'], x: 806, y: 262 },
    { key: 'buildings', tokens: ['M'], color: 'var(--ink)', facts: ['buildings_planned', 'first_building_target', 'building_footprints'], x: 770, y: 466 },
    { key: 'heat', tokens: ['H', 'C'], color: 'var(--out)', facts: ['cooling_units', 'backup_generators'], x: 770, y: 626 },
    { key: 'grading', tokens: ['L'], color: 'var(--in)', facts: ['excavation_area', 'stormwater_disturbance_area'], x: 610, y: 766 },
    { key: 'water', tokens: ['W'], color: 'var(--in)', facts: ['initial_fill', 'cooling_type', 'operating_water_use'], x: 56, y: 776 },
  ],
});
