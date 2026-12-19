// The Van Wert story: where each scale model sits on the table, and what each scroll step shows.
// Layout and scene state only. All wording is in text/<version>.json (shared) and cases/van-wert/text/<version>.json (this case), all values in cases/van-wert/case.json.
import { buildPlate0 } from '../../scenes/plate0.js';
import { buildInset } from '../../scenes/inset.js';
import { buildPlate1 } from '../../scenes/plate1.js';
import { buildPlate2 } from '../../scenes/plate2.js';
import { buildPlate3 } from '../../scenes/plate3.js';
import { buildPlate4 } from '../../scenes/plate4.js';
import { buildPlate5 } from '../../scenes/plate5.js';
import { buildPlate6 } from '../../scenes/plate6.js';

// This case's derived map values (site centroid, distances), built by scripts/build-geo.mjs.
// The build inlines every loadJSON literal it finds, so keep the path written out in full.
export const GEO_META = './data/geo/meta.json';

// Plates in a row on one table, model meters from the table's origin. textKey names the
// text block that holds each plate's place names and plinth label.
export const PLATES = {
  p0: { build: buildPlate0, x: 0, z: 0, textKey: 'frame0' },
  // nothing inside the hall is disclosed: a ghost shell and dashed racks
  inset: { build: buildInset, x: 1.3, z: 0.62, textKey: 's4', opts: { shell: 'projected', racks: 'unknown' } },
  p1: { build: buildPlate1, x: 2.6, z: 0, textKey: 'frame1' },
  p2: { build: buildPlate2, x: 3.95, z: 0, textKey: 'frame2' },
  p3: {
    build: buildPlate3, x: 5.25, z: 0, textKey: 'frame3',
    // the shared PJM plate, set up for Van Wert: one AEP package serving three load centers
    opts: {
      drums: ['Toledo', 'Columbus', 'Dayton', 'Cincinnati', 'Cleveland', 'Fort Wayne', 'Indianapolis', 'Defiance'],
      // load needs in MW, as projected columns: [bottom, top, opacity]. Van Wert stacks 2028 and 2031.
      columns: (f) => {
        const n28 = f.load_need_2028.value, n31 = f.load_need_2031.value;
        const [limaLo, limaHi] = String(f.lima_need.value).split(/\s*to\s*/).map(Number);
        return [
          { at: 'site', segs: [[0, n28, 0.78], [n28 + 15, n28 + n31, 0.55]] },
          { at: 'Lima', segs: [[0, limaLo, 0.78], [limaLo + 15, limaHi, 0.4]] },
          { at: 'Findlay', segs: [[0, f.findlay_need.value, 0.78]] },
        ];
      },
      hull: ['site', 'Lima', 'Findlay'],
      // basin, unconfirmed: Van Wert -> Defiance (Auglaize meets the Maumee) -> Toledo -> Lake Erie
      basin: [['site', 1800], ['Defiance', 1800], ['Toledo', 1800], [[-83.25, 41.78], 400]],
      airshed: { between: ['site', 'Lima'], rx: 82000, rz: 62000 },
      marks: [
        { key: 'vanwert', at: 'site', home: true, dx: -58, dy: 10, cls: 'big' },
        { key: 'lima', at: 'Lima', dx: 30, dy: 18, cls: 'big' },
        { key: 'findlay', at: 'Findlay', dx: 36, dy: 6, cls: 'big' },
      ],
      cities: ['Toledo', 'Fort Wayne', 'Columbus', 'Cleveland', 'Cincinnati', 'Dayton', 'Indianapolis'],
    },
  },
  p4: {
    build: buildPlate4, x: 6.6, z: 0, textKey: 'frame4',
    // Ohio's rule layers, lowest first, each drawn by its fact's status
    opts: { home: 'vanwert', layers: [{ fact: 'puco_min_demand', key: 'puco' }, { fact: 'dcste_pause', key: 'dcste' }, { fact: 'hb646', key: 'hb646' }, { fact: 'opsb_26_0276', key: 'opsb' }] },
  },
  p5: { build: buildPlate5, x: 7.95, z: 0, textKey: 'frame5', opts: { home: 'vanwert' } },
  p6: { build: buildPlate6, x: 9.35, z: 0, textKey: 'frame6' },
};
export const BUILD_ORDER = ['p0', 'inset', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

// cam: az, el in degrees; dist in model meters; target relative to the plate center
// (or targetAnchor, an anchor of that plate). state: scene switches for Plate 0, from 0 to 1.
// callouts: Tribune-style labels. text comes from story.<id>.callouts or frameN.labels.
// pos: where the box sits relative to the anchor (n, s, e, w, ne, nw, se, sw).
export const STEPS = [
  { id: 'intro', plate: 'p0', cam: { az: 16, el: 50, dist: 7.6 }, state: {} },
  {
    id: 's1', plate: 'p0', cam: { az: 16, el: 44, dist: 6.8 }, state: { frame: 1 }, tokens: ['n', 'L'],
    callouts: [{ key: 'boundary', anchor: 'boundary', tokens: ['n'], color: 'ink', facts: ['site_area_annexed', 'annexation_date', 'parcel_boundaries'], pos: 'ne' }],
  },
  {
    id: 's2', plate: 'p0', cam: { az: 12, el: 48, dist: 6.8 }, state: { frame: 1, money: 1 }, tokens: ['K', 'L', 'R'], chart: true,
    interp: { from: 'frame0', tokens: ['K', 'L', 'R'] },
    callouts: [{ key: 'boundary', anchor: 'boundary', tokens: ['K'], color: 'money', facts: ['owner'], pos: 'ne' }],
  },
  {
    id: 's3', plate: 'p0', cam: { az: 18, el: 40, dist: 6.6 }, state: { frame: 1, build: 1 }, tokens: ['E', 'W', 'M', 'H', 'C'],
    callouts: [
      { key: 'power', anchor: 'power', tokens: ['E'], color: 'in', facts: ['load_need_2028'], pos: 'nw' },
      { key: 'water', anchor: 'water', tokens: ['W'], color: 'in', facts: ['initial_fill'], pos: 'sw' },
      { key: 'heat', anchor: 'heat', tokens: ['H', 'C'], color: 'out', facts: ['cooling_units', 'backup_generators'], pos: 'ne' },
    ],
  },
  {
    id: 's4', plate: 'inset', cam: { az: 22, el: 24, dist: 1.75, target: [0.01, 0.07, 0] }, state: { frame: 1, build: 1, compute: 1 },
    tokens: ['D', 'E', 'W', 'M', 'K', 'L', 'H'],
    callouts: [
      { key: 'compute', anchor: 'compute', tokens: ['D'], color: 'ink', facts: ['tenant'], pos: 'nw' },
      { key: 'heat', anchor: 'heat', tokens: ['H'], color: 'out', facts: ['cooling_units'], pos: 'ne' },
      { key: 'power', anchor: 'power', tokens: ['E'], color: 'in', facts: ['contracted_mw'], pos: 'w' },
      { key: 'rack', anchor: 'rack', tokens: ['M'], color: 'ink', facts: ['rack_count', 'chip_sourcing'], pos: 'se' },
    ],
  },
  {
    id: 's5', plate: 'p0', cam: { az: 26, el: 40, dist: 2.6, targetAnchor: 'hall', lift: 0.03 }, state: { frame: 1, build: 1, compute: 1, cool: 1 },
    tokens: ['W', 'H'],
    callouts: [
      { key: 'loop', anchor: 'loop', tokens: ['W'], color: 'in', facts: ['cooling_type', 'initial_fill'], pos: 'sw' },
      { key: 'fans', anchor: 'fans', tokens: ['H'], color: 'out', facts: ['cooling_units'], pos: 'ne' },
    ],
  },
  {
    id: 's6', plate: 'p1', cam: { az: 14, el: 44, dist: 3.9 }, state: { frame: 1, build: 1, compute: 1, fiscal: 1 }, tokens: ['L', 'R'],
    interp: { tokens: ['R'] },
    callouts: [
      { key: 'site', anchor: 'site', tokens: ['L'], color: 'ink', facts: ['site_area_annexed', 'annexation_date', 'annexed_from'], pos: 'nw' },
      { key: 'schools', anchor: 'schools', tokens: ['R'], color: 'money', facts: ['term_sheets_sent', 'pilot_terms'], pos: 'ne' },
      { key: 'city', anchor: 'city', tokens: ['R'], color: 'money', facts: ['vantage_gift', 'n2n_pledge'], pos: 'sw' },
    ],
  },
  {
    id: 's7', plate: 'p1', cam: { az: 20, el: 40, dist: 3.7, target: [-0.02, 0, 0.01] }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1 }, tokens: ['S', 'P'], chart: true,
    interp: { tokens: ['S', 'P'] },
    callouts: [
      { key: 'council', anchor: 'council', tokens: ['S', 'P'], color: 'ink', facts: ['council_vote', 'council_abstainer'], pos: 'nw' },
      { key: 'annex684', anchor: 'hearing684', tokens: ['P'], color: 'ink', facts: ['annex_684', 'hearing_684', 'annex_684_vote', 'annex_684_buyer'], pos: 'ne' },
    ],
  },
  {
    id: 's8', plate: 'p2', from: 'frame2', cam: { az: 10, el: 46, dist: 3.6 }, state: { frame: 1, build: 1, compute: 1 }, tokens: ['n'],
    interp: { from: 'frame2', tokens: ['L', 'E'] },
    callouts: [
      { key: 'fw', anchor: 'fw', tokens: ['L'], color: 'ink', facts: ['dist_fort_wayne'], pos: 'nw' },
      { key: 'ties', anchor: 'ties', tokens: ['E'], color: 'in', facts: ['maddox_ties', 'tie_routes'], pos: 'ne' },
      { key: 'lima', anchor: 'lima', tokens: ['E'], color: 'ink', facts: ['dist_lima', 'lima_need'], pos: 'se' },
    ],
  },
  {
    id: 's9', plate: 'p3', from: 'frame3', cam: { az: 8, el: 48, dist: 3.4 }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1, commons: 1 }, tokens: ['E', 'W'],
    interp: { from: 'frame3', tokens: ['Δ', 'C'] },
    callouts: [
      { key: 'package', anchor: 'package', tokens: ['Δ'], color: 'out', facts: ['pjm_package_cost', 'pjm_in_service'], pos: 'ne' },
      { key: 'commons', anchor: 'airshed', tokens: ['W', 'C'], color: 'out', facts: ['basin', 'carbon'], pos: 'nw' },
      { key: 'whopays', anchor: 'whopays', tokens: ['Δ'], color: 'out', facts: ['qts_funds_energy', 'cost_allocation'], pos: 'se' },
    ],
  },
  {
    id: 's10', plate: 'p4', from: 'frame4', cam: { az: 4, el: 38, dist: 3.7, target: [0.09, 0.08, 0] }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1, commons: 1, rules: 1 },
    interp: { from: 'frame4', tokens: ['E', 'P'] },
    callouts: [
      { key: 'opsb', anchor: 'opsb', tokens: ['P'], color: 'ink', facts: ['opsb_filing_target', 'opsb_26_0276'], pos: 'nw' },
      { key: 'dcste', anchor: 'dcste', tokens: ['R'], color: 'money', facts: ['dcste_pause', 'qts_announce', 'dcste_approvals'], pos: 'w' },
      { key: 'puco', anchor: 'puco', tokens: ['Δ'], color: 'out', facts: ['puco_min_demand', 'puco_terms'], pos: 'se' },
    ],
  },
  {
    id: 's11', plate: 'p5', from: 'frame5', cam: { az: 4, el: 18, dist: 2.7, target: [0, 0.2, 0] }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1, commons: 1, rules: 1, globe: 1 },
    interp: { from: 'frame5', tokens: ['D', 'C'] },
    callouts: [
      { key: 'compute', anchor: 'compute', tokens: ['D'], color: 'ink', facts: ['tenant'], pos: 'ne' },
      { key: 'energy', anchor: 'energy', tokens: ['E'], color: 'in', facts: ['pjm_fuel_mix', 'btm_gas'], pos: 'sw' },
      { key: 'carbon', anchor: 'carbon', tokens: ['C'], color: 'out', facts: ['carbon'], pos: 'se' },
    ],
  },
  {
    id: 's12', plate: 'p6', cam: { az: 14, el: 30, dist: 2.75, target: [-0.035, -0.14, 0.02] }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1, commons: 1, rules: 1, globe: 1, stack: 1 },
    callouts: [],
  },
  {
    id: 'close', plate: 'p6', from: 'frame6', cam: { az: 0, el: 89.9, dist: 2.7 }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1, commons: 1, rules: 1, globe: 1, stack: 1 }, field: 1,
    interp: { from: 'frame6', tokens: ['R', 'S', 'P'] },
    callouts: [
      { key: 'reinforcing', anchor: 'reinforcing', tokens: ['R'], color: 'money', facts: ['annex_684', 'annex_156', 'annex_684_buyer'], pos: 'sw' },
      { key: 'balancing', anchor: 'balancing', tokens: ['S', 'P'], color: 'ink', facts: ['petition_valid', 'petition_needed'], pos: 'se' },
    ],
  },
];
