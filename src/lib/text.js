// Text helpers shared by every frame and, later, the scroll engine.
// Wording comes from src/text/<version>.json (shared) merged with src/cases/<case>/text/<version>.json;
// all values from src/cases/<case>/case.json.
// Nothing here holds case facts or on-screen sentences.

// A single-file build puts every data file in globalThis.__STF_INLINE.json, keyed by the same URL.
export async function loadJSON(url) {
  const inline = globalThis.__STF_INLINE && globalThis.__STF_INLINE.json && globalThis.__STF_INLINE.json[url];
  if (inline) return inline;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}: ${res.status}`);
  return res.json();
}

// Which text file to load. A single-file build sets globalThis.__STF_VERSION, and in development
// ?v=public picks the public text. Only the wording changes between versions.
import { DEFAULT_VERSION } from '../version.js';
export const VERSIONS = ['academic', 'public'];
export function textVersion() {
  const v = globalThis.__STF_VERSION || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('v'));
  return VERSIONS.includes(v) ? v : DEFAULT_VERSION;
}
// A name followed by its claim ends in a full stop, unless it already ends in ? or !.
export const endStop = (s) => (/[.?!]$/.test(s) ? s : s + '.');
export const textURL = () => `./text/${textVersion()}.json`;

// Which case to show. A built case page sets globalThis.__STF_CASE, and in development ?c=<case>
// picks one (default van-wert). Each case lives in src/cases/<case>/: case.json (facts),
// story.js (layout and steps) and text/<version>.json (its wording).
export const DEFAULT_CASE = 'van-wert';
export function caseId() {
  const c = globalThis.__STF_CASE || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('c'));
  return c && /^[a-z0-9-]+$/.test(c) ? c : DEFAULT_CASE;
}
export const caseURL = (c = caseId()) => `./cases/${c}/case.json`;
export const caseTextURL = (c = caseId()) => `./cases/${c}/text/${textVersion()}.json`;

// Merge a case's wording over the shared wording. Objects merge key by key; anything else replaces.
export function mergeText(shared, own) {
  const out = { ...shared };
  for (const [k, v] of Object.entries(own ?? {})) {
    const s = out[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && s && typeof s === 'object' && !Array.isArray(s) ? mergeText(s, v) : v;
  }
  return out;
}

// The case file and the merged wording for one case.
export async function loadCase(c = caseId()) {
  const [data, shared, own] = await Promise.all([loadJSON(caseURL(c)), loadJSON(textURL()), loadJSON(caseTextURL(c))]);
  return { data, text: mergeText(shared, own) };
}

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });

// Format one fact for display. mode: undefined (value + unit), 'value' (no unit), 'round' (integer, no unit).
export function formatFact(fact, text, mode) {
  if (!fact) throw new Error('formatFact: missing fact');
  if (fact.value === null || fact.value === undefined) return text.status.unknown.name.toLowerCase();
  const approx = fact.approx ? text.approxPrefix : '';
  if (typeof fact.value === 'number') {
    if (mode === 'round') return approx + nf.format(Math.round(fact.value));
    if (fact.unit === 'USD') return approx + '$' + nf.format(fact.value);
    if (fact.unit === 'USD/ac') return approx + '$' + nf.format(fact.value) + ' ' + ((text.units && text.units['USD/ac']) || 'per ac');
    const num = fact.decimals != null
      ? new Intl.NumberFormat('en-US', { minimumFractionDigits: fact.decimals, maximumFractionDigits: fact.decimals }).format(fact.value)
      : nf.format(fact.value);
    if (mode === 'value' || !fact.unit) return approx + num;
    const unit = (text.units && text.units[fact.unit]) || fact.unit;
    return fact.unit === '%' ? `${approx}${num}%` : `${approx}${num} ${unit}`;
  }
  const unit = fact.unit && mode !== 'value' ? ' ' + ((text.units && text.units[fact.unit]) || fact.unit) : '';
  return approx + fact.value + unit;
}

// Replace {fact_id} or {fact_id|mode} placeholders. Each filled value is wrapped in a span
// that carries the fact id, so the interactive can open its source and date on tap.
// Records every fact id used in `used` (a Set) for the sources line.
export function fill(template, data, text, used) {
  return template.replace(/\{([a-z0-9_]+)(?:\|([a-z]+))?\}/g, (m, id, mode) => {
    if (data.facts[id]) {
      used && used.add(id);
      const f = data.facts[id];
      return `<span class="num" data-fact="${id}" data-status="${f.status}">${formatFact(f, text, mode)}</span>`;
    }
    if (data.case[id] !== undefined) return String(data.case[id]);
    throw new Error(`Unknown placeholder {${id}} in text`);
  });
}

// Chicago author-date source line: the in-text cites of every reference behind the facts used,
// plus any extra reference ids (map data), sorted as in the reference list and joined by semicolons.
export function sourcesLine(ids, data, extra = []) {
  const refs = new Set(extra);
  for (const id of ids) {
    const f = data.facts[id];
    if (!f || f.status === 'unknown') continue;
    (f.refs ?? []).forEach((r) => refs.add(r));
  }
  return citeList([...refs], data);
}

export function citeList(refIds, data) {
  return refIds.map((r) => {
    const e = data.references[r];
    if (!e) throw new Error('Unknown reference ' + r);
    return e;
  }).sort((a, b) => a.sort.localeCompare(b.sort)).map((e) => e.cite).join('; ');
}

// The whole reference list, theory (text file) and case sources (case file), in Chicago order.
export function referenceList(data, text) {
  return [...text.references, ...Object.values(data.references)]
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .map((r) => r.text);
}

// URL of an image or other asset, inlined as a data URI in the single-file build.
export function asset(url) {
  return (globalThis.__STF_INLINE && globalThis.__STF_INLINE.img && globalThis.__STF_INLINE.img[url]) || url;
}
