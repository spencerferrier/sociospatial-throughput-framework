// The stage: one table, one light rig, one camera rule and one overlay system for every frame.
// Each plate is built in real meters and scaled here to model size (1 / scale denominator),
// so all six scale models sit on the same table at about 1.2 to 1.8 m across.
import * as THREE from 'three';
import { loadJSON, textURL, endStop, fill, sourcesLine } from './text.js';
import { COLORS } from './parts.js';
import { mountPlate, PLINTH_T } from './mount.js';

export const W = 1080, H = 1350;
export { PLINTH_T };

const TOKEN_CLASS = { K: 'in', E: 'in', W: 'in', M: 'in', L: 'in', H: 'out', C: 'out', 'Δ': 'out', R: 'money', D: '', n: '', S: 'soc', P: 'soc' };
export const tok = (t) => `<span class="tok ${TOKEN_CLASS[t] || ''}">${t}</span>`;

export function swatch(status, w = 14, h = 9) {
  const r = `x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}"`;
  const svg = {
    documented: `<rect ${r} fill="#8d8a84" stroke="#2c2c2e" stroke-width="1.5"/>`,
    claimed: `<rect ${r} fill="rgba(141,138,132,.25)" stroke="#2c2c2e" stroke-width="1.5"/>`,
    projected: `<rect ${r} fill="rgba(255,255,255,.9)" stroke="#9a9a9a" stroke-width="1"/>`,
    unknown: `<rect ${r} fill="none" stroke="#3a3a3c" stroke-width="1.3" stroke-dasharray="3 2"/>`,
  }[status];
  return `<svg class="sw sw-${status}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg}</svg>`;
}

async function fontsReady() {
  await Promise.all([
    '400 16px Archivo', '700 16px Archivo', '400 16px "Space Mono"', '700 16px "Space Mono"',
    '400 16px "Source Serif 4"', '700 16px "Source Serif 4"',
  ].map((f) => document.fonts.load(f)));
  await document.fonts.ready;
}

// cfg: { textKey, build(ctx) -> plate, cam, labels, interpTokens, field, places }
// field: a flat grayscale ground for the closing diagram, in place of the table.
export async function runFrame(cfg) {
  try {
    await run(cfg);
  } catch (e) {
    console.error(e);
    window.__error = String((e && e.stack) || e);
  }
}

