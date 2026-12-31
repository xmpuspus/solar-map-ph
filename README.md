# SolarMap.PH

[![CI](https://github.com/xmpuspus/solar-map-ph/actions/workflows/ci.yml/badge.svg)](https://github.com/xmpuspus/solar-map-ph/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Data: CC-BY-4.0](https://img.shields.io/badge/data-CC--BY--4.0-blue.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-blue.svg)](https://www.python.org/downloads/)
[![Reproducible build](https://img.shields.io/badge/build-deterministic%20sha256%205cc0a093-success.svg)](#detection-pipeline-reproducible)
[![F1 0.87](https://img.shields.io/badge/F1-0.87%20%40%20t%3D0.85-success.svg)](MODEL_CARD.md)
[![DOI](https://zenodo.org/badge/1238545684.svg)](https://doi.org/10.5281/zenodo.20178050)

SolarMap.PH helps Philippine households compare rooftop solar quotes and lets researchers inspect satellite detections across eight survey areas. The site runs in the browser without an account.

[Check your roof](https://solarmap.ph/) · [Estimate by city](https://solarmap.ph/me) · [Compare two quotes](https://solarmap.ph/compare) · [Explore the map](https://solarmap.ph/map) · [Download regional counts](https://solarmap.ph/data/regional-survey.csv)

![A rooftop survey preview, a comparison of two solar quotes as daytime use changes, and the regional data table](docs/screenshots/map-hero.gif)

## Would more panels lower your bill?

Try [the quote comparison](https://solarmap.ph/compare) with 100 kWh per month, a ₱6,000 monthly bill, ₱12 per kWh and 50% daytime use. Keep the example sizes, leave export credits off and use the Greater Metro Manila sunlight profile. Both systems offset **₱7,200 per year** in this example. Each can meet the daytime load of 50 kWh per month. The larger array produces more surplus.

- Start with your own bill, average kWh and two all-in installed prices. Pick a dated utility example or type your own rate. Sunlight location and utility are separate choices.
- Change daytime demand and performance to see how much the result depends on them. Enter an export rate only if your utility confirms it applies. The planner counts credits up to the remaining monthly bill and excludes any carryover.
- Print the installer brief or download both monthly series as CSV. Check shading, hourly demand, actual charges, permitting and roof condition before signing. Simple payback excludes financing, equipment replacement, ageing and upkeep.

The [roof lookup](https://solarmap.ph/) estimates space from OpenStreetMap footprints. The [city calculator](https://solarmap.ph/me) takes an area you enter. Both assume 80% usable area and 0.15 kWp per usable m². Their annual scenarios vary the share of generation used on site. The quote planner instead varies the share of demand during solar hours each month. Read the [calculation](https://solarmap.ph/methodology#planner) and [product comparison, usability checks and data sources](docs/research/solar-planning-2026-12.md).

## What the satellite survey covers

The [map](https://solarmap.ph/map) shades each city by high-tier tiles per km². Gray areas lack a published count. Select a city to see its boundary and counts.

The [regional table](https://solarmap.ph/regions) and [CSV](https://solarmap.ph/data/regional-survey.csv) use the published GeoJSON files. Each row gives the processing date, area, calibration status, scan count and score tiers. Image dates can differ. The May 2026 files contain **681 high-tier or candidate image tiles** and 178 below-tier records. Each tile spans 240 m. A tile can cover several buildings and an array can span several tiles.

| Published area group | High tier | Candidates | Below tier | Evidence |
|---|---:|---:|---:|---|
| Greater Metro Manila | 280 | 235 | 0 | NCR holdout |
| Cebu, Iloilo and Calabarzon | 39 | 67 | 178 | Separate local holdouts |
| Davao, Cagayan de Oro, Legazpi and Bacolod | 32 | 28 | 0 | Raw scores for review |

The Greater Metro Manila layer has detections in 41 of 61 surveyed cities and municipalities. Of the 277 high-tier tiles inside those boundaries, 242 lacked a nearby OpenStreetMap solar tag within 200 m. The survey cannot determine registration, installation date or spare grid capacity. [Open Cebu directly](https://solarmap.ph/map?region=cebu) or [check the data fields](site/public/data/SCHEMA.md).

The published NCR layer uses classifier v4. On its source-disjoint holdout, precision was 95.9% and recall 79.7% at 0.85. Other areas need their own evidence. See the [model card](MODEL_CARD.md), [calibration study](docs/research/v12-domain-shift.md), [benchmarks](BENCHMARKS.md) and [regional extension guide](examples/run_on_new_region.md).

## Privacy and corrections

The quote and city tools calculate locally. Photon receives typed search text. Nominatim may receive a submitted search. Overpass receives coordinates and Esri receives imagery bounds.

A copied address link includes that address. Opening a comparison from a result transfers only numeric inputs in a URL fragment that the planner clears. CSVs and printed briefs contain your inputs.

Public per-building polygons exclude known residential roofs. Residential counts are aggregate only. See [privacy](https://solarmap.ph/privacy), [the impact assessment](docs/privacy-impact-assessment.md) and [security reporting](SECURITY.md). For a private takedown request email xpuspus@gmail.com with subject *Takedown request*. Avoid sharing personal addresses in public issues.

## Run the site locally

Use Node 24, pnpm 9.12.3 and Chrome. Set `CHROMIUM_PATH` if Chrome has a nonstandard location.

```bash
cd site
pnpm install --frozen-lockfile
pnpm dev
```

Run `make test-release` from the repository root for Python and planner unit tests. Build before running the offline browser suites. They read the generated HTML and assets and supply fixture responses for external services.

```bash
cd site
pnpm build
node --test tests/no-export.test.mjs tests/planning.test.mjs
node --test tests/*.browser.mjs
```

To refresh the walkthrough, serve `site/dist` on localhost port 4321. From `site/` run `node scripts/record-planner.mjs` with Chrome, Playwright’s video recorder and FFmpeg installed. It writes `docs/screenshots/map-hero.gif`. To encode an existing capture, run `node scripts/record-planner.mjs --from-video path/to/recording.webm`. Run `node scripts/verify-live.mjs https://solarmap.ph` after deployment to check the public data, rendered pages and live lookup providers.

## Detection pipeline (reproducible)

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt pytest
make test
make check-region-pii
python3 scripts/check_no_residential_leaks.py
make -o detection/train/clf_v5.joblib hash-verify
```

The last command checks the tracked v5 classifier against SHA-256 prefix `5cc0a093c5279fd9` without training. See [detection](detection/README.md) for CLIP embeddings, logistic regression, calibration, scans and SAM localization. The [Earth Engine pipeline](pipeline/pipeline.py) produces a separate city indicator. Set `TMPDIR` to a writable temporary directory and test the output path without credentials using `python3 pipeline/pipeline.py --quarter 2026Q2 --baseline 2022 --dry-run --out-dir "$TMPDIR/solar-dry-run"`. A dry run writes a stub. Keep it outside the public data directory.

## Data and attribution

- [NASA POWER](https://power.larc.nasa.gov/docs/referencing/) supplies monthly horizontal solar irradiation. NASA Langley Research Center POWER Project, funded by NASA Earth Science Division. POWER Climatology API v2.10.2, accessed 2026-12-31. See [eight reference points](site/public/data/solar-climate.json).
- The Philippine [DOE Portal](https://doe.gov.ph/data-and-prices/electricity) supplies seven dated residential examples. [Meralco](https://www.meralco.com.ph/media/advisories/higher-residential-rates-this-december-2026) supplies the 200 kWh benchmark. [Input maintenance](docs/research/solar-planning-2026-12.md) covers dates and refresh commands.
- Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community. Building and boundary data © OpenStreetMap contributors, ODbL. The survey also uses ESA WorldCover. The city pipeline uses Sentinel-2, Landsat, VIIRS and Microsoft building footprints.
- [MIT for code and CC BY 4.0 for original survey data](LICENSE). Third-party inputs keep their source terms. Cite with [CITATION.cff](CITATION.cff). SolarMap.PH is independent of the utilities mentioned here.

See [contributing](CONTRIBUTING.md), [release notes](CHANGELOG.md) and the [code of conduct](CODE_OF_CONDUCT.md).
