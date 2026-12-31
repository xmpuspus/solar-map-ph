# Contributing to SolarMap.PH

Thanks for considering a contribution. This repo welcomes:

1. Report false positives in `site/public/data/per_building_solar_ncr.geojson` with the building’s OSM ID and a screenshot.
2. Fill gaps in LGU permit data in `pipeline/lgu_friction.json`. Include a source URL in the PR.
3. Extend the survey beyond the Meralco franchise. See [the regional guide](examples/run_on_new_region.md) for Cebu, Davao and Iloilo.
4. To propose a faster or more accurate encoder than CLIP ViT-L/14, open an issue first. Explain the expected gain in one paragraph.
5. Review code or fix bugs in `detection/` or `pipeline/`.

## Dev setup

```bash
git clone https://github.com/xmpuspus/solar-map-ph
cd solar-map-ph
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pip install pytest matplotlib

# Check the tracked classifier without retraining.
make -o detection/train/clf_v5.joblib hash-verify    # SHA-256 prefix 5cc0a093c5279fd9
make test
make check-region-pii
python3 scripts/check_no_residential_leaks.py
```

For the Astro site, use Node 24, pnpm 9.12.3 and Chrome. The browser suites run against the local build with fixture responses.

```bash
cd site
pnpm install --frozen-lockfile
pnpm dev            # http://localhost:4321
pnpm typecheck      # must be clean before opening a PR
pnpm build          # production build, must succeed
node --test tests/no-export.test.mjs tests/planning.test.mjs
node --test tests/*.browser.mjs
```

## PR conventions

- Branch naming: `fix/<short-slug>`, `feat/<short-slug>`, `docs/<short-slug>`.
- One logical change per PR. Bundling unrelated fixes makes review slow and increases the chance of revert.
- Update `CHANGELOG.md` under the `Unreleased` heading with one line describing the change.
- If the change affects the classifier, calibration, or scan logic: re-run `make plots` and include the new figures.
- If you change pinned requirements, training or dataset construction, run `make hash-verify`. Update `EXPECTED_HASH` in the Makefile only after you explain and confirm a change in the trained model.

## Testing expectations

| Change type | Required tests |
|---|---|
| New helper function | Pure-function test in `tests/test_<module>.py` |
| Bug fix | Regression test that fails on the broken code and passes after the fix |
| Pipeline behavior change | Manual rerun against the cached imagery + diff against prior output |
| Site UI change | `pnpm typecheck` clean and `pnpm build` succeeds; describe browser checks in the PR body |

Never silence a failing test by editing the assertion. If the test was wrong, document why in the PR body.

## Code style

- Use Python 3.11+, `ruff format` and `ruff check`. Reserve bare `except:` for the documented urllib retry helpers.
- Use TypeScript strict mode and Astro 7. Restrict `any` casts to library boundaries.
- In Markdown, use `--`, a comma or a period in place of an em dash. Follow the style in `README.md`.

## Reporting a security issue

Do not open a public issue. Use the [GitHub Security Advisory form](https://github.com/xmpuspus/solar-map-ph/security/advisories/new). See [SECURITY.md](SECURITY.md) for what's in scope.

## Code of conduct

This project follows the [Contributor Covenant 2.1](CODE_OF_CONDUCT.md). Be kind and ask before assuming. We prohibit harassment.
