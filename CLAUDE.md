# STF Interactive

Scroll-driven 3D explainers that read AI data center campuses through the Sociospatial Throughput Framework (STF), by Spencer Ferrier. Each case follows one campus through six scale models on one table, from the fence line to the planet. Cases are grouped by design type on an index page.

## Two repositories, one engine

- `spencerferrier/sociospatial-throughput-framework` is the academic version and the home of the engine. Make every code change here.
- `spencerferrier/where-the-cloud-lands` is the public version. It holds the same code with plain-language wording.
- After a code change, run `node scripts/sync-public.mjs ../where-the-cloud-lands` from the academic repository. It copies `src/` and `scripts/` but never the wording files, `README.md`, `renders/`, `export/` or `site/`. Then build and check the public pages too.
- Each repository's own wording sits in `src/text/<version>.json` and `src/cases/<case>/text/<version>.json`. `src/version.js` names the version the repository serves.
- GitHub Pages publishes `site/` from `main` through `.github/workflows/pages.yml`. A push to `main` changes the live site, so push to `main` only when the user asks. Work in progress goes on a branch.

## Layout

```
src/
  index.html            case page template (in development, ?c=<case> picks the case, ?v=public the wording)
  scroll/engine.js      the shared engine: pinned canvas, cards, camera, glossary, fallback stills
  scroll.css            shared styles and fonts
  lib/                  shared helpers (text.js wording and facts, parts.js, mount.js, geo3d.js, stage.js)
  scenes/               scale model builders. plate4 to plate6 and inset are shared. plate0 to plate3 are Van Wert's.
  text/<version>.json   wording shared by every case: framework, variables, propositions, glossary, buttons, index
  cases/
    cases.json          every case in index order, with its design type letter and status
    <case>/case.json    facts: value, unit, status, source, date and Chicago references for each
    <case>/story.js     plates on the table, camera views, steps and callouts (layout only, no wording)
    <case>/entry.js     hands the story to the engine
    <case>/text/<version>.json   this case's wording, merged over src/text/<version>.json
  data/geo/             Van Wert's geography (scripts/build-geo.mjs). New cases keep theirs in src/cases/<case>/geo/.
  frames/, frame.html   the Session 0 still frames (Van Wert), rendered by scripts/render-frame.mjs
scripts/
  build-site.mjs        builds site/: index, shared engine in site/assets/, one page per open case
  shoot-scroll.mjs      screenshots each step (also makes the fallback stills)
  sync-public.mjs       copies the shared code to the public repository
renders/stills/<case>/  fallback stills per case (public repository: the same path with its own wording)
```

## Adding a case

1. Name it by place, lowercase with hyphens. The name is its folder and its web address, for example `new-albany` for `/new-albany/`. The design type letter lives in `cases.json`, not in the address, so a case can be reclassified without breaking links.
2. Research first and stop for the user's approval of the case profile (flow table with the eleven variables, gaps marked, timeline). Build nothing before that.
3. Write `src/cases/<case>/case.json` in the Van Wert format. Every fact has value, unit, status (documented, claimed, projected or unknown), source, date and refs.
4. Write `story.js` and `entry.js` (copy Van Wert's). Each case draws its own Plates 0 and 1 as new scene files. Reuse Plates 2 to 5 where the region already exists (Plate 3 for PJM is shared by the Ohio and Pennsylvania cases) and the shared Plates 4 to 6.
5. Write the case wording in `src/cases/<case>/text/academic.json`, then the public wording in the public repository.
6. Set its status in `cases.json` to `open`, run `npm run build`, make its fallback stills, and check the page at 390 px and 1280 px wide.

## Next case: Type B, New Albany

| | |
|---|---|
| Design type | B, patchwork cluster |
| Form | Halls plus tents across a park |
| Cooling | Mixed, to be verified |
| Power | Grid plus on-site gas |
| Lead case | Meta Prometheus, New Albany, Ohio |
| Case id | `new-albany` (status `open` in `cases.json`) |
| Status | Operating and expanding, as of December 17, 2026 (epoch.ai data center directory, October 2, 2026) |
| Why include it | The author's worked case already. Its tents and turbines look like nothing else. |

- Build order after Van Wert (A) is B, D, G, C, E, F.
- New Albany sits in PJM, like Van Wert, so the PJM Plate 3 can be shared where the drawing allows. Its Plates 0 and 1 are new. Plates 4 and 5 are shared by every case. Plate 2 depends on its metropolitan region, which is not Van Wert's.
- The Van Wert first read contrasts Van Wert with New Albany as a "rentier-broker" locale. Treat that as a proposition to test against the New Albany research, not as a finding.
- Type B's cooling and the role of on-site gas are working descriptions. Verify them in the research before drawing them, and draw what stays unconfirmed as unknown.
- The case profile is research for the author's approval. Deliver it as a private artifact, not a file in either repository, since both are public.

## Rules

- Never invent a number. A gap is drawn as a dashed wireframe and labeled "not disclosed".
- Honest drawing. Documented is solid, claimed is an outline with see-through fill, projected is a pale ghost, unknown is a dashed wireframe.
- All on-screen wording lives in the text files, never in scene or engine code.
- Keep sourced facts and readings apart. Readings sit in cards marked Interpretation with their proposition.
- Cite in Chicago author-date style, with in-text cites and one reference list.
- Label the propositions Pr1 to Pr7, so they do not clash with the variable P. State each proposition in full, then give the reading. Do not word them with "expects", and do not open a reading with a stock lead-in such as "On a first read".
- Spell out Sociospatial Throughput Framework on screen and name every variable token shown on a frame.
- When quoting geometabolic escalation, cite Brenner and Ghosh. Explain crowding (growth crowding into the densest urban corridors) instead of naming Gottmann.
- Call the space between metropolitan edges the interstitial zone, never a blank.
- Write full sentences. Use a colon only to introduce a subject or caption and a semicolon only to join two sentences. Scale ratios such as 1:2,000 are fine.
- Use the serial comma, as in Chicago style: "water, noise, and light". Only true lists of three or more get it, not pairs or clauses. Thousands commas in numbers stay as they are.
- No em-dashes. Do not use the words "dossier", "fickle" or "coevolve", in any form (fickleness, co-evolve).
- The academic credit is "Created by Spencer Ferrier · Built with Claude Code". The public credit is "Created by Spencer Ferrier".
- Project Rainier is used by Anthropic, which makes Claude. For that case use independent sources and public records where possible, label Amazon and Anthropic statements as claimed, and say so in the method note.

## Commands

```
npm ci                                   # install (three.js 0.187.0 and the rest are pinned)
npm run build                            # site/ for GitHub Pages
node scripts/shoot-scroll.mjs 640 800 renders/stills/<case> src/index.html "c=<case>&capture=1"
npm run render -- N                      # Van Wert still frame N (0 to 6)
node scripts/sync-public.mjs ../where-the-cloud-lands
```

Chromium and Playwright are preinstalled in cloud sessions and render WebGL with software graphics.
