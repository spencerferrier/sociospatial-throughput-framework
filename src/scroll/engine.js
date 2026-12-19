// The scroll engine: one pinned 3D canvas, a table of scale models, text cards passing over it,
// and a camera that flies between named views. Wording comes from text/<version>.json, values from
// the case file, layout from cases/<case>/story.js. Nothing here holds case facts or on-screen sentences.
import * as THREE from 'three';
import { loadJSON, loadCase, endStop, fill, sourcesLine, citeList, referenceList, formatFact, asset } from '../lib/text.js';
import { COLORS, rise } from '../lib/parts.js';
import { mountPlate, PLINTH_T } from '../lib/mount.js';
import { RADII } from '../scenes/plate6.js';

const ORDER = ['n', 'K', 'E', 'W', 'M', 'L', 'H', 'C', 'Δ', 'D', 'R', 'S', 'P'];
const TOKEN_CLASS = { K: 'in', E: 'in', W: 'in', M: 'in', L: 'in', H: 'out', C: 'out', 'Δ': 'out', R: 'money', S: 'soc', P: 'soc' };
const COLOR_VAR = { ink: 'var(--ink)', in: 'var(--in)', out: 'var(--out)', money: 'var(--money)' };
const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');           // hides the cards, for still images
const FORCE = params.get('fallback');            // 'nogl', 'reduced' or 'error', for testing the fallback

const $ = (sel, el = document) => el.querySelector(sel);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

let data, text, geoMeta, ui;
let PLATES, BUILD_ORDER, STEPS;   // from the case's story.js, passed to main()
let SECTIONS = null;               // the built cards, for the fallback
let stop3D = null;                 // stops the 3D scene, set by run3D
let fellBack = false;
const usedAll = new Set();

function tok(t) {
  const name = text.variables[t] || t;
  return `<span class="tok ${TOKEN_CLASS[t] || ''}" data-tok="${t}" role="button" tabindex="0" aria-label="${t}, ${name}">${t}</span>`;
}
function swatch(status, w = 14, hh = 9) {
  const r = `x="0.75" y="0.75" width="${w - 1.5}" height="${hh - 1.5}"`;
  const svg = {
    documented: `<rect ${r} fill="#8d8a84" stroke="#2c2c2e" stroke-width="1.5"/>`,
    claimed: `<rect ${r} fill="rgba(141,138,132,.25)" stroke="#2c2c2e" stroke-width="1.5"/>`,
    projected: `<rect ${r} fill="rgba(255,255,255,.9)" stroke="#9a9a9a" stroke-width="1"/>`,
    unknown: `<rect ${r} fill="none" stroke="#3a3a3c" stroke-width="1.3" stroke-dasharray="3 2"/>`,
  }[status];
  return `<svg class="sw sw-${status}" width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}" aria-hidden="true">${svg}</svg>`;
}
const F = (tpl, used) => fill(tpl, data, text, used);
const varRow = (toks) => `<div class="vars">${ORDER.filter((v) => toks.has(v)).map((v) => `<span class="vk">${tok(v)}${text.variables[v]}</span>`).join('')}</div>`;
const stepText = (s) => text.story[s.id] ?? (s.from ? text[s.from] : {});
const plateText = (key) => text[PLATES[key].textKey] ?? text.story[PLATES[key].textKey] ?? {};

// ---------------------------------------------------------------- DOM
function buildDOM() {
  const story = $('#story');
  const I = text.intro;
  const intro = h('section', 'sec intro');
  intro.dataset.sec = '0';
  const legend = data.case.status_values.map((st) => `<div class="lg">${swatch(st, 30, 20)}<div><div class="nm">${text.status[st].name}</div><div class="gl">${text.status[st].gloss}</div></div></div>`).join('');
  intro.innerHTML = `<div class="card introcard">
      <div class="eyebrow">${I.eyebrow}</div>
      <h1>${I.title}</h1>
      <p class="dek">${I.dek}</p>
      <p class="credit">${ui.credit}</p>
      <p class="statement">${I.statement}</p>
      <h3>${I.howTitle}</h3>
      <p class="how">${I.how}</p>
      <div class="legend">${legend}</div>
      <p class="note" id="modeNote" hidden></p>
      <div class="cue">${ui.scrollCue}</div>
    </div>`;
  story.appendChild(intro);

  const sections = [{ el: intro, step: 0 }];
  let n = 0;
  STEPS.forEach((s, si) => {
    if (s.id === 'intro') return;
    n += 1;
    const T = stepText(s);
    const used = new Set();
    const pt = plateText(s.plate);
    const kicker = text.story[s.id]?.kicker ?? (pt.plinth ? `${pt.plinth.name} · ${pt.plinth.scale}` : '');
    const toks = new Set([...(s.tokens ?? []), ...(s.callouts ?? []).flatMap((c) => c.tokens), ...(s.interp?.tokens ?? [])]);
    const title = T.title ?? text[s.from]?.title;
    const body = T.body ?? T.deck ?? text[s.from]?.deck;
    let html = `<div class="kick">${ui.step} ${n} · ${kicker}</div><h2>${title}</h2><p>${F(body, used)}</p>`;
    if (s.chart) html += chart(T.chart, used);
    (s.callouts ?? []).forEach((c) => c.facts.forEach((id) => used.add(id)));
    html += varRow(toks);
    const src = sourcesLine([...used], data);
    if (src) html += `<p class="src"><b>${ui.sources}</b> ${src}</p>`;
    used.forEach((id) => usedAll.add(id));
    const sec = h('section', 'sec step', `<div class="card fact">${html}</div>`);
    sec.dataset.id = s.id;
    sections.push({ el: sec, step: si, still: s.id, title });
    story.appendChild(sec);

    if (s.interp) {
      const IT = s.interp.from ? text[s.interp.from].interpretation : text.story[s.id].interpretation;
      const iused = new Set();
      const defs = (IT.props ?? []).map((id) => { const pr = text.propositions[id]; return `<p class="def"><b>${endStop(pr.name)}</b> ${pr.claim}</p>`; }).join('');
      const read = F(IT.body, iused);
      iused.forEach((id) => usedAll.add(id));
      const isrc = sourcesLine([...iused], data);
      const ih = `<div class="tag"><span class="t">${IT.tag.replace(/Pr(\d)/g, '<span class="prn">Pr$1</span>')}</span>${s.interp.tokens.map(tok).join('')}</div>${defs}<p class="read">${read}</p>${varRow(new Set(s.interp.tokens))}` +
        (isrc ? `<p class="src"><b>${ui.sources}</b> ${isrc}</p>` : '');
      const isec = h('section', 'sec step interpsec', `<div class="card interp">${ih}</div>`);
      isec.dataset.id = s.id + '-i';
      sections.push({ el: isec, step: si });
      story.appendChild(isec);
    }
  });

  // method, references, full sources
  const M = text.method;
  const refs = referenceList(data, text).map((t) => `<li>${t}</li>`).join('');
  const outro = h('section', 'sec outro', `<div class="card outrocard">
      <h2>${M.title}</h2><p>${F(M.body, new Set())}</p>
      <h3>${ui.references}</h3><ul class="refs">${refs}</ul>
      <p><button class="linkbtn" data-open-gloss>${ui.openGlossary}</button></p>
      <p class="credit">${ui.credit}</p>
    </div>`);
  story.appendChild(outro);
  sections.push({ el: outro, step: STEPS.length - 1, outro: true });

  buildGlossary();
  return sections;
}

