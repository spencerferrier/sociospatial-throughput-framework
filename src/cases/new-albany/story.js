// The New Albany story (Meta Prometheus): where each scale model sits on the table, and what each scroll
// step shows. Layout and scene state only. All wording is in text/<version>.json (shared) and
// cases/new-albany/text/<version>.json (this case), all values in cases/new-albany/case.json.
import { buildPlate0 } from '../../scenes/new-albany-plate0.js';
import { buildInset } from '../../scenes/inset.js';
import { buildPlate1 } from '../../scenes/new-albany-plate1.js';
import { buildPlate2 } from '../../scenes/new-albany-plate2.js';
import { buildPlate3 } from '../../scenes/plate3.js';
import { buildPlate4 } from '../../scenes/plate4.js';
import { buildPlate5 } from '../../scenes/plate5.js';
import { buildPlate6 } from '../../scenes/plate6.js';

// This case's derived map values (centroid of Meta's mapped sites, distances), built by
// scripts/build-geo-new-albany.mjs. Keep the path written out in full, so the build can inline it.
export const GEO_META = './cases/new-albany/geo/meta.json';

export const PLATES = {
  p0: { build: buildPlate0, x: 0, z: 0, textKey: 'frame0' },
  // the tents: Meta names the structures and the racks, so the shell and racks are claimed
  inset: { build: buildInset, x: 1.3, z: 0.62, textKey: 's4', opts: { shell: 'tent', racks: 'claimed' } },
  p1: { build: buildPlate1, x: 2.6, z: 0, textKey: 'frame1' },
  p2: { build: buildPlate2, x: 3.95, z: 0, textKey: 'frame2' },
  p3: {
    build: buildPlate3, x: 5.25, z: 0, textKey: 'frame3',
    // the shared PJM plate, set up for New Albany: AEP's new delivery points at Corridor and Curleys, and the 244 MW point
    opts: {
      drums: ['Toledo', 'Columbus', 'Dayton', 'Cincinnati', 'Cleveland', 'Fort Wayne', 'Indianapolis', 'Lima'],
      // load needs in MW as projected columns, stacked at the site: [bottom, top, opacity]
      columns: (f) => {
        const a = f.delivery_429.value, b = f.delivery_244.value, c = f.delivery_curleys.value;
        return [{ at: 'site', segs: [[0, a, 0.78], [a + 15, a + b, 0.6], [a + b + 30, a + b + c, 0.42]] }];
      },
      // the load's share of the zone's grid cost: a disc under the columns, schematic
      hull: ['site'], hullPad: 30000,
      // basin, unconfirmed: Blacklick Creek and Big Walnut Creek to the Scioto, then the Ohio River
      basin: [['site', 1800], [[-82.95, 39.84], 1800], [[-82.94, 39.60], 1800], [[-82.98, 39.33], 1800], [[-82.99, 38.76], 400]],
      basinAnchor: 30,
      // Columbus ozone maintenance area: ring schematic
      airshed: { between: ['site', 'Columbus'], t: 0.5, rx: 70000, rz: 56000, anchorAt: 60 },
      marks: [
        { key: 'newalbany', at: 'site', home: true, dx: 40, dy: -8, cls: 'big' },
      ],
      cities: ['Toledo', 'Fort Wayne', 'Columbus', 'Cleveland', 'Cincinnati', 'Dayton', 'Indianapolis', 'Lima'],
    },
  },
  p4: {
    build: buildPlate4, x: 6.6, z: 0, textKey: 'frame4',
    opts: { home: 'newalbany', layers: [{ fact: 'puco_min_demand', key: 'puco' }, { fact: 'hb15', key: 'hb15' }, { fact: 'opsb_cases', key: 'opsb' }, { fact: 'dcste_pause', key: 'dcste' }, { fact: 'hb646', key: 'hb646' }] },
  },
  p5: {
    build: buildPlate5, x: 7.95, z: 0, textKey: 'frame5',
    // the makers' plants for these turbine, engine, and chip models (city locations), not where these units were built
    opts: {
      home: 'newalbany',
      makers: [
        { key: 'solar', at: [-117.16, 32.72], kind: 'turbines' },
        { key: 'cat', at: [-86.88, 40.42], kind: 'turbines' },
        { key: 'siemens', at: [-0.54, 53.23], kind: 'turbines' },
        { key: 'tsmc', at: [-112.07, 33.45], kind: 'chips' },
        { key: 'wistron', at: [-97.33, 32.76], kind: 'chips' },
        { key: 'foxconn', at: [-95.37, 29.76], kind: 'chips' },
      ],
    },
  },
  p6: { build: buildPlate6, x: 9.35, z: 0, textKey: 'frame6' },
};
export const BUILD_ORDER = ['p0', 'inset', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

const ALL = { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1, commons: 1, rules: 1, globe: 1 };
export const STEPS = [
  { id: 'intro', plate: 'p0', cam: { az: 16, el: 50, dist: 7.6 }, state: {} },
  {
    id: 's1', plate: 'p0', cam: { az: 16, el: 44, dist: 6.8 }, state: { frame: 1 }, tokens: ['n', 'L'],
    callouts: [
      { key: 'boundary', anchor: 'boundary', tokens: ['n'], color: 'ink', facts: ['node_mapped_area', 'parcels'], pos: 'ne' },
      { key: 'colo', anchor: 'colo', tokens: ['D'], color: 'ink', facts: ['colo_tenants'], pos: 'nw' },
    ],
  },
  {
    id: 's2', plate: 'p0', cam: { az: 12, el: 48, dist: 6.8 }, state: { frame: 1, money: 1 }, tokens: ['K', 'L', 'R'], chart: true,
    interp: { from: 'frame0', tokens: ['K', 'L', 'R'] },
    callouts: [{ key: 'boundary', anchor: 'boundary', tokens: ['K'], color: 'money', facts: ['operator', 'land_first_five', 'first_breaks'], pos: 'ne' }],
  },
  {
    id: 's3', plate: 'p0', cam: { az: 18, el: 40, dist: 6.6 }, state: { frame: 1, build: 1 }, tokens: ['E', 'M', 'C'],
    interp: { tokens: ['E', 'M'] },
    callouts: [
      { key: 'power', anchor: 'power', tokens: ['E'], color: 'in', facts: ['green_chapel', 'green_chapel_max'], pos: 'nw' },
      { key: 'plant', anchor: 'plant', tokens: ['E', 'C'], color: 'in', facts: ['socrates_south_mw', 'socrates_south_service', 'socrates_south_turbines', 'plato_south_units'], pos: 'se' },
      { key: 'tents', anchor: 'tents', tokens: ['M'], color: 'ink', facts: ['tents_south', 'tents_claim'], pos: 'sw' },
    ],
  },
  {
    id: 's4', plate: 'inset', cam: { az: 22, el: 24, dist: 1.75, target: [0.01, 0.07, 0] }, state: { frame: 1, build: 1, compute: 1 },
    tokens: ['D', 'E', 'W', 'M', 'K', 'L', 'H'],
    callouts: [
      { key: 'compute', anchor: 'compute', tokens: ['D'], color: 'ink', facts: ['tenant', 'training_claim'], pos: 'nw' },
      { key: 'heat', anchor: 'heat', tokens: ['H'], color: 'out', facts: ['rack_heat_claim'], pos: 'ne' },
      { key: 'power', anchor: 'power', tokens: ['E'], color: 'in', facts: ['meta_mw'], pos: 'w' },
      { key: 'rack', anchor: 'rack', tokens: ['M'], color: 'ink', facts: ['racks_claim', 'chips_epoch'], pos: 'se' },
    ],
  },
  {
    id: 's5', plate: 'p0', cam: { az: 26, el: 40, dist: 2.6, targetAnchor: 'hall', lift: 0.03 }, state: { frame: 1, build: 1, compute: 1, cool: 1 },
    tokens: ['E', 'W', 'H', 'C'], chart: true,
    callouts: [
      { key: 'loop', anchor: 'loop', tokens: ['W'], color: 'in', facts: ['cooling_claim', 'zero_water'], pos: 'sw' },
      { key: 'fans', anchor: 'fans', tokens: ['H'], color: 'out', facts: ['heat_load', 'dry_coolers'], pos: 'nw' },
      { key: 'exhaust', anchor: 'exhaust', tokens: ['C'], color: 'out', facts: ['exhaust_seen', 'plato_south_nox', 'emissions'], pos: 'ne' },
    ],
  },
  {
    id: 's6', plate: 'p1', cam: { az: 14, el: 44, dist: 3.9 }, state: { frame: 1, build: 1, compute: 1, fiscal: 1 }, tokens: ['L', 'R'],
    interp: { tokens: ['R'] },
    callouts: [
      { key: 'site', anchor: 'site', tokens: ['L'], color: 'ink', facts: ['abatement', 'state_exemption'], pos: 'ne' },
      { key: 'schools', anchor: 'schools', tokens: ['R'], color: 'money', facts: ['licking_heights'], pos: 'se' },
      { key: 'city', anchor: 'city', tokens: ['R'], color: 'money', facts: ['city_dc_revenue', 'city_dc_share'], pos: 'sw' },
    ],
  },
  {
    id: 's7', plate: 'p1', cam: { az: 20, el: 40, dist: 3.7, target: [0.02, 0, -0.04] }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1 }, tokens: ['S', 'P', 'E'], chart: true,
    interp: { tokens: ['S', 'P'] },
    callouts: [
      { key: 'hearing', anchor: 'hearing', tokens: ['P'], color: 'ink', facts: ['hearing_for', 'hearing_against', 'neo_opsb', 'neo_vote', 'neo_approved'], pos: 'ne' },
      { key: 'council', anchor: 'council', tokens: ['P'], color: 'ink', facts: ['council_votes', 'local_opposition', 'noise_complaints'], pos: 'sw' },
      { key: 'north', anchor: 'tentsNorth', tokens: ['E', 'M'], color: 'in', facts: ['tents_north', 'socrates_north_partial', 'green_chapel_end'], pos: 'nw' },
    ],
  },
  {
    id: 's8', plate: 'p2', from: 'frame2', cam: { az: 10, el: 46, dist: 3.6 }, state: { frame: 1, build: 1, compute: 1 }, tokens: ['n'],
    interp: { from: 'frame2', tokens: ['L', 'P'] },
    callouts: [
      { key: 'columbus', anchor: 'columbus', tokens: ['L'], color: 'ink', facts: ['dist_columbus'], pos: 'sw' },
      { key: 'bans', anchor: 'pataskala', tokens: ['P'], color: 'ink', facts: ['ban_sunbury', 'ban_pataskala', 'ban_granville'], pos: 'se' },
      { key: 'site', anchor: 'site', tokens: ['n'], color: 'ink', facts: ['epoch_fac_nov26', 'atlas_load'], pos: 'nw' },
    ],
  },
  {
    id: 's9', plate: 'p3', from: 'frame3', cam: { az: 8, el: 48, dist: 3.4 }, state: { frame: 1, build: 1, compute: 1, fiscal: 1, contest: 1, commons: 1 }, tokens: ['E', 'W'],
    interp: { from: 'frame3', tokens: ['Δ', 'C'] },
    callouts: [
      { key: 'loads', anchor: 'loads', tokens: ['E'], color: 'in', facts: ['delivery_429', 'delivery_curleys', 'delivery_244', 'delivery_date'], pos: 'ne' },
      { key: 'commons', anchor: 'airshed', tokens: ['W', 'C'], color: 'out', facts: ['basin', 'sewer', 'ozone', 'neo_nox'], pos: 'nw' },
      { key: 'whopays', anchor: 'whopays', tokens: ['Δ'], color: 'out', facts: ['cost_allocation', 'gc_cost_claim'], pos: 'se' },
    ],
  },
  {
    id: 's10', plate: 'p4', from: 'frame4', cam: { az: 4, el: 38, dist: 4.1, target: [0.09, 0.12, 0] }, state: { ...ALL, globe: 0 },
    interp: { from: 'frame4', tokens: ['E', 'P'] },
    callouts: [
      { key: 'opsb', anchor: 'opsb', tokens: ['P'], color: 'ink', facts: ['opsb_cases', 'socrates_south_approved', 'socrates_north_approved', 'neo_approved'], pos: 'nw' },
      { key: 'hb15', anchor: 'hb15', tokens: ['E'], color: 'in', facts: ['hb15'], pos: 'w' },
      { key: 'hb646', anchor: 'hb646', tokens: ['R', 'E'], color: 'money', facts: ['hb646', 'hb646_power', 'hb646_existing', 'hb646_status'], pos: 'ne' },
      { key: 'puco', anchor: 'puco', tokens: ['Δ'], color: 'out', facts: ['puco_min_demand', 'puco_terms', 'court_appeal'], pos: 'se' },
    ],
  },
  {
    id: 's11', plate: 'p5', from: 'frame5', cam: { az: 4, el: 18, dist: 2.7, target: [0, 0.2, 0] }, state: ALL,
    interp: { from: 'frame5', tokens: ['D', 'C'] },
    callouts: [
      { key: 'compute', anchor: 'compute', tokens: ['D'], color: 'ink', facts: ['h100e', 'workloads'], pos: 'ne' },
      { key: 'energy', anchor: 'energy', tokens: ['E'], color: 'in', facts: ['pipeline', 'aristotle_south', 'gas_route'], pos: 'sw' },
      { key: 'capital', anchor: 'capital', tokens: ['K'], color: 'money', facts: ['williams_stake'], pos: 'nw' },
      { key: 'carbon', anchor: 'carbon', tokens: ['C'], color: 'out', facts: ['carbon', 'neo_ghg'], pos: 'se' },
      { key: 'chips', anchor: 'chips', tokens: ['M'], color: 'ink', facts: ['chip_makers', 'turbine_makers', 'turbine_origin'], pos: 'w' },
    ],
  },
  {
    id: 's12', plate: 'p6', cam: { az: 14, el: 30, dist: 2.75, target: [-0.035, -0.14, 0.02] }, state: { ...ALL, stack: 1 },
    callouts: [],
  },
  {
    id: 'close', plate: 'p6', from: 'frame6', cam: { az: 0, el: 89.9, dist: 2.7 }, state: { ...ALL, stack: 1 }, field: 1,
    interp: { from: 'frame6', tokens: ['R', 'S', 'P'] },
    callouts: [
      { key: 'reinforcing', anchor: 'reinforcing', tokens: ['R'], color: 'money', facts: ['abatement', 'city_dc_share', 'socrates_mw'], pos: 'sw' },
      { key: 'balancing', anchor: 'balancing', tokens: ['S', 'P'], color: 'ink', facts: ['dcste_pause', 'ban_pataskala'], pos: 'se' },
    ],
  },
];
