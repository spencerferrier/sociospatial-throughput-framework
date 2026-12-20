// Plate 5, Planetary metabolic regime, 1:40,000,000. A diagram placed on a globe.
// Land from world-atlas land-110m (Natural Earth), drawn into a canvas texture with d3 (vector source,
// no photo texture). Flows of unknown origin or destination are short dashed stubs that end in the air:
// drawing an endpoint would claim a place the case file does not name. Where the case file names a maker's
// plant, a dashed arc runs from that plant; the callout names it as the maker's plant, not these units' origin.
import * as THREE from 'three';
import { feature } from 'topojson-client';
import { geoEquirectangular, geoPath, geoGraticule10 } from 'd3-geo';
import { loadJSON } from '../lib/text.js';
import { COLORS, flowLine, arrowHead } from '../lib/parts.js';

const R = 6371000;

// The case's pin label key comes from the case's story.js (PLATES.p5.opts.home).
export async function buildPlate5({ data, geoMeta, opts = {} }) {
  const land = await loadJSON('../node_modules/world-atlas/land-110m.json');
  const W = 27000000, D = 19000000;
  const g = new THREE.Group();
  const anchors = {};

  // texture: equirectangular, 4096 x 2048, flat tones only
  const cv = document.createElement('canvas');
  cv.width = 4096; cv.height = 2048;
  const cx = cv.getContext('2d');
  const pr = geoEquirectangular().scale(4096 / (2 * Math.PI)).translate([2048, 1024]);
  const path = geoPath(pr, cx);
  cx.fillStyle = '#b9c7ce'; cx.fillRect(0, 0, 4096, 2048);
  cx.beginPath(); path(geoGraticule10()); cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 2; cx.stroke();
  cx.beginPath(); path(feature(land, land.objects.land)); cx.fillStyle = '#dcdcd8'; cx.fill();
  cx.strokeStyle = 'rgba(80,80,84,.35)'; cx.lineWidth = 1.5; cx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  // globe on a short stand
  const lift = 2600000;
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), new THREE.MeshLambertMaterial({ map: tex }));
  globe.position.y = R + lift; globe.castShadow = true;
  g.add(globe);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.08, R * 0.32, lift + R * 0.2, 48), new THREE.MeshLambertMaterial({ color: 0xbdbdba }));
  stand.position.y = (lift + R * 0.2) / 2; stand.castShadow = true;
  g.add(stand);

  // lon/lat -> point on the globe, matching SphereGeometry's UV layout
  const onGlobe = ([lon, lat], r = R) => {
    const phi = THREE.MathUtils.degToRad(lon + 180), th = THREE.MathUtils.degToRad(90 - lat);
    return new THREE.Vector3(-r * Math.cos(phi) * Math.sin(th), r * Math.cos(th) + R + lift, r * Math.sin(phi) * Math.sin(th));
  };
  const vw = geoMeta.derived.site_frame_centroid;
  const P0 = onGlobe(vw);
  const center = new THREE.Vector3(0, R + lift, 0);
  const n = P0.clone().sub(center).normalize();
  const pin = new THREE.Mesh(new THREE.SphereGeometry(R * 0.028, 16, 12), new THREE.MeshBasicMaterial({ color: COLORS.compute }));
  pin.position.copy(P0); g.add(pin);

  // a local frame at the site: n (out), e (east), u (north)
  const e = new THREE.Vector3(0, 1, 0).cross(n).normalize();
  const u = n.clone().cross(e).normalize();
  const at = (a, b, c) => P0.clone().add(n.clone().multiplyScalar(a)).add(e.clone().multiplyScalar(b)).add(u.clone().multiplyScalar(c));

  // the flows, switched on in step 11 (the still frame shows them)
  const flows = new THREE.Group();
  g.add(flows);
  { const g = flows;
  // D: compute leaves, outward and up; the line goes dashed where destinations are not disclosed
  const dSolid = [P0, at(R * 0.35, 0, R * 0.25)];
  flowLine(g, dSolid, COLORS.compute, { width: 3.2 });
  const dDash = new THREE.QuadraticBezierCurve3(dSolid[1], at(R * 0.75, R * 0.1, R * 0.7), at(R * 0.9, R * 0.5, R * 1.25)).getPoints(30);
  flowLine(g, dDash, COLORS.compute, { width: 2.4, dashSize: R * 0.06, gapSize: R * 0.05 });
  arrowHead(g, dDash[dDash.length - 1], dDash[dDash.length - 1].clone().sub(dDash[dDash.length - 3]), R * 0.12, COLORS.compute);
  anchors.compute = dDash[18];

  // C: carbon to the atmosphere, not disclosed: a dashed orange shell ring around the globe and a dashed stub
  const ringPts = [];
  for (let k = 0; k <= 160; k++) {
    const a = (k / 160) * Math.PI * 2;
    ringPts.push(center.clone().add(new THREE.Vector3(Math.cos(a) * R * 1.16, Math.sin(a) * R * 0.18, Math.sin(a) * R * 1.16)));
  }
  flowLine(g, ringPts, COLORS.burden, { width: 2, dashSize: R * 0.07, gapSize: R * 0.06, halo: false });
  const cStub = [P0, at(R * 0.42, R * 0.38, -R * 0.05)];
  flowLine(g, cStub, COLORS.burden, { width: 2.6, dashSize: R * 0.05, gapSize: R * 0.04 });
  anchors.carbon = cStub[1];

  // inbound stubs of unknown origin: E (fuel mix) and M (chips), dashed, starting in the air
  const stub = (from, color) => flowLine(g, [from, P0.clone().add(from.clone().sub(P0).multiplyScalar(0.12))], color, { width: 2.6, dashSize: R * 0.05, gapSize: R * 0.04 });
  const eFrom = at(R * 0.35, -R * 0.55, -R * 0.2);
  stub(eFrom, COLORS.inputInk);
  anchors.energy = eFrom;
  if (opts.makers) {
    // the makers' plants, where a case names them (story.js PLATES.p5.opts.makers): a solid dot at each
    // plant, which is documented, and a dashed arc to the site, since which plant built these units is not
    const unit = (p) => p.clone().sub(center).normalize();
    const n0 = unit(P0);
    opts.makers.forEach(({ key, at: ll, kind }) => {
      const p1 = onGlobe(ll), n1 = unit(p1);
      const om = n0.angleTo(n1), arc = [];
      for (let k = 0; k <= 48; k++) {
        const t = k / 48;
        const d = new THREE.Vector3().addScaledVector(n1, Math.sin((1 - t) * om)).addScaledVector(n0, Math.sin(t * om)).divideScalar(Math.sin(om));
        arc.push(center.clone().add(d.multiplyScalar(R * (1.004 + Math.max(0.03, om * 0.12) * Math.sin(Math.PI * t)))));
      }
      flowLine(g, arc, COLORS.inputInk, { width: 2.2, dashSize: R * 0.03, gapSize: R * 0.025 });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(R * 0.016, 12, 10), new THREE.MeshBasicMaterial({ color: COLORS.inputInk }));
      dot.position.copy(center.clone().add(n1.clone().multiplyScalar(R * 1.004))); g.add(dot);
      anchors['maker_' + key] = dot.position.clone();
      if (kind === 'chips' && !anchors.chips) anchors.chips = arc[24];
    });
  } else {
    const mFrom = at(R * 0.3, -R * 0.35, -R * 0.55);
    stub(mFrom, COLORS.unknown);
    anchors.chips = mFrom;
  }

  // K: capital in, documented as a purchase; origin of the money is not mapped, so it enters from the air
  const kFrom = at(R * 0.5, R * 0.55, -R * 0.35);
  flowLine(g, [kFrom, P0.clone().add(kFrom.clone().sub(P0).multiplyScalar(0.1))], 0xb58f3e, { width: 3 });
  arrowHead(g, P0.clone().add(kFrom.clone().sub(P0).multiplyScalar(0.1)), P0.clone().sub(kFrom), R * 0.1, 0xb58f3e);
  anchors.capital = kFrom;
  }

  const places = [{ key: opts.home ?? 'home', home: true, a: P0.clone(), dx: -30, dy: 26, cls: 'big' }];
  return {
    group: g, anchors, update: (st) => { flows.visible = (st.globe ?? 0) > 0.5 && (st.stack ?? 0) < 0.3; }, denom: 40000000, w: W, d: D, places, topColor: COLORS.ground, clip: false,
    scaleBar: { length: 5000000, label: { first: '1,000', last: '5,000 km' } },
    refs: ['natural-earth'],
  };
}