function chart(C, used) {
  const vals = C.bars.map((b) => data.facts[b.fact].value);
  const max = Math.max(...vals);
  const rows = C.bars.map((b, i) => {
    used.add(b.fact);
    const pct = (vals[i] / max) * 100;
    return `<div class="bar"><div class="bl">${b.label}</div><div class="bt"><div class="bf" style="width:${pct.toFixed(2)}%"></div><span class="bv">${F(`{${b.fact}}`, used)}</span></div></div>`;
  }).join('');
  return `<figure class="chart" aria-label="${C.title}"><figcaption>${C.title}</figcaption>${rows}<div class="cn">${C.note}</div></figure>`;
}

function buildGlossary() {
  const G = text.glossary;
  const g = $('#gloss');
  const group = (title, list) => `<h4>${title}</h4>` + list.map((t) => `<div class="gv" id="g-${t === 'Δ' ? 'delta' : t}">
      <div class="gh">${tok(t)}<b>${text.variables[t]}</b></div><p>${G.variables[t].def}</p><p class="lands"><span>${ui.landsAt}</span> ${G.variables[t].lands}</p></div>`).join('');
  const props = Object.entries(text.propositions).map(([id, p]) => `<div class="gp"><b>${endStop(p.name)}</b> ${p.claim}</div>`).join('');
  const scales = G.scales.map((s) => `<div class="gs"><span class="sym">${s.sym}</span><div><b>${s.name}</b> <span class="pl">${s.plate}</span><p>${s.role}</p></div></div>`).join('');
  const statuses = data.case.status_values.map((st) => `<div class="lg">${swatch(st, 30, 20)}<div><div class="nm">${text.status[st].name}</div><div class="gl">${text.status[st].gloss}</div></div></div>`).join('');
  const refs = referenceList(data, text).map((t) => `<li>${t}</li>`).join('');
  g.innerHTML = `<div class="gtop"><h2>${ui.glossary}</h2><button class="x" data-close-gloss aria-label="${ui.close}">${ui.close}</button></div>
    <p class="gi">${G.intro}</p>
    <h3>${G.variablesTitle}</h3>
    ${group(G.groups.in, ['K', 'E', 'W', 'M', 'L'])}${group(G.groups.out, ['H', 'C', 'Δ'])}${group(G.groups.ret, ['D', 'R', 'S', 'P'])}${group(text.glossary.nodeTitle, ['n'])}
    <h3>${G.nodeFunction.title}</h3><p class="formula">${G.nodeFunction.formula}</p><p>${G.nodeFunction.def}</p>
    <h3>${G.scalesTitle}</h3>${scales}
    <h3>${G.propositionsTitle}</h3>${props}
    <h3>${G.statusTitle}</h3><div class="legend">${statuses}</div>
    <h3>${ui.references}</h3><ul class="refs">${refs}</ul>`;
}

