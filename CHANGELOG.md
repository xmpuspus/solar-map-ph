# Changelog

All notable changes to SolarMap.PH are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Clear the export rate when switching utilities or switching to or from a custom rate, even when export credits are off.
- Show first-year bill reductions without export credits alongside the quote comparison and flag when recovering the extra cost depends on those credits.
- Link quote comparisons and city estimates to the safety checklist and the official DOE Solar PV Installer Registry.
- Improve keyboard access, address suggestions, mobile quote errors, survey navigation and diagrams. Direct private removal requests to email.
- Compare two solar quotes with monthly sunlight, daytime use, dated utility examples and optional export credits. Print a brief or download both monthly series.
- Use billed kWh to limit peso estimates and apply the same roof-space calculation to mapped and entered areas.
- Distinguish unavailable survey coverage from measured zero. Hide the close-up outline if only wider imagery loads.
- Compare eight survey areas, switch areas on the map and download a dated CSV. Count Greater Metro Manila municipalities separately from regional layers.
- Replace the undocumented latitude adjustment with monthly NASA POWER profiles. See the [calculation and data refresh guide](docs/research/solar-planning-2026-12.md).

## [1.2.0] - 2026-05-15 - Cross-domain gap-closing: clf_v5, per-domain calibration, honest attribution

The v1.1 cross-domain regions shipped uncalibrated. v1.2 closes that gap. It
starts from a domain-shift measurement that gates everything, then retrains
region-stratified, calibrates per domain on a scan-realistic holdout, fixes
the silent LGU undercount, adds region OSM cross-match, and adds SAM kWp.

### Added

- **Step 1 domain-shift gate** (`docs/research/v12-domain-shift.md`,
  `detection/train/domain_shift.py`). Centroid-cosine / MMD / domain-AUC
  between the NCR training distribution and each region's scan tiles. Finding:
  pure geographic shift is within-envelope for all seven regions (geo-cos
  0.038–0.052, at or below the in-domain anchor floor 0.0547); the dominant
  problem is a calibration gap — a linear probe separates the curated training
  set from the natural scan distribution at AUC≈0.88 even within NCR, so the
  v1.1 implied precision was an overestimate everywhere.
- **`clf_v5`** (`detection/train/train_v5.py`), region-stratified retrain.
  `dataset_v5` = `dataset_v4` + 210 cross-domain positives (OSM-roof +
  spot-check) + 4 spot-check FP hard negatives + 3 OSM ground-mount. New
  canonical sha256 `5cc0a093c5279fd9`; Makefile / `verify_clf.py` /
  `verify_v11_release.py` hash gates updated; bit-exact reproducible.
- **Per-domain calibration** (`detection/train/v5_region_holdout/`). Platt fit
  on each region's scan-realistic holdout (held-out positives vs a uniform
  random scan-tile negative proxy, ~1–3% PU noise so precision is a
  conservative lower bound). A degeneracy guard rejects non-discriminative
  fits. Calibrated: cebu (P@0.85≈1.00), iloilo (≈0.80), calabarzon (≈0.67).
  davao/cdo/legazpi/bacolod flagged uncalibrated (low n) and ship as candidate
  inventory rather than carrying a fabricated CI.
- **Region OSM cross-match** (`detection/scan/match_against_osm_regions.py`).
  Every region's detections now carry a real `osm_status` and per-city
  `n_new_high`: cebu 83% of high-conf new, calabarzon 91%, iloilo 33%, cdo
  67%. The informal-solar-gap thesis is now supported for all franchises, not
  only NCR.
- 32 spot-check verdicts harvested to structured labels
  (`detection/train/region_labels.jsonl`); per-region OSM positive bootstrap
  (`detection/bootstrap/osm_solar_<region>.geojson`).
- SAM per-detection panel-area + conservative `kwp_estimate` (0.15 kWp/m²) as
  scalar properties on the existing point-tile features — privacy boundary
  unchanged, `check_region_no_pii` still green. Each mask is verified
  (area+colour gate → CLIP + clf_v5 semantic check, combined ≥ 0.70) before
  its area counts, so whole dark roofs are not mistaken for panels. Aggregate
  **~174 MWp** across the seven regions (Calabarzon ~92, Cebu ~49, Davao ~24);
  Legazpi's lone known-false-positive detection correctly estimates 0 kWp.

### Fixed

