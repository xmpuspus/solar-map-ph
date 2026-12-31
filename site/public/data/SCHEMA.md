# SolarMap.PH data product schema

Original survey data is available under CC BY 4.0. Cite the quarter and source.

> SolarMap.PH (YYYY-QN), https://github.com/xmpuspus/solar-map-ph

All geometry is in EPSG:4326 (WGS84). All distances are meters unless noted.

## Planner and regional downloads

- `solar-climate.json` has daily horizontal irradiation for each calendar month (January through December in kWh/m²/day). Each representative point includes its NASA POWER URL. The top level records API version, source, period, units and retrieval date.
- `utility-examples.json` has selected Philippine DOE Portal residential rate examples in PHP/kWh. Check `as_of` on every row. Missing months do not imply zero rates. Check the household bill for the serving utility.
- `tariff.json` v2 keeps the Meralco benchmark, install price examples and separate net-metering reference. The yield block now supplies `performance_percent`. The site calculates kWh/kWp/year from the monthly sunlight series instead of storing the old annual constant.
- The build generates `/data/regional-survey.csv` from the eight rooftop GeoJSON files. A tile has one published tier. The headline count includes `high` and `candidate` tiles. The map shows `low_confidence` records as faint points at zoom 9 and above.

The regional cards count named cities and municipalities with high-tier or candidate tiles. They exclude the outside-franchise bucket and places with only below-tier records. The status field marks incomplete scans as `partial`. An `unavailable` row leaves counts empty. `generated_utc` dates the file, and imagery dates vary.

## Files

| File | Granularity | Used by |
|---|---|---|
| `per_building_solar_ncr.geojson` | Per OSM building (commercial/industrial/public only) | `/map`, `/safety`, `/` roof lookup |
| `residential_solar_aggregate.json` | Aggregate counts only | `/safety` |
| `rooftop_solar_ncr.geojson` | Per 240m tile center | `/map` |
| `city_solar_saturation.json` | City totals | `/safety` survey table |
| `solar_saturation_ncr.geojson` | 240 m cells | Nearby evidence in roof results |
| `solar_map_ph_YYYYQN.geojson` | Per city | `/map` choropleth |
| `solar_map_ph_barangay_YYYYQN.geojson` | Per barangay, urban-area drilldown | `/map` |
| `solar_map_ph_summary_YYYYQN.json` | Franchise-wide totals | `/methodology` |
| `manifest.json` | Index of available quarters | site bootstrap |

## per_building_solar_ncr.geojson

One Feature per OSM building with detected rooftop solar. The survey omits residential roofs. See `residential_solar_aggregate.json` for counts.

```jsonc
{
  "type": "Feature",
  "geometry": { "type": "Polygon", "coordinates": [[[lon, lat], ...]] },
  "properties": {
    "building_osm_id": 604560854,        // OSM way or relation id
    "building_osm_type": "way",          // "way" or "relation"
    "building_area_m2": 1834.2,          // m^2, area of the OSM building footprint
    "building_type": "commercial",        // OSM `building=*` value, or `amenity` fallback
    "is_residential": false,             // always false in the published file
    "is_commercial": true,
    "panel_area_m2": 412.7,              // m^2, summed across SAM segments, capped at footprint
    "kwp_estimate": 68.78,               // panel_area_m2 / 6.0 (CSi rule-of-thumb)
    "confidence": 0.9183,                // max calibrated segment score
    "n_segments_merged": 4,              // SAM segments merged onto this building
    "tile_ids": ["14.59345_121.10221", ...],
    "tile_id": "14.59345_121.10221",     // primary (highest-confidence) tile
    "tile_score": 0.9871                 // CLIP+LR tile-level score for the primary tile
  }
}
```

`_meta` on the FeatureCollection root reports `generated_utc`, `tiles_processed`, `buildings_with_solar_published`, `buildings_residential_suppressed`, `kwp_per_m2`, `scoring`, `polygon_strategy`, `area_strategy`, `privacy_policy`, and `tiles_overpass_failed`.

### Caveats

- `kwp_estimate` uses the 2015-era 6 m^2 per kWp rule of thumb (~167 W/m^2). Modern PH commercial installs run 5-7 m^2 per kWp. Use a 0.85-1.20 sensitivity band when downstream of this number.
- The pipeline caps `panel_area_m2` at the OSM building footprint area because SAM can include nearby ground.
- For solar arrays spanning multiple buildings, `kwp_estimate` is a lower bound. The pipeline assigns each SAM segment to one OSM building.

## residential_solar_aggregate.json

```jsonc
{
  "generated_utc": "2026-05-12T17:55:00Z",
  "n_residential_buildings_with_solar": 27,
  "kwp_residential_total": 917.18,
  "by_building_type": {
    "apartments": 4,
    "house": 21,
    "residential": 2
  },
  "policy": "Residential rooftops are intentionally not published as individual polygons..."
}
```

SolarMap.PH releases only aggregate figures for residential roofs. The file excludes geometry, addresses and individual buildings.

## rooftop_solar_ncr.geojson

One Point feature per 240m tile center that scored above the candidate threshold.

```jsonc
{
  "type": "Feature",
  "geometry": { "type": "Point", "coordinates": [lon, lat] },
  "properties": {
    "tile_id": "14.59345_121.10221",
    "score": 0.9871,             // calibrated probability of containing rooftop solar
    "tier": "high",              // "high" (>=0.85) or "candidate" (0.70-0.85)
    "anchored_to_building": true,
    "osm_status": "confirmed",   // "confirmed" if within 200 m of an OSM solar tag
    "kwp_estimate": 68.78        // copied from per_building when anchored
  }
}
```

## Neighborhood and city layers

`solar_saturation_ncr.geojson` counts image tiles within 300 m of each published cell center. `n_panels_high` and `n_panels_candidate` refer to tiles. `sum_kwp_installed` is an estimate from mapped panel shapes. The generator omits empty cells. A missing row cannot distinguish unscanned areas from omitted cells.

Legacy tiers cannot show grid capacity or approval odds. `city_solar_saturation.json` has city aggregates for the safety page.

The `solar_map_ph_YYYYQN.geojson` city composite is a separate Earth Engine product. Read `properties.name`, `province` and `psgc_code` on each feature. Its `metrics` object has the signal score and component z-scores. This indicator cannot measure installed capacity.

## License and citation

Original survey data uses CC BY 4.0. Third-party inputs keep their source terms. Cite as `SolarMap.PH (YYYY-QN), https://github.com/xmpuspus/solar-map-ph`. Citing the software itself: see `CITATION.cff` at repo root.