// ---------------------------------------------------------------- popovers and glossary
function setupInteraction() {
  const pop = $('#pop');
  const gloss = $('#gloss');
  const btn = $('#glossBtn');
  btn.textContent = ui.glossary;
  // back to the index of cases (shown on built pages, where the index sits one folder up)
  const home = $('#homeLink');
  if (home && globalThis.__STF_CASE && ui.allCases) { home.textContent = ui.allCases; home.hidden = false; }
  const openGloss = (id) => {
    gloss.hidden = false; btn.setAttribute('aria-expanded', 'true');
    pop.hidden = true;
    const target = id ? gloss.querySelector('#' + id) : null;
    (target ?? gloss).scrollIntoView({ block: 'start' });
    gloss.focus({ preventScroll: true });
  };
  const closeGloss = () => { gloss.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.focus(); };
  btn.addEventListener('click', () => (gloss.hidden ? openGloss() : closeGloss()));

  const showPop = (html, el) => {
    pop.innerHTML = html + `<button class="x" data-close-pop aria-label="${ui.close}">${ui.close}</button>`;
    pop.hidden = false;
    const r = el.getBoundingClientRect();
    if (innerWidth < 700) { pop.className = 'sheet'; pop.style.left = pop.style.top = ''; }
    else {
      pop.className = 'float';
      const pw = pop.offsetWidth, ph = pop.offsetHeight;
      let x = clamp(r.left, 12, innerWidth - pw - 12), y = r.bottom + 8;
      if (y + ph > innerHeight - 12) y = Math.max(12, r.top - ph - 8);
      pop.style.left = x + 'px'; pop.style.top = y + 'px';
    }
    pop.focus({ preventScroll: true });
  };
  const factHTML = (id) => {
    const f = data.facts[id];
    return `<div class="ph">${tok(f.var)}<b>${f.label}</b></div>
      <div class="pv">${formatFact(f, text)}</div>
      <div class="pr"><span>${ui.status}</span> ${swatch(f.status)} ${text.status[f.status].name}</div>
      <div class="pr"><span>${ui.source}</span> ${f.refs?.length ? `(${citeList(f.refs, data)}) ` : ''}${f.source}</div>
      <div class="pr"><span>${ui.asOf}</span> ${f.date}</div>`;
  };
  const tokHTML = (t) => {
    const G = text.glossary.variables[t];
    const facts = Object.entries(data.facts).filter(([id, f]) => f.var === t && usedAll.has(id)).slice(0, 6);
    const list = facts.map(([id, f]) => `<li>${swatch(f.status)} <span>${f.label}</span> <button class="num" data-fact="${id}">${formatFact(f, text)}</button></li>`).join('');
    return `<div class="ph">${tok(t)}<b>${text.variables[t]}</b></div><p>${G.def}</p>
      <div class="pr"><span>${ui.landsAt}</span> ${G.lands}</div>
      ${list ? `<div class="pr"><span>${ui.thisCase}</span></div><ul class="pf">${list}</ul>` : ''}
      <button class="linkbtn" data-gloss-to="g-${t === 'Δ' ? 'delta' : t}">${ui.openGlossary}</button>`;
  };
  const act = (e) => {
    const t = e.target.closest('[data-fact],[data-tok],[data-close-pop],[data-close-gloss],[data-open-gloss],[data-gloss-to]');
    if (!t) { if (!pop.hidden && !e.target.closest('#pop')) pop.hidden = true; return; }
    if (t.dataset.fact) showPop(factHTML(t.dataset.fact), t);
    else if (t.dataset.tok) showPop(tokHTML(t.dataset.tok), t);
    else if ('closePop' in t.dataset) pop.hidden = true;
    else if ('closeGloss' in t.dataset) closeGloss();
    else if ('openGloss' in t.dataset) openGloss();
    else if (t.dataset.glossTo) openGloss(t.dataset.glossTo);
  };
  document.addEventListener('click', act);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!pop.hidden) pop.hidden = true; else if (!gloss.hidden) closeGloss(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-fact],[data-tok]')) { e.preventDefault(); act(e); }
  });
  document.querySelectorAll('.num[data-fact]').forEach((n) => { if (n.tagName !== 'BUTTON') { n.setAttribute('role', 'button'); n.tabIndex = 0; } });
}

// ---------------------------------------------------------------- fallback: still images
// mode: 'nogl' (no WebGL), 'reduced' (reduced motion) or 'error' (the 3D scene failed to start,
// failed while drawing, or the browser took its graphics context away). Runs once.
function fallback(sections, mode) {
  if (fellBack || !sections) return;
  fellBack = true;
  // keep the reader at the same step: the first card whose bottom is still on screen
  const at = sections.find((s) => s.el.getBoundingClientRect().bottom > 0);
  try { stop3D?.(); } catch (e) { console.error(e); }
  document.body.classList.add('fallback');
  const note = $('#modeNote');
  note.textContent = { nogl: ui.noWebGL, reduced: ui.reducedMotion, error: ui.glError ?? ui.noWebGL }[mode];
  note.hidden = false;
  for (const s of sections) {
    if (!s.still) continue;
    const img = h('img', 'still');
    img.src = asset(`./stills/${s.still}.jpg`);
    img.alt = s.title;
    img.loading = 'lazy';
    s.el.insertBefore(img, s.el.firstChild);
  }
  $('#loading').hidden = true;
  if (mode === 'error' && at && at !== sections[0]) at.el.scrollIntoView({ block: 'start' });
  window.__fallback = mode;
  window.__ready = true;
}
// the 3D scene failed: show the still images instead of leaving the cards over an empty canvas
function failed3D(e) {
  console.error('3D scene failed, showing still images instead', e);
  window.__glError = String((e && e.message) || e);
  fallback(SECTIONS, 'error');
}

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

// ---------------------------------------------------------------- main
// story: the case's story.js module (PLATES, BUILD_ORDER, STEPS). Each case page has its own
// entry file, src/cases/<case>/entry.js, that imports its story and calls main(story).
export async function main(story) {
  try {
    ({ PLATES, BUILD_ORDER, STEPS } = story);
    const [c, meta] = await Promise.all([loadCase(), story.GEO_META ? loadJSON(story.GEO_META) : {}]);
    ({ data, text } = c);
    geoMeta = meta;
    ui = text.ui;
    document.title = text.meta.title ?? `${text.intro.title} · ${data.case.name}`;
    document.documentElement.dataset.version = text.meta.version;
    $('#loading').textContent = ui.loading;
    await Promise.all(['400 16px Archivo', '700 16px Archivo', '400 16px "Space Mono"', '400 16px "Source Serif 4"', '700 16px "Source Serif 4"'].map((f) => document.fonts.load(f)));
    const sections = buildDOM();
    SECTIONS = sections;
    setupInteraction();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || FORCE === 'reduced';
    if (FORCE === 'nogl' || !hasWebGL()) return fallback(sections, 'nogl');
    if (reduced) return fallback(sections, 'reduced');
    try {
      await run3D(sections);
    } catch (e) {
      failed3D(e);
    }
  } catch (e) {
    console.error(e);
    window.__error = String((e && e.stack) || e);
  }
}