- **LGU city-attribution undercount.** v1.1 detections outside a mapped
  served-LGU polygon were assigned `lgu_name: null` and silently dropped from
  the published city tables (cebu was 84% null). v1.2: a verified
  served-LGU → OSM relation-ID override map (`served_lgu_osm_map.json`)
  recovers EB Magalona (Bacolod) and Panabo (Davao); detections outside every
  served polygon now get an explicit `(outside mapped franchise LGUs)` bucket.
  `lgu_name: null` is now zero across all seven regions; city tables and
  published totals reconcile. Municipalities OSM has no admin relation for are
  documented in the override map's `_known_limitation`.

### Notes

- NCR's published detections remain `clf_v4`-scored; v1.2 does not re-scan
  NCR. `clf_v5` is the canonical model for future scans and quarterly
  refreshes. Detection counts per region are unchanged from v1.1 (same
  `scan_results.jsonl`); v1.2 improves attribution, calibration, and metadata
  honesty, not the detection set.

## [1.1.1] - 2026-05-15 - Calabarzon complete + Bacolod + map overlay

### Added

- **Bacolod / Negros Occidental (CENECO)** added as the seventh v1.1 cross-domain region. 1 high-confidence + 2 candidate detections across 2,685 built-up tiles; spot-check 3/3 confirmed real rooftop solar. 6/7 served LGUs mapped (EB Magalona's OSM admin polygon uses a non-canonical name).
- `/map` now renders the v1.1 cross-domain detections as steel-blue dots alongside the calibrated NCR orange/green/gray layers. Legend distinguishes the calibrated NCR layer from the uncalibrated v1.1 layer. Click any blue dot for a cross-domain disclosure card. `/map?region=<slug>` deep-links to any region's bbox.
- Playwright-verified visual regression: NCR-default fit, country-wide fit (all v1.1 clusters visible), and `/map?region=cebu` deep-link all render correctly on the live site.

### Changed

- **Calabarzon scan completed.** The v1.1.0 tag shipped Calabarzon as `scan_status: "partial"` (1,776 / 18,695 tiles, 9.5%, Esri-throttled). The resume completed the remaining 16,919 tiles: **106 high-confidence + 80 candidate detections across 10 LGUs** (Calamba 15+19, Tanauan 12+3, Santo Tomas 9+5, Santa Rosa 6+10, Lipa 5+1). Spot-check 5/5 confirmed real rooftop solar. The published GeoJSON now ships with `status: "complete"` overriding the partial metadata. This is the second-largest detection inventory after NCR.
- Combined v1.1 cross-domain total: **177 high-confidence + 167 candidate detections** across all seven regions. Spot-check: 28/32 rooftop (87.5%), 3 ground-mount, 1 blue-roof FP.
- README full audit: every section refreshed for v1.1 — tagline, repo layout, headline numbers split into NCR (calibrated) vs v1.1 (cross-domain), what's-new section, quarterly cadence, contributing priorities.
- `regions.json` copied to `site/src/data/regions.json` so the Vercel build (project root = `site/`) can import it; `verify_v11_release.py` asserts the two stay byte-identical.

## [1.1.0] - 2026-05-15 - multi-region scale-up

### Added

- v1.1 multi-region scale-up. The same `clf_v4.joblib` classifier (sha256 `56900722a8427be4`) is applied without retraining across additional Philippine cities and franchises: Cebu Metro (VECO), Davao City (DLPC), Iloilo Metro (MORE), Cagayan de Oro (CEPALCO), Legazpi (ALECO), and the Calabarzon belt south of Meralco (BATELEC/FLECO/QUEZELCO et al). Tag ships with five of six regions complete; Calabarzon (largest, ~18k built-up tiles) publishes as a follow-up commit once its scan finishes. Configs in `pipeline/regions/regions.json`; per-region polygon files in `pipeline/regions/<slug>_lgus.geojson`; detection points in `site/public/data/rooftop_solar_<slug>.geojson`.
- Headline counts per region (high-confidence + candidate detections):
  - Cebu Metro: 36 + 53 across 4,142 built-up tiles. Spot-check 7/8 rooftop, 1/8 ground-mount.
  - Davao City: 28 + 19 across 5,295 built-up tiles. Spot-check 5/5 rooftop.
  - Iloilo Metro: 3 + 6 across 2,456 built-up tiles. Spot-check 5/5 rooftop.
  - Cagayan de Oro: 3 + 6 across 2,704 built-up tiles. Spot-check 3/5 rooftop, 2/5 ground-mount.
  - Legazpi: 0 + 1 across 734 built-up tiles. Single candidate is a false-positive blue stadium roof.
  - Calabarzon (partial): 1 + 4 across 1,776 of 18,695 built-up tiles (9.5% coverage). The overnight scan hit an Esri imagery service throttle at ~1,800 tiles; the partial inventory ships with `scan_status: "partial"` in the GeoJSON metadata. Resume the scan with `bash scripts/run_all_v11_regions.sh` once the upstream throttle clears.
- `/regions` page documents per-region coverage, the cross-domain calibration status, and the link to each region's raw GeoJSON. Header gains a `regions` link.
- `detection/scan/region_scan.py` and `detection/scan/aggregate_region.py`: region-aware scanner + aggregator. Each region scan runs the ESA WorldCover built-up prefilter to skip ocean/forest tiles before paying the Esri + CLIP cost.
- `pipeline/regions/fetch_region_polygons.py`: queries OSM Overpass for the franchise's served LGUs and writes a per-region polygon GeoJSON for city assignment at aggregation time.
- `scripts/check_region_no_pii.py`: enforces that every published `rooftop_solar_<region>.geojson` is point-tile-only with no `is_residential`, `building_osm_id`, `address`, or other PII fields. CI gate.
- `scripts/verify_v11_release.py`: runs the full v1.1 pre-release gate (region GeoJSONs valid, PII clean, classifier hash matches, requirements pinned, site builds).
- `docs/screenshots/qa-2026-05/region-spot-check/cebu_findings.md`: Cebu cross-domain spot-check (6/8 confirmed rooftop, 1/8 ground-mount, 1/8 deferred). Same ground-mount false-positive class surfaced in NCR's audit.

### Changed

- `/faq` "I found a bug or have a contribution" entry now lists the six v1.1 regions where the classifier is not yet calibrated, with a pointer to `/regions`.
- `detection/scan/region_scan.py` defaults `TILE_PX` to 400 (override via `SOLAR_MAP_PH_TILE_PX`). NCR's scanner keeps the proven 600 px because Esri serves NCR at that density; outside Metro Manila, Esri's World Imagery max-zoom is lower and 600 px returns HTTP 500. 400 px is universal across the Philippine regions we ship and CLIP-ViT-L/14 down-samples to 224 internally anyway.
- Rebranded from `ghost-watts` to `SolarMap.PH`. Python package renamed `ghost_watts` -> `solar_map_ph`. Repo slug, Docker image tag, and HuggingFace artifact moved to `solar-map-ph`. Data product filenames renamed (`solar_map_ph_2026Q2.geojson`, `solar_map_ph_summary_2026Q2.json`). No model changes: classifier `clf_v4.joblib` sha256 prefix `56900722a8427be4` is preserved.
- Tagline now includes explicit coverage caveat: "Current coverage: Greater Metro Manila." Quarterly releases will expand to additional Philippine distribution-utility franchises (VECO, DLPC, MORE, CEPALCO).
- README, `/map`, `/methodology`, and `/safety` now reconcile to the canonical scan numbers (515 detections, 280 high-confidence, 384 per-building polygons, 69.9 MWp aggregate, 41 cities). The "87% absent from prior public map" claim now carries an explicit 200 m proximity-threshold footnote referencing DeepSolar (Stanford, 2018) and SPECTRUM (ICSC, 2025).
- Homeowner-tool privacy posture restated to be honest about third-party geocoder visibility: address queries reach Photon, Nominatim, Overpass, Esri, and PVGIS directly from the browser. No server operated by SolarMap.PH logs the address; the CSP enumerates the only endpoints the browser can reach.
- Ruff configuration adds `per-file-ignores` for research/scripts directories (`detection/**`, `pipeline/**`, `scripts/**`, `examples/**`, `site/scripts/**`) to keep the lint-strictness floor on library code while tolerating stylistic nits in one-off research scripts.

### Added

- `/privacy` page documenting publication boundary, RA 10173 §3(g) posture, DPO (self-designated), takedown channel (5 working days ack, 14 working days removal), CSP-enumerated third-party endpoints, and a no-telemetry statement.
- `docs/privacy-impact-assessment.md`: full Privacy Impact Assessment under RA 10173 with risk/mitigation table, data lifecycle, and review cadence. Self-conducted PIA; formal NPC voluntary advisory opinion deferred to the post-launch quarter.
- `/faq` page with 13 plain-language questions covering accuracy, error sources, residential-exclusion policy, RA 10173 posture, imagery licensing, homeowner-tool data flow, contribution paths, takedown.
- `.github/ISSUE_TEMPLATE/takedown.md` for structured takedown requests with a public audit trail.
- `scripts/check_no_residential_leaks.py`: build-time sanity check that no residential roofs leak into `per_building_solar_ncr.geojson`. Exits non-zero on any leak.
- `scripts/verify_clf.py`: hash-verify a classifier `.joblib` before invoking `joblib.load`. Recommended for any classifier file received from a third party.
- `docs/research/related-work.md`: credit and context for related projects in the same space, including SPECTRUM (ICSC, July 2025), DeepSolar (Stanford, 2018), PV_Pipeline, Global Solar Atlas, REMap (DOE/NREB), and the input/encoder dependency chain.
- Footer privacy-and-takedown panel and public-records disclaimer block. Header now exposes `/faq` and `/privacy` routes.
- MapView corner attribution credit line ("Imagery © Esri, Maxar, Earthstar Geographics. Buildings © OpenStreetMap contributors.").
- `site/public/robots.txt` (allow all).
- Self-designated DPO contact: `xpuspus@gmail.com`.

## [1.0.0] - 2026-05-12 - inaugural public release

### Added

- Open-source release on GitHub under MIT (code) + CC-BY-4.0 (data).
- Deterministic Docker build: `make hash-verify` asserts `clf_v4.joblib` sha256 `56900722a8427be4` from cached `dataset_v4.npz` embeddings.
- Isotonic-regression alternative to Platt calibration plus Brier scores for both methods, written into `clf_v4_calibration.json`.
- `scripts/plot_pr_curve.py` and `make plots` produce publication-quality PR, ROC, and reliability-diagram figures into `docs/figures/`.
- Privacy boundary: published per-building dataset suppresses residential roofs and emits a privacy-safe `residential_solar_aggregate.json` with counts and total kWp only.
- CI gates: site typecheck, site build, pipeline dry-run, classifier hash-verify, pytest suite.
- Community files: `CITATION.cff`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, GitHub issue templates, PR template, Dependabot config.
- Documentation: `MODEL_CARD.md`, `BENCHMARKS.md`, `site/public/data/SCHEMA.md`, active-learning protocol in `detection/active_learning.md`.
- Generic-region support: `--region-polygon` flag on `pipeline.py` and `ncr_scan.py` for running the pipeline outside Metro Manila. See `examples/run_on_new_region.md`.

### Changed

- `clf_v4` calibrated headline reported as F1 = 0.870, precision 95.9%, recall 79.7% at threshold 0.85 on the honest 20% held-out source-disjoint split. README, detection/README, site copy, and methodology page all reference the same number.
- Production Content Security Policy widened to allow Photon (Komoot), Overpass-API, and Esri World Imagery, which the homeowner tool needs at runtime.
- Mermaid diagram library bundled via npm instead of jsDelivr CDN.
- `pipeline/requirements.txt` pinned to `==` versions and pruned of unused dependencies (`geopandas`, `pandas`, `pyarrow`, `shapely`).
- `build_dataset_v3.py` augment seeds now derived via `hashlib.sha256` instead of Python's salted `hash()`, so seeded augmentations are stable across process restarts and `PYTHONHASHSEED` values.
- The homeowner roof-lookup component renamed from `BubongTool.astro` to `RoofLookup.astro`; the `/bubong` route now permanent-redirects to `/`.
- Per-tile fetch errors are now logged with an `error` field in the JSONL output (previously just `fetch_ok: false`).
- JSONL writes during scan now `fsync` after each flush.
- `--reuse-tiles` backup files now timestamped so consecutive runs don't overwrite the previous backup.
- Overpass rate limit raised to 1.1 s per call (was 0.05 s) to respect the upstream guideline; cache hits do not sleep.
- `pipeline.py` fails loud if more than 20% of cities fail, instead of silently shipping a sparse GeoJSON.
- `scrape_meralco.py` persists partial extractions instead of treating "one of two fields missing" as a total failure.

### Fixed

- Leap-year crash in `pipeline.py` when a Q1 quarter end-day was applied to a non-leap baseline year.
- `circle-stroke-dasharray` removed from the orphan-detections MapLibre layer (not a valid circle-layer property and was silently ignored).
- Pre-existing TypeScript errors in `site/src/components/MapView.astro` (GeoJSON cast, `d3-scale-chromatic` declaration file).

### Removed

- The `tmp/ultrawork-clf-v4-20260509/` directory of internal session logs and the `docs/superpowers/specs/` design-spec scaffolding (never intended for public release).
- The duplicate `/bubong` route.
- The 27 residential roof polygons that the prior `per_building_solar_ncr.geojson` revealed at sub-meter precision.

### Security

- Hardcoded personal email removed from `pipeline/fetch_boundaries.py` User-Agent string.
- The `joblib.load` pickle-RCE surface documented in `SECURITY.md` for downstream forks.
- CSP `connect-src` and `img-src` audited and reconciled against runtime fetches.
