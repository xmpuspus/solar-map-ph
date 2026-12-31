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

## Phone and keyboard checks

Use the [WCAG 2.2 criteria](https://www.w3.org/TR/WCAG22/) for keyboard access, contrast, reflow, focus and errors. We aim for 44 × 44 CSS pixels on primary controls. The [AA target size criterion](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) uses 24 × 24 with exceptions. A link inside running text and a standalone map button serve different purposes.

| Observed problem | How to check the change |
|---|---|
| The density legend called half the maximum the median. The two numbers differed by more than a factor of two. | Check the scale against the 41 rows in `city_detection_counts.json`. Half the maximum is 0.2129 high-tier tiles per km². The median is 0.1013. Compare a city with zero high-tier tiles to Pateros, which lacks a row. |
| The generation chart lacked a scale and needed color to distinguish the quotes. | Check both series against the monthly table. The bars share a zero baseline and a kWh scale following [ONS chart guidance](https://service-manual.ons.gov.uk/data-visualisation/guidance/axes-and-gridlines). Print in grayscale and check the solid and outlined bars against [W3C guidance on color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html). |
| An address suggestion could stay selected offscreen. Escape left the field marked as expanded. | Follow the [WAI combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/). Arrow through the list, check the highlight and active option, then try Enter, Escape and Tab. |
| An invalid quote could hide the result while the error was a screen away. | Following the [GOV.UK Design System](https://design-system.service.gov.uk/components/error-message/), keep the answers and link an error to each invalid field. Clear the export rate and enter a negative size, then correct each. |
| A 375 px screen showed the area name but hid the counts and downloads. | Each area should show all four counts and both links without sideways scrolling. Follow a map link, then check the legend, attribution, city selection and Back. |
| Long paths and citations widened the page. Diagrams shrank until labels were unreadable. | Read the Q2 article and method on a phone. Check that wide diagrams and the city table scroll inside labelled regions. |
| A keyboard user had to pass through every desktop navigation link. | Press Tab on page load, use the skip link and verify focus moves to the main content. At phone width open the menu and press Escape. |

Run the browser tests below and inspect full pages at 375 × 812 and 1920 × 1080 in both light and dark mode. Include the print preview, the two quote states and a failed map layer. Browser checks do not cover all assistive technologies or replace sessions with Filipino households.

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
make test-release
cd site
pnpm install --frozen-lockfile
pnpm build
node --test tests/no-export.test.mjs tests/planning.test.mjs
node --test tests/*.browser.mjs
```

- The NASA Langley Research Center POWER Project, funded through the NASA Earth Science Division, supplied the solar data. POWER Climatology API v2.10.2, retrieved on 2026-12-31. [Attribution](https://power.larc.nasa.gov/docs/referencing/) and [raw NCR example](https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN&community=RE&longitude=121.05&latitude=14.65&format=JSON). The daily average horizontal irradiation for each calendar month covers January 2001 through December 2025. A point can share a grid cell with another city. We multiply by days per month, divide by reference irradiance of 1 kW/m² and apply the array kWp and assumed performance ratio. The model omits hourly roof detail.
- The [DOE Portal](https://doe.gov.ph/data-and-prices/electricity) supplied the Residential Historical Summary on 2026-12-31. The seven examples use the latest numeric month available per selected utility. A missing December value leaves a November label. The [Meralco December advisory](https://www.meralco.com.ph/media/advisories/higher-residential-rates-this-december-2026) corroborates the ₱15.5903/kWh example for 200 kWh. Update its sample-bill source, month, amount and prior rate in `site/public/data/tariff.json` when a new benchmark is available. The ₱65,000/kWp example is a dated midpoint, replace it with a full installed price.
- Run `python3 detection/scan/recalibrate_region_detections.py --refresh-calibration-notes` to refresh the scope notes for the three local v5 fits. This command preserves the published scores and acquisition history. Full recalibration needs cached images.
- The regional CSV reads the shipped GeoJSON on each build. Source files contain 351 high-tier tiles, 330 candidates and 178 below-tier rows. Only 319 of those high-tier tiles fall in locally calibrated survey areas. A high raw score in the other four regions still needs review. Neither a missing OSM tag nor a high model score proves a new installation.

## Evidence still needed for larger claims

Validate predicted generation against consenting households’ meter intervals and installer layouts before treating the comparison as a forecast. A later survey needs like-for-like coverage, model calibration, dated imagery and a fresh review of publication rights. Utility approval or network headroom would need utility records. The current public layers cannot show either.