async function run3D(sections) {
  if (CAPTURE) document.body.classList.add('capture');
  if (FORCE === 'error') throw new Error('fallback=error (test)');
  const canvas = $('#gl');
  // a lost context (the browser reclaiming graphics memory, a GPU reset) would leave an empty canvas
  canvas.addEventListener('webglcontextlost', (e) => failed3D(new Error('WebGL context lost')), { once: true });
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: CAPTURE });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const SKY = new THREE.Color(COLORS.sky), FIELD = new THREE.Color(COLORS.field);
  scene.background = SKY.clone();
  scene.fog = new THREE.Fog(SKY.clone(), 6, 10);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd9d5cc, 1.78);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.52);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1.15, right: 1.15, top: 1.15, bottom: -1.15, near: 0.05, far: 4 });
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const tableMat = new THREE.MeshBasicMaterial({ color: SKY.clone() });
  const table = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), tableMat);
  table.rotation.x = -Math.PI / 2;
  table.position.y = -PLINTH_T - 0.0005;
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.1 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = -PLINTH_T;
  catcher.receiveShadow = true;
  scene.add(table, catcher);

  const camera = new THREE.PerspectiveCamera(24, 1, 0.02, 60);
  const mounted = {};
  let needsRender = true;
  const request = () => { needsRender = true; };

  // ---------- overlay: place names, plinth labels, scale ticks, callouts ----------
  const labels = $('#labels');
  const leaders = $('#leaders');
  const NS = 'http://www.w3.org/2000/svg';
  const placeEls = {};      // per plate: [{el, v (world)}]
  const calloutEls = [];    // per step: [{el, line, ring, anchorWorld, pos}]

  function makePlateLabels(key) {
    const m = mounted[key];
    const pt = plateText(key);
    const list = [];
    // priority: lower wins a collision. The home place (the case's own town) first, then tokens, big names, measured facts,
    // ordinary names, water names, dim names; the scale bar's middle tick last.
    const prio = (pl) => (pl.home ? 0 : pl.token ? 1 : pl.cls === 'big' || pl.cls === 'ringname' ? 2 : pl.fact ? 3 : pl.cls === 'water' ? 5 : pl.cls === 'dim' || pl.cls === 'ringnote' || pl.cls === 'keynote' ? 6 : 4);
    for (const pl of m.plate.places ?? []) {
      const label = pl.token ? tok(pl.token) : pl.fact ? F(`{${pl.fact}}`, new Set()) : pt.places?.[pl.key] != null ? F(pt.places[pl.key], new Set()) : null;
      if (label == null) continue;
      const el = h('div', 'place ' + (pl.cls ?? ''), label);
      labels.appendChild(el);
      // a shorter wording for narrow screens, where the text file gives one
      const alt = !pl.token && !pl.fact && pt.placesShort?.[pl.key] != null ? F(pt.placesShort[pl.key], new Set()) : null;
      list.push({ el, html: label, alt, cur: label, prio: prio(pl), nudge: !pl.along, fixed: !!pl.fixed, local: pl.a.clone(), alongLocal: pl.along ? pl.a.clone().add(pl.along) : null, dx: pl.dx ?? 0, dy: pl.dy ?? 0 });
    }
    m.ticks.forEach(({ t, p }, i) => {
      const el = h('div', 'tick', t);
      labels.appendChild(el);
      list.push({ el, prio: i === m.ticks.length - 1 ? 3 : i === 0 ? 7 : 8, nudge: false, tick: true, local: p.clone(), dy: -15, dx: 0 });
    });
    if (m.plinthFront && pt.plinth) {
      // the full label, and a short one for when the plinth is too short on screen
      const full = `${pt.plinth.name}  ·  ${pt.plinth.scale}`;
      const short = `${pt.plinth.name.split(' · ')[0]}  ·  ${pt.plinth.scale}`;
      const el = h('div', 'plinthlab', short);
      labels.appendChild(el);
      const shortW = el.offsetWidth;
      el.textContent = full;
      // plinth ends in the root's own frame, so the label follows the plate when it moves
      const ends = [new THREE.Vector3(-m.wm / 2, -PLINTH_T / 2, m.dm / 2), new THREE.Vector3(m.wm / 2, -PLINTH_T / 2, m.dm / 2)];
      list.push({ el, plinth: ends, full, short, fullW: el.offsetWidth, shortW, base: parseFloat(getComputedStyle(el).fontSize) });
    }
    // pixel offsets in the plates were tuned on the 1080 px stills, where a plate's front edge
    // measures about 750 px (the rings, 0.8 m across, about 510 px). Scale them with the plate.
    const ref = m.plinthFront ? [new THREE.Vector3(-m.wm / 2, 0, m.dm / 2), new THREE.Vector3(m.wm / 2, 0, m.dm / 2), 750] : [new THREE.Vector3(-0.4, 0, 0), new THREE.Vector3(0.4, 0, 0), 510];
    list.ref = ref;
    list.m = m;
    placeEls[key] = list;
  }

  function makeCallouts(si) {
    const s = STEPS[si];
    const T = stepText(s);
    const m = mounted[s.plate];
    calloutEls[si] = (s.callouts ?? []).map((c) => {
      const lt = text.story[s.id]?.callouts?.[c.key] ?? text[s.from]?.labels?.[c.key];
      const statuses = [...new Set(c.facts.map((id) => data.facts[id].status))];
      const el = h('div', 'callout', `<div class="hd">${c.tokens.map(tok).join('')}<span class="tt">${lt.title}</span></div>` +
        `<div class="bd">${F(lt.body, new Set())}</div>` +
        `<div class="chips">${statuses.map((st) => `<span class="chip">${swatch(st)}${text.status[st].name}</span>`).join('')}</div>`);
      el.style.setProperty('--c', COLOR_VAR[c.color]);
      labels.appendChild(el);
      const line = document.createElementNS(NS, 'line');
      const ring = document.createElementNS(NS, 'circle');
      ring.setAttribute('r', 5);
      leaders.append(line, ring);
      const a = m.plate.anchors[c.anchor];
      return { el, line, ring, m, local: a.clone(), pos: c.pos ?? 'ne', color: c.color };
    });
    void T;
  }

  // ---------- build the table ----------
  const ctxFor = (key) => ({ data, text, T: plateText(key), geoMeta, opts: PLATES[key].opts ?? {}, used: new Set() });
  async function buildPlate(key) {
    const P = PLATES[key];
    const plate = await P.build(ctxFor(key));
    const m = mountPlate(scene, plate, { x: P.x, z: P.z });
    m.plate = plate;
    m.key = key;
    m.home = m.root.position.clone();
    mounted[key] = m;
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((mat) => { if (mat.isLineMaterial) mat.resolution.set(W || innerWidth, H || innerHeight); }); });
    makePlateLabels(key);
    STEPS.forEach((s, si) => { if (s.plate === key) makeCallouts(si); });
    if (key === 'p0') applyState({});
    layout();
    update();
  }

  // ---------- Plate 0 states ----------
  const FENCE = new THREE.Color(COLORS.fence), MONEY = new THREE.Color(0xb8913f);
  function applyState(st) {
    const p0 = mounted.p0?.plate.parts;
    if (!p0) return;
    const g = (k) => st[k] ?? 0;
    const frame = p0.frame;
    if (frame) {
      const nSeg = frame.geometry.attributes.instanceStart.count;
      frame.visible = g('frame') > 0.002;
      frame.geometry.instanceCount = Math.max(1, Math.round(g('frame') * nSeg));
      frame.material.color.copy(FENCE).lerp(MONEY, g('money'));
      frame.material.linewidth = 2.2 + g('money') * 1.6;
    }
    const b = g('build');
    // a case's Plate 0 names the parts it has; a part it lacks is skipped
    const show = (part, on) => { if (part) part.visible = on; };
    if (p0.excavation) {
      p0.excavation.visible = b > 0.05;
      p0.excavation.material.opacity = clamp(b * 3);
      p0.excavation.material.transparent = b < 0.99;
    }
    (p0.halls ?? []).forEach((m, i) => rise(m, ease(clamp(b * 1.8 - i * 0.11))));
    show(p0.sub, b > 0.35);
    show(p0.plan, b > 0.25);
    show(p0.power, b > 0.5);
    show(p0.water, b > 0.5);
    show(p0.unknowns, b > 0.65);
    show(p0.compute, g('compute') > 0.5);
    show(p0.cooling, g('cool') > 0.5);
    p0.update?.(st);
    // other plates name their own switchable layers (plate.layers), keyed like the state,
    // or update themselves from the state (plate.update)
    for (const m of Object.values(mounted)) {
      for (const [k, layer] of Object.entries(m.plate.layers ?? {})) layer.visible = g(k) > 0.5;
      m.plate.update?.(st);
    }
    applyStack(g('stack'), g('field'));
  }

  // ---------- the stack: Plates 0 to 5 flatten and stack by scale over the closing diagram ----------
  // Tier i is scaled so its longer side spans ring i of the diagram, the node on top.
  const TIERS = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
  const FLAT = 0.04;            // contents keep 4% of their height when stacked
  let stackPlan = null, lastStack = [];
  function planStack() {
    const c = PLATES.p6;
    const plan = {};
    let y = 0;
    for (let i = TIERS.length - 1; i >= 0; i--) {
      const m = mounted[TIERS[i]];
      const k = (2 * RADII[i]) / Math.max(m.wm, m.dm);
      const top = i === TIERS.length - 1 ? PLINTH_T * (k - 1) : y + PLINTH_T * k;
      plan[TIERS[i]] = { k, pos: new THREE.Vector3(c.x, top, c.z) };
      y = top + 0.012;          // room for the flattened contents of this tier
    }
    plan.top = y;
    return plan;
  }
  // fade a whole plate by setting every material's opacity (kept for restoring)
  function fade(m, f) {
    if (!m.mats) {
      m.mats = [];
      m.root.traverse((o) => { if (o.material) [].concat(o.material).forEach((mt) => m.mats.push({ mt, op: mt.opacity, tr: mt.transparent })); });
    }
    if (m.fadeNow === f) return;
    m.fadeNow = f;
    for (const r of m.mats) {
      const tr = f < 0.999 ? true : r.tr;
      if (r.mt.transparent !== tr) { r.mt.transparent = tr; r.mt.needsUpdate = true; }
      r.mt.opacity = r.op * f;   // depth writes kept, so a fading tier still hides the tiers below it
    }
    m.root.visible = f > 0.002;
  }
  function applyStack(sRaw, field) {
    if (!TIERS.every((k) => mounted[k]) || !mounted.p6) return;
    stackPlan ??= planStack();
    const s = ease(clamp(sRaw));
    if (s === lastStack[0] && field === lastStack[1]) return;
    lastStack = [s, field];
    for (const key of TIERS) {
      const m = mounted[key], P = stackPlan[key];
      const k = lerp(1, P.k, s);
      m.root.position.copy(m.home).lerp(P.pos, s);
      m.root.scale.setScalar(k);
      m.group.scale.set(1 / m.plate.denom, (1 / m.plate.denom) * lerp(1, FLAT, s), 1 / m.plate.denom);
      if (m.planes) {
        const X = m.root.position.x, Z = m.root.position.z, hw = (m.wm / 2) * k, hd = (m.dm / 2) * k;
        m.planes[0].constant = hw - X; m.planes[1].constant = hw + X;
        m.planes[2].constant = hd - Z; m.planes[3].constant = hd + Z;
      }
      m.root.updateMatrixWorld(true);
      fade(m, 1 - clamp((field - 0.3) / 0.45));
    }
    if (mounted.inset) mounted.inset.root.visible = s < 0.01;
    // the rings come in as the stack goes out, just above its top
    const p6 = mounted.p6;
    p6.root.position.y = p6.home.y = stackPlan.top + 0.004;
    p6.root.updateMatrixWorld(true);
    fade(p6, clamp((field - 0.35) / 0.45));
  }

  // ---------- layout: the part of the screen the scene owns ----------
  // The screen is measured from the layout viewport (clientWidth) and the canvas, whose height is the
  // large viewport (100lvh). Neither changes when a phone's address bar slides in or out or the reader
  // pinch-zooms, so the scene holds still while scrolling, and nothing is placed past the screen edge.
  let W = 0, H = 0, box = null, secs = [];
  let narrow = false, side = false;   // narrow: phone upright. side: a phone (or any short screen) on its side
  const measure = () => [document.documentElement.clientWidth || innerWidth, renderer.domElement.clientHeight || innerHeight];
  function layout() {
    [W, H] = measure();
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    side = !CAPTURE && W > H && H < 560;
    narrow = W < 760 && !side;
    document.body.classList.toggle('side', side);
    if (CAPTURE) box = { x: 0, y: 0, w: W, h: H };
    else if (narrow) box = { x: 0, y: 0, w: W, h: H * 0.56 };
    else if (side) { const cw = Math.min(400, W * 0.46) + 16; box = { x: cw, y: 0, w: W - cw, h: H }; }
    else { const cw = Math.min(440, W * 0.38) + 48; box = { x: cw, y: 0, w: W - cw, h: H }; }
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { if (m.isLineMaterial) m.resolution.set(W, H); }); });
    // rest scroll position of each section: section centered, or its card bottom on screen
    secs = sections.map((s, i) => {
      const r = s.el.getBoundingClientRect();
      const top = r.top + scrollY;
      // on a short screen a card taller than the screen rests with its top in view, below the buttons
      const card = side ? s.el.querySelector('.card') : null;
      const cr = card?.getBoundingClientRect();
      if (cr && cr.height > H - 64) return { ...s, rest: i === 0 ? 0 : cr.top + scrollY - 52 };
      return { ...s, rest: i === 0 ? 0 : top + (r.height - H) / 2 };
    });
    request();
  }

  // camera for one step, as spherical params around a world target
  function camFor(si) {
    const s = STEPS[si];
    const P = PLATES[s.plate];
    const c = s.cam;
    const target = mounted[s.plate]?.home?.clone() ?? new THREE.Vector3(P.x, 0, P.z);
    if (c.target) target.add(new THREE.Vector3(...c.target));
    if (c.targetAnchor && mounted[s.plate]) {
      const a = mounted[s.plate].plate.anchors[c.targetAnchor];
      target.copy(mounted[s.plate].group.localToWorld(a.clone()));
      target.y += c.lift ?? 0;
    }
    // fit: frames were tuned at 0.8 aspect, full width. Scale to the scene box.
    const k = Math.max(((W < 760 && !side ? 0.92 : 0.84) * H) / box.w, (0.56 * H) / box.h);
    return { az: c.az, el: c.el, dist: c.dist * k, target, fov: c.fov ?? 24 };
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  function blendCam(a, b, t) {
    return { az: lerp(a.az, b.az, t), el: lerp(a.el, b.el, t), dist: lerp(a.dist, b.dist, t), fov: lerp(a.fov, b.fov, t), target: a.target.clone().lerp(b.target, t) };
  }
  function blendState(a, b, t) {
    const out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = lerp(a[k] ?? 0, b[k] ?? 0, t);
    return out;
  }

  // ---------- scroll -> view ----------
  let view = { si: 0, w: new Map() };
  function update() {
    if (!secs.length) return;
    const y = scrollY;
    let i = 0;
    while (i < secs.length - 1 && y >= secs[i + 1].rest) i++;
    const a = secs[i], b = secs[Math.min(i + 1, secs.length - 1)];
    let t = b.rest > a.rest ? clamp((y - a.rest) / (b.rest - a.rest)) : 0;
    t = ease(clamp((t - 0.25) / 0.6));     // hold, move while the next card comes in, hold
    const sa = a.step, sb = b.step;
    const cam = sa === sb ? camFor(sa) : blendCam(camFor(sa), camFor(sb), t);
    const st = sa === sb ? { ...STEPS[sa].state } : blendState(STEPS[sa].state, STEPS[sb].state, t);
    const field = lerp(STEPS[sa].field ?? 0, STEPS[sb].field ?? 0, t);
    st.field = field;
    const w = new Map();
    w.set(sa, (w.get(sa) ?? 0) + (sa === sb ? 1 : 1 - t));
    if (sa !== sb) w.set(sb, (w.get(sb) ?? 0) + t);
    view = { si: t < 0.5 ? sa : sb, w, cam, st, field };
    applyState(st);
    request();
  }

  function placeCamera(c) {
    const az = THREE.MathUtils.degToRad(c.az), el = THREE.MathUtils.degToRad(c.el);
    camera.fov = c.fov;
    camera.position.set(c.target.x + c.dist * Math.cos(el) * Math.sin(az), c.target.y + c.dist * Math.sin(el), c.target.z + c.dist * Math.cos(el) * Math.cos(az));
    camera.up.set(0, 1, 0);
    camera.lookAt(c.target);
    // move the view center into the scene box
    const dx = box.x + box.w / 2 - W / 2, dy = box.y + box.h / 2 - H / 2;
    camera.setViewOffset(W, H, -dx, -dy, W, H);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.fog.near = c.dist * 1.12; scene.fog.far = c.dist * 2.0;
    sun.target.position.copy(c.target);
    sun.position.copy(c.target).add(new THREE.Vector3(-0.7, 1.3, 0.45));
    sun.target.updateMatrixWorld();
  }

  const proj = (v) => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H, z: p.z }; };

  const overlaps = (r, q, pad = 3) => r.x < q.x + q.w + pad && r.x + r.w + pad > q.x && r.y < q.y + q.h + pad && r.y + r.h + pad > q.y;

  function drawOverlay() {
    const taken = [];   // screen rectangles already used by callouts and labels
    // plate weights, needed first for the plinth labels
    const plateW = {};
    for (const [si, wt] of view.w) plateW[STEPS[si].plate] = (plateW[STEPS[si].plate] ?? 0) + wt;
    // ---------- plinth labels: fitted to the plinth, then reserved so nothing covers them ----------
    const stk = view.st?.stack ?? 0, fld = view.st?.field ?? 0;
    const stackLab = clamp(stk * 2 - 1) * clamp(1 - fld * 2.5);   // every tier is named while stacked
    for (const [key, list] of Object.entries(placeEls)) {
      const op = Math.max(clamp((plateW[key] ?? 0) * 2 - 1) * clamp(1 - stk * 3), TIERS.includes(key) ? stackLab : 0);
      for (const it of list) {
        if (!it.plinth) continue;
        if (op <= 0.01) { it.el.style.visibility = 'hidden'; continue; }
        it.el.style.opacity = op;
        const L = proj(list.m.root.localToWorld(it.plinth[0].clone())), R = proj(list.m.root.localToWorld(it.plinth[1].clone()));
        const len = Math.hypot(R.x - L.x, R.y - L.y) * 0.86;
        let text = it.full, fs = it.base * Math.min(1, len / it.fullW), tw = it.fullW;
        if (fs < it.base * 0.72) { text = it.short; fs = it.base * Math.min(1, len / it.shortW); tw = it.shortW; }
        if (it.el.textContent !== text) it.el.textContent = text;
        it.el.style.fontSize = fs.toFixed(2) + 'px';
        it.el.style.visibility = fs >= 5 ? 'visible' : 'hidden';
        const ang = Math.atan2(R.y - L.y, R.x - L.x);
        const sx = L.x + (R.x - L.x) * 0.06, sy = L.y + (R.y - L.y) * 0.06;
        it.el.style.transform = `translate(${sx}px, ${sy}px) translate(0,-50%) rotate(${ang * 180 / Math.PI}deg)`;
        const w = tw * fs / it.base, hh = fs * 1.4, ex = sx + Math.cos(ang) * w, ey = sy + Math.sin(ang) * w;
        if (fs >= 5) taken.push({ x: Math.min(sx, ex), y: Math.min(sy, ey) - hh / 2, w: Math.abs(ex - sx), h: Math.abs(ey - sy) + hh });
      }
    }
    // ---------- callouts ----------
    const phone = narrow;
    // on a phone the cards run full width: a callout that a card would cover steps aside for it
    const cardRects = phone ? [...document.querySelectorAll('#story .card')].map((e) => e.getBoundingClientRect())
      .filter((r) => r.bottom > 0 && r.top < innerHeight).map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height })) : [];
    calloutEls.forEach((list, si) => {
      if (!list) return;
      const wt = view.w.get(si) ?? 0;
      const op = clamp(wt * 2.2 - 1.2);
      for (const c of list) {
        const vis = op > 0.01;
        c.el.style.visibility = c.line.style.visibility = c.ring.style.visibility = vis ? 'visible' : 'hidden';
        if (!vis) continue;
        c.el.style.opacity = c.line.style.opacity = c.ring.style.opacity = op;
        const a = proj(c.m.group.localToWorld(c.local.clone()));
        const bw = c.el.offsetWidth, bh = c.el.offsetHeight;
        const gap = phone || side ? 26 : 42;
        const dir = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1] }[c.pos];
        let x = dir[0] > 0 ? a.x + gap : dir[0] < 0 ? a.x - gap - bw : a.x - bw / 2;
        let y = dir[1] > 0 ? a.y + gap : dir[1] < 0 ? a.y - gap - bh : a.y - bh / 2;
        const top = CAPTURE ? 12 : 58;
        x = clamp(x, box.x + 10, box.x + box.w - bw - 10);
        y = clamp(y, box.y + top, box.y + box.h - bh - 8);
        for (const r of taken) if (overlaps({ x, y, w: bw, h: bh }, r, 6)) y = r.y + r.h + 8;
        // pushed off the bottom (short screens): try above the others or across the point, else stand aside
        const yMin = box.y + top, yMax = box.y + box.h - bh - 8;
        if (y > yMax) {
          const free = (px, py) => py >= yMin && py <= yMax && !taken.some((r) => overlaps({ x: px, y: py, w: bw, h: bh }, r, 6));
          const xs = [x, clamp(dir[0] > 0 ? a.x - gap - bw : a.x + gap, box.x + 10, box.x + box.w - bw - 10)];
          const ys = [clamp(a.y - bh / 2, yMin, yMax), yMin, yMax, ...taken.map((r) => r.y - bh - 8), ...taken.map((r) => r.y + r.h + 8)];
          let spot = null;
          for (const px of xs) { for (const py of ys) if (free(px, py)) { spot = [px, py]; break; } if (spot) break; }
          if (!spot) { c.el.style.visibility = c.line.style.visibility = c.ring.style.visibility = 'hidden'; continue; }
          [x, y] = spot;
        }
        if (cardRects.some((r) => overlaps({ x, y, w: bw, h: bh }, r, 0))) {
          c.el.style.visibility = c.line.style.visibility = c.ring.style.visibility = 'hidden';
          continue;
        }
        taken.push({ x, y, w: bw, h: bh });
        c.el.style.transform = `translate(${x}px, ${y}px)`;
        const cx = clamp(a.x, x, x + bw), cy = clamp(a.y, y, y + bh);
        const stroke = getComputedStyle(c.el).borderTopColor;
        Object.entries({ x1: a.x, y1: a.y, x2: cx, y2: cy, stroke, 'stroke-width': 1.3 }).forEach(([k, v]) => c.line.setAttribute(k, v));
        Object.entries({ cx: a.x, cy: a.y, fill: 'rgba(255,255,255,.55)', stroke, 'stroke-width': 1.8 }).forEach(([k, v]) => c.ring.setAttribute(k, v));
      }
    });

    // ---------- plate labels: the plate under the camera, fading with the step weights ----------
    const items = [];
    for (const [key, list] of Object.entries(placeEls)) {
      // tiers lose their place names as they stack; the rings' names come in with the rings
      const op = clamp((plateW[key] ?? 0) * 2 - 1) * (TIERS.includes(key) ? clamp(1 - stk * 3) : key === 'p6' ? clamp((fld - 0.5) / 0.4) : 1);
      const toW = (v) => list.m.group.localToWorld(v.clone());
      let k = 1;
      if (op > 0.01) { const A = proj(list.m.root.localToWorld(list.ref[0].clone())), B = proj(list.m.root.localToWorld(list.ref[1].clone())); k = clamp(Math.hypot(B.x - A.x, B.y - A.y) / list.ref[2], 0.25, 1.3); }
      for (const it of list) {
        if (it.plinth) continue;   // placed above
        if (op <= 0.01) { it.el.style.opacity = 0; it.el.style.visibility = 'hidden'; continue; }
        it.el.style.opacity = op;
        const p = proj(toW(it.local));
        let ang = 0;
        if (it.alongLocal) {
          const q = proj(toW(it.alongLocal));
          ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
          if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        }
        const want = it.alt && (W < 760 || side) ? it.alt : it.html;
        if (want && it.cur !== want) { it.el.innerHTML = want; it.cur = want; it.w = 0; }
        if (!it.w || it.W !== W) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; it.W = W; }
        if (!it.w || !it.h) continue;   // hidden by the stylesheet at this width
        const r = (ang * Math.PI) / 180, c = Math.abs(Math.cos(r)), s2 = Math.abs(Math.sin(r));
        const bw = it.w * c + it.h * s2, bh = it.w * s2 + it.h * c;
        const f = it.tick || it.fixed ? 1 : k;
        const cx = p.x + it.dx * f, cy = p.y + it.dy * f;
        items.push({ it, cx, cy, bw, bh, ang });
      }
    }
    // place in priority order; nudge up or down a line, else hide
    items.sort((a, b) => a.it.prio - b.it.prio);
    for (const { it, cx, cy, bw, bh, ang } of items) {
      const tries = it.nudge ? [0, -1, 1, -2, 2] : [0];
      let spot = null;
      for (const t of tries) {
        const rect = { x: cx - bw / 2, y: cy - bh / 2 + t * (bh + 2), w: bw, h: bh };
        if (!taken.some((q) => overlaps(rect, q, 2))) { spot = rect; break; }
      }
      if (!spot) { it.el.style.visibility = 'hidden'; continue; }
      taken.push(spot);
      it.el.style.visibility = 'visible';
      const x = spot.x + bw / 2, y = spot.y + bh / 2;
      it.el.style.transform = it.tick ? `translate(${x}px, ${y - bh / 2}px) translate(-50%,0)` : `translate(${x}px, ${y}px) translate(-50%,-50%)${ang ? ` rotate(${ang}deg)` : ''}`;
    }
  }

  // ---------- dashes that move (power fast and short, water slow and long) ----------
  const movers = () => {
    const out = [];
    const p0 = mounted.p0?.plate.parts, ins = mounted.inset?.plate.parts;
    if (p0) {
      const on = (part) => part?.visible;
      if (on(p0.power)) for (const l of [p0.eLine, p0.eFeed, ...(p0.eMore ?? [])]) if (l) out.push([l, -55]);
      if (on(p0.water) && p0.wLine) out.push([p0.wLine, -22]);
      if (on(p0.cooling)) { if (p0.wLoop) out.push([p0.wLoop, -30]); (p0.hLines ?? []).forEach((l) => out.push([l, -40])); }
    }
    if (ins) for (const [l, v] of [[ins.e, -1.4], [ins.w, -0.6], [ins.h, -0.9]]) if (l) out.push([l, v]);
    return out;
  };
  let last = performance.now(), frames = 0, dead = false;
  function loop(now) {
    if (dead) return;
    requestAnimationFrame(loop);
    try { draw(now); } catch (e) { failed3D(e); }
  }
  function draw(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    const cur = STEPS[view.si] ?? STEPS[0];
    const tick = mounted[cur.plate]?.plate.tick;   // a plate that animates itself (the closing loops)
    const flows = (view.st?.build ?? 0) > 0.5 && ['p0', 'inset'].includes(cur.plate);
    const loops = tick && (view.st?.field ?? 0) > 0.9;
    if (!document.hidden && !CAPTURE && (flows || loops)) {
      if (now - last < 1000 / 31) return;     // about 30 frames per second
      if (flows) for (const [line, v] of movers()) line.material.dashOffset += v * dt;
      if (loops) tick(dt);
      needsRender = true;
    }
    last = now;
    if (!needsRender || !view.cam) return;
    needsRender = false;
    const field = view.field ?? 0;   // the closing diagram sits on a grayscale field
    scene.background.copy(SKY).lerp(FIELD, field);
    scene.fog.color.copy(scene.background);
    tableMat.color.copy(scene.background);
    catcher.visible = field < 0.5;
    placeCamera(view.cam);
    renderer.render(scene, camera);
    drawOverlay();
    frames++;
    window.__stf.frames = frames;
  }

  window.__stf = { frames: 0, render: () => { update(); request(); }, sections: () => secs.map((s) => ({ id: s.el.dataset.id ?? (s.outro ? 'outro' : 'intro'), rest: Math.round(s.rest) })), stats: () => renderer.info.render };
  // a resize that leaves the measured screen as it was (an address bar sliding) only moves the view
  const onResize = () => { const [w, h] = measure(); if (w !== W || h !== H) layout(); update(); };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', onResize);
  stop3D = () => {
    dead = true;
    removeEventListener('scroll', update);
    removeEventListener('resize', onResize);
    renderer.dispose();
  };

  // Plate 0 and the inset first, then the rest of the table in the background
  await buildPlate('p0');
  $('#loading').hidden = true;
  requestAnimationFrame(loop);
  await buildPlate('inset');
  for (const key of BUILD_ORDER.slice(2)) {
    await new Promise((r) => setTimeout(r, 30));
    if (dead) return;
    await buildPlate(key);
  }
  if (dead) return;
  layout(); update();
  window.__ready = true;
}
