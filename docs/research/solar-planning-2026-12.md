# A larger array can leave the bill unchanged

Reviewed on 31 December 2026. The public survey and the quote comparison answer different questions. A tile can show evidence of panels. It cannot show the right system size for a household, connection status or transformer capacity.

## What the other tools cover

| Reference | Useful feature or constraint | Decision for SolarMap.PH |
|---|---|---|
| [SolarNRG](https://solarnrg.ph/solar-calculator/) and [Bright Solar](https://brightsolar.com.ph/solar-calculator/) | Both relate system size to usage during daylight. | Compare two installed prices at the same level of daytime demand. Show surplus separately. |
| [TipidKuryente](https://tipidkuryente.ph/tools/solar-panel-calculator) | Supports a bill-based estimate and local bill reading. | Keep entry short. Accept actual billed kWh, and show when the planner inferred consumption from pesos. |
| [Solar Scout](https://www.solarscout.ph/tools/net-metering) and [Meralco](https://www.meralco.com.ph/residential/energy-solutions/solar-and-renewables/solar-net-metering) | Export eligibility and pricing matter to the comparison. | Default to zero credit. Require a separate user-entered rate for eligible exports. A residential retail benchmark cannot show the applicable credit. |
| [Global Solar Atlas](https://globalsolaratlas.info/download/philippines) and [PVGIS](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en) | The atlas distinguishes resource maps from PV output. PVGIS 5 disallows direct AJAX calls. | Use a reproducible, static monthly resource snapshot with an editable loss assumption. Link the source and avoid sending roof coordinates to a solar service. |
| [ICSC SPECTRUM](https://icsc.ngo/solar-mapper/) | Maps solar inventory for public research. | Publish a regional comparison and CSV with source files, evidence scope, processing dates and separate score tiers. Withhold residential polygons. |

## What changed after checking the existing site

The December Meralco benchmark and capped annual no-export scenarios already existed on the remote main branch. Billed kWh once changed the energy rows while leaving peso amounts unchanged. The city tool used the whole roof and the address tool used 80%. Both used a latitude adjustment with an undocumented starting yield. They now use the same roof space assumption, annual sunlight reference and billed-energy cap.

A missing neighborhood cell once produced an adoption prediction. The address tool now reports unavailable coverage. If the secondary image has a different extent it hides the close-up outline. Homeowners can enter quotes without finding a mapped building.

The map counted seven regional names alongside Greater Metro Manila municipalities. It now separates those quantities. Compare the published release with [the CSV](https://solarmap.ph/data/regional-survey.csv). The survey does not measure changes in adoption between quarters. A different classifier, scan area, image date or missed tile can change a count.

## A check you can repeat

In [Compare quotes](https://solarmap.ph/compare), enter ₱6,000/month, 100 kWh/month, ₱12/kWh, 50% daytime use, Greater Metro Manila and zero export credit. Keep the example 3 and 5 kWp systems. Each generates at least 50 kWh in every modeled month. Each can replace at most 50 × ₱12 × 12, or **₱7,200 per year**. More panels add surplus. Try a separate export rate if you have an approved arrangement.

The quick screens use shares of generation over a year. The planner uses the share of demand during solar hours each month. Those percentages have different denominators. The planner assumes perfect overlap up to the monthly daytime load and a constant monthly bill. It excludes banked credits.

Fixed charges, outages, shade, hourly mismatches, degradation, financing and maintenance can change real outcomes. This is a screening calculation before an installer visit.

## Inputs and refresh procedure

Run from the project root. Keep the earlier version if a source fails. Inspect changes to dates, units, geography and rates before committing any update.

```bash
rates_file=$(mktemp)
python3 scripts/solar_climate.py
curl --fail --location --output "$rates_file" 'https://docs.google.com/spreadsheets/d/1oGc1iGpacELS6tkHjesvAeKZo8v2iv4UkYFY04e0p-I/export?format=csv&gid=0'
python3 scripts/utility_examples.py "$rates_file" --accessed "$(date -u +%F)"
git diff -- site/public/data/solar-climate.json site/public/data/utility-examples.json
make test
cd site
pnpm install --frozen-lockfile
pnpm build
node --test tests/no-export.test.mjs tests/planning.test.mjs
node --test tests/*.browser.mjs
```

- The NASA Langley Research Center POWER Project, funded through the NASA Earth Science Division, supplied the solar data. POWER Climatology API v2.10.2, retrieved on 2026-12-31. [Attribution](https://power.larc.nasa.gov/docs/referencing/) and [raw NCR example](https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN&community=RE&longitude=121.05&latitude=14.65&format=JSON). The daily average horizontal irradiation for each calendar month covers January 2001 through December 2025. A point can share a grid cell with another city. We multiply by days per month, divide by reference irradiance of 1 kW/m² and apply the array kWp and assumed performance ratio. The model omits hourly roof detail.
- The [DOE Portal](https://doe.gov.ph/data-and-prices/electricity) supplied the Residential Historical Summary on 2026-12-31. The seven examples use the latest numeric month available per selected utility. A missing December value leaves a November label. The [Meralco December advisory](https://www.meralco.com.ph/media/advisories/higher-residential-rates-this-december-2026) corroborates the ₱15.5903/kWh example for 200 kWh. Update its sample-bill source, month, amount and prior rate in `site/public/data/tariff.json` when a new benchmark is available. The ₱65,000/kWp example is a dated midpoint, replace it with a full installed price.
- The regional CSV reads the shipped GeoJSON on each build. Source files contain 351 high-tier tiles, 330 candidates and 178 below-tier rows. Only 319 of those high-tier tiles fall in locally calibrated survey areas. A high raw score in the other four regions still needs review. Neither a missing OSM tag nor a high model score proves a new installation.

## Evidence still needed for larger claims

Validate predicted generation against consenting households’ meter intervals and installer layouts before treating the comparison as a forecast. A later survey needs like-for-like coverage, model calibration, dated imagery and a fresh review of publication rights. Utility approval or network headroom would need utility records. The current public layers cannot show either.
