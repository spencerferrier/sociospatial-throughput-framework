# Reading a Data Center Across Six Scales

Scroll-driven 3D explainers of the **Sociospatial Throughput Framework (STF)**, a working framework for reading AI data centers as both metabolic nodes and second-circuit assets. Each case follows one campus from its fence line out to the planet in six scale models on one table, from 1:2,000 to 1:40,000,000. Cases are grouped by design type on an index page. The first case is QTS Van Wert in Ohio, the template for Type A, the farmland campus.

Online at https://spencerferrier.github.io/sociospatial-throughput-framework/ (the index) and https://spencerferrier.github.io/sociospatial-throughput-framework/van-wert/ (the Van Wert case).

This is the academic version. It uses the full vocabulary, with variable tokens, the six scales by their theory names, propositions Pr1 to Pr7 stated as claims to test, Chicago author-date citations and a glossary. A plain-language version of the same piece lives in the separate repository **where-the-cloud-lands**.

STF has not been peer reviewed. Case facts are sourced, and the readings are the author's, offered as propositions to test.

## What is here

- `site/` is the built site. `site/index.html` is the index, `site/van-wert/` the Van Wert case, and `site/assets/` the shared engine, styles and fonts that every case page loads once. It is published by the workflow in `.github/workflows/pages.yml` whenever `site/` changes on `main`.
- `src/cases/cases.json` lists every case in index order with its design type and status. Each open case has a folder in `src/cases/` with its case file (`case.json`), its layout and steps (`story.js`), its entry file and its wording (`text/academic.json`).
- `src/cases/van-wert/case.json` is the Van Wert case file. Each fact has a value, unit, status (documented, claimed, projected or unknown), source, date and the references behind it. Its `references` list holds every case source in Chicago author-date form.
- `src/text/academic.json` holds the wording shared by every case, including the framework statement, glossary, theory references and the index. Placeholders such as `{load_need_2028}` are filled from the case file.
- `docs/references.md` is the checked reference list for the concept sources.
- `src/scroll/engine.js` is the shared engine. `src/scenes/` builds the scale models (`plate0.js` to `plate5.js`), the 1:50 inset and the closing view (`plate6.js`) in three.js 0.187.0, from code only, with no downloaded models or photo textures.
- `src/frames/frame-N.js` sets the camera and labels for each Van Wert still frame, and `export/facebook/` holds them at 1080 x 1350.
- `src/data/geo/` holds Van Wert's geography, built from Census TIGER/Line 2025, USGS 3DEP, Natural Earth and OpenStreetMap lakes by `npm run build:geo`.
- `CLAUDE.md` explains the layout, the rules and how to add a case.

| Frame | Plate | Scale model | Shows |
|---|---|---|---|
| 0 | Node | 1:2,000 | Site frame, excavation, seven halls traced from the site plan, gaps as dashed wireframes |
| 1 | Locale | 1:20,000 | City, townships, school districts, the 684 acres, the petition, reservoirs |
| 2 | MCMR edge | 1:150,000 | Fort Wayne, Lima and the interstitial zone between them, 345 kV ties |
| 3 | Megaregional commons | 1:1,000,000 | PJM load needs, the shared $607.5M package, basin and airshed |
| 4 | National policy regime | 1:5,000,000 | Rules over Ohio as stacked layers, drawn by status |
| 5 | Planetary metabolic regime | 1:40,000,000 | Globe with compute out, carbon up and inputs of unknown origin |
| 6 | Closing view | not to scale | The six rings and the two Pr7 loops |

## How solid a thing looks

Documented facts (deed, filing, permit) are drawn solid. Company claims are an outline with a see-through fill. Projected items are a pale ghost. Anything not disclosed is a dashed wireframe labeled "not disclosed". Every number on screen opens its source and date on tap.

## Build and check

1. Run `npm ci`.
2. Serve the repository root with any static server and open `/src/index.html` (add `?c=<case>` for another case). Add `?fallback=nogl`, `?fallback=reduced` or `?fallback=error` to see the still-image fallback, or `?capture=1` to hide the cards.
3. Run `npm run render -- N` to render Van Wert frame N into `renders/frame-N.png`. `src/frame.html?f=N` shows the same frame in a browser.
4. Run `node scripts/shoot-scroll.mjs 640 800 renders/stills/van-wert src/index.html "c=van-wert&capture=1"` to remake the fallback stills, then keep the 13 files the folder already has.
5. Run `npm run build` to write `site/`, and `npm run export` to copy the frames to `export/facebook/`.
6. Run `node scripts/sync-public.mjs ../where-the-cloud-lands` to copy code changes to the public version.

`src/version.js` names the version this repository serves. If a second text file such as `src/text/public.json` is added, the build puts it in a subfolder named after it.

## Publishing with GitHub Pages

The workflow in `.github/workflows/pages.yml` uploads `site/` to GitHub Pages on every push to `main` that changes `site/`, so a push to `main` changes the live site. In the repository settings, Pages must use GitHub Actions as its source.

## License

The code and text in this repository are released under the MIT License (see `LICENSE`), copyright 2026 Spencer Ferrier. Geography drawn from other sources keeps its own terms. Census TIGER/Line and USGS 3DEP data are public domain, Natural Earth is public domain, and the lake outlines from OpenStreetMap (via geo-maps) are under the Open Database License (ODbL), © OpenStreetMap contributors. Cited articles and filings belong to their publishers.

## Credit

Created by Spencer Ferrier. Built with Claude Code, an AI coding tool made by Anthropic. The framework, the case research and the readings are the author's.