async function run(cfg) {
  const [data, text, geoMeta] = await Promise.all([
    loadJSON('./data/van-wert.json'), loadJSON(textURL()), loadJSON('./data/geo/meta.json'),
  ]);
  const T = text[cfg.textKey];
  const used = new Set();
  await fontsReady();
  if (cfg.field) document.body.classList.add('field');

  // ---------- renderer, scene, lights ----------
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const bg = cfg.field ? COLORS.field : COLORS.sky;
  scene.background = new THREE.Color(bg);
  if (!cfg.field) scene.fog = new THREE.Fog(bg, 5.5, 9.5);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d5cc, 1.78));
  const sun = new THREE.DirectionalLight(0xffffff, 1.52);
  sun.position.set(-0.7, 1.3, 0.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: 0.05, far: 4 });
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  if (!cfg.field) {
    const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: bg }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -PLINTH_T - 0.0005;
    scene.add(table);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.10 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -PLINTH_T;
    shadow.receiveShadow = true;
    scene.add(shadow);
  }

  // ---------- plate ----------
  const ctx = { data, text, T, geoMeta, used };
  const plate = await cfg.build(ctx);
  const mounted = mountPlate(scene, plate);
  const group = plate.group, plinthFront = mounted.plinthFront, ticks = mounted.ticks;

  // line materials need the canvas size
  scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { if (m.isLineMaterial) m.resolution.set(W, H); }); });

  // ---------- camera ----------
  const C = cfg.cam;
  const camera = new THREE.PerspectiveCamera(C.fov ?? 24, W / H, 0.05, 60);
  const az = THREE.MathUtils.degToRad(C.az), el = THREE.MathUtils.degToRad(C.el);
  const [tx, ty, tz] = C.target ?? [0, 0, 0];
  camera.position.set(tx + C.dist * Math.cos(el) * Math.sin(az), ty + C.dist * Math.sin(el), tz + C.dist * Math.cos(el) * Math.cos(az));
  if (C.up) camera.up.set(...C.up);
  camera.lookAt(tx, ty, tz);
  camera.setViewOffset(W, H, 0, C.shiftY ?? 0, W, H);
  camera.updateMatrixWorld();
  group.updateMatrixWorld(true);

  renderer.render(scene, camera);

  const toModel = (v) => group.localToWorld(v.clone());
  const toScreen = (v, model = false) => {
    const p = (model ? v.clone() : toModel(v)).project(camera);
    return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H };
  };

  // ---------- header ----------
  document.getElementById('eyebrow').textContent = T.eyebrow;
  document.getElementById('title').textContent = T.title;
  document.getElementById('deck').innerHTML = fill(T.deck, data, text, used);

  const overlay = document.getElementById('overlay');
  const svg = document.getElementById('leaders');
  const NS = 'http://www.w3.org/2000/svg';
  const addDiv = (cls, html, x, y, transform) => {
    const d = document.createElement('div');
    d.className = cls; d.innerHTML = html;
    d.style.left = x + 'px'; d.style.top = y + 'px';
    if (transform) d.style.transform = transform;
    overlay.appendChild(d);
    return d;
  };

  const fmt = (id) => fill(`{${id}}`, data, text, used);
  // ---------- place and road names ----------
  for (const pl of plate.places ?? []) {
    const sp = toScreen(pl.a);
    let tr;
    if (pl.along) {
      const b = toScreen(pl.a.clone().add(pl.along));
      let ang = Math.atan2(b.y - sp.y, b.x - sp.x) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      tr = `translate(-50%,-50%) rotate(${ang}deg)`;
    }
    const label = pl.token ? tok(pl.token) : pl.fact ? fmt(pl.fact) : T.places?.[pl.key] != null ? fill(T.places[pl.key], data, text, used) : null;
    if (label == null) throw new Error(`No text for place ${pl.key}`);
    addDiv('place ' + (pl.cls ?? ''), label, sp.x + (pl.dx ?? 0), sp.y + (pl.dy ?? 0), tr);
  }
  for (const { t, p } of ticks) {
    const sp = toScreen(p);
    addDiv('tick', t, sp.x, sp.y - 15);
  }
  if (plinthFront && T.plinth) {
    const L = toScreen(plinthFront.left, true), R = toScreen(plinthFront.right, true);
    const ang = Math.atan2(R.y - L.y, R.x - L.x) * 180 / Math.PI;
    const t = cfg.plinthLabelAt ?? 0.355;
    addDiv('plinthlab', `${T.plinth.name}  ·  ${T.plinth.scale}`, L.x + (R.x - L.x) * t, L.y + (R.y - L.y) * t, `translate(0,-50%) rotate(${ang}deg)`);
  }

  // ---------- labels with leader lines and target rings ----------
  for (const L of cfg.labels) {
    const lt = T.labels[L.key];
    const anchor = plate.anchors[L.anchor ?? L.key];
    if (!anchor) throw new Error(`No anchor for label ${L.key}`);
    const a = toScreen(anchor);
    const statuses = [...new Set(L.facts.map((id) => { if (!data.facts[id]) throw new Error('Unknown fact ' + id); return data.facts[id].status; }))];
    L.facts.forEach((id) => used.add(id));
    const box = addDiv('lab', `<div class="hd">${L.tokens.map(tok).join('')}<span class="tt">${lt.title}</span></div>` +
      `<div class="bd">${fill(lt.body, data, text, used)}</div>` +
      `<div class="chips">${statuses.map((st) => `<span class="chip">${swatch(st)}${text.status[st].name}</span>`).join('')}</div>`, L.x, L.y);
    box.style.setProperty('--c', L.color);
    if (L.w) box.style.width = L.w + 'px';
    const bw = box.offsetWidth, bh = box.offsetHeight;
    const cx = Math.max(L.x, Math.min(L.x + bw, a.x)), cy = Math.max(L.y, Math.min(L.y + bh, a.y));
    const stroke = getComputedStyle(box).borderTopColor;
    const line = document.createElementNS(NS, 'line');
    Object.entries({ x1: a.x, y1: a.y, x2: cx, y2: cy, stroke, 'stroke-width': 1.3 }).forEach(([k, v]) => line.setAttribute(k, v));
    svg.appendChild(line);
    const ringEl = document.createElementNS(NS, 'circle');
    Object.entries({ cx: a.x, cy: a.y, r: 5.5, fill: 'rgba(255,255,255,.55)', stroke, 'stroke-width': 1.8 }).forEach(([k, v]) => ringEl.setAttribute(k, v));
    svg.appendChild(ringEl);
  }

  // ---------- variable key: every token shown on this frame, with its name ----------
  const ORDER = ['n', 'K', 'E', 'W', 'M', 'L', 'H', 'C', 'Δ', 'D', 'R', 'S', 'P'];
  const shown = new Set([...cfg.labels.flatMap((L) => L.tokens), ...(cfg.interpTokens ?? []), ...(plate.places ?? []).map((pl) => pl.token).filter(Boolean)]);
  document.getElementById('vars').innerHTML = `<span class="vt">${text.variables.title}</span>` +
    ORDER.filter((v) => shown.has(v)).map((v) => `<span class="vk">${tok(v)}${text.variables[v]}</span>`).join('');

  // ---------- legend and fine print ----------
  document.getElementById('legend').innerHTML = `<div class="lgt">${text.legendTitle}</div>` + data.case.status_values
    .map((st) => `<div class="lg">${swatch(st, 30, 20)}<div><div class="nm">${text.status[st].name}</div><div class="gl">${text.status[st].gloss}</div></div></div>`)
    .join('');
  document.getElementById('schematic').innerHTML = `<b>${fill(T.moment ?? text.moment, data, text, used)}</b> ${fill(T.schematicNote, data, text, used)}`;

  // ---------- interpretation card, then sources (so its numbers are counted) ----------
  const defs = (T.interpretation.props ?? []).map((id) => {
    const pr = text.propositions[id];
    if (!pr) throw new Error('Unknown proposition ' + id);
    return `<p class="def"><b>${endStop(pr.name)}</b> ${pr.claim}</p>`;
  }).join('');
  const card = addDiv('interp', `<div class="tag"><span class="t">${T.interpretation.tag.replace(/Pr(\d)/g, '<span class="prn">Pr$1</span>')}</span>${(cfg.interpTokens ?? []).map(tok).join('')}</div>` +
    defs + `<p class="read">${fill(T.interpretation.body, data, text, used)}</p>`, 56, 0);
  document.getElementById('sources').innerHTML = `<b>${text.sourcesTitle}</b>${sourcesLine([...used], data, plate.refs ?? [])}<span class="credit">${text.credit}</span>`;
  const footerTop = document.querySelector('footer').getBoundingClientRect().top;
  card.style.top = (footerTop - 18 - card.offsetHeight) + 'px';

  window.__stats = {
    anchors: Object.fromEntries(Object.entries(plate.anchors).map(([k, v]) => { const q = toScreen(v); return [k, [Math.round(q.x), Math.round(q.y)]]; })),
    plinth: plinthFront ? [toScreen(plinthFront.left, true), toScreen(plinthFront.right, true)].map((q) => [Math.round(q.x), Math.round(q.y)]) : null,
    cardTop: Math.round(footerTop - 18 - card.offsetHeight),
    labBottom: Math.max(0, ...[...document.querySelectorAll('.lab')].map((b) => Math.round(b.getBoundingClientRect().bottom))),
    triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, used: [...used],
  };
  window.__ready = true;
}
