"""Refresh public monthly NASA POWER sunlight reference points. Offline builds use the snapshot."""

import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

SITE = Path(__file__).resolve().parents[1] / "site"
TARGET = SITE / "public/data/solar-climate.json"
KEY = "ALLSKY_SFC_SW_DWN"
MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()


def extract(data, lat, lon):
    header = data["header"]
    x, y = data["geometry"]["coordinates"][:2]
    if abs(x - lon) > 0.001 or abs(y - lat) > 0.001:
        raise ValueError("Unexpected POWER coordinates")
    values = data["properties"]["parameter"][KEY]
    months = [values[m] for m in MONTHS]
    units = data["parameters"][KEY]["units"]
    if units != "kW-hr/m^2/day" or not all(0 < value < 12 for value in months):
        raise ValueError(f"Check irradiance values and units at {lat}, {lon}")
    return months, dict(
        period=header["range"],
        version=header["api"]["version"],
        sources=header["sources"],
        units=units,
        parameter=KEY,
    )


def main():
    regions = json.loads((SITE / "src/data/regions.json").read_text())["regions"]
    points = [("ncr", "Greater Metro Manila", [14.65, 121.05])]
    points += [(r["slug"], r["display_name"], r["center"]) for r in regions]
    profiles = []
    metadata = None
    for slug, label, (lat, lon) in points:
        url = "https://power.larc.nasa.gov/api/temporal/climatology/point?" + urlencode(
            dict(parameters=KEY, community="RE", longitude=lon, latitude=lat, format="JSON")
        )
        with urlopen(url, timeout=35) as response:
            months, info = extract(json.load(response), lat, lon)
        if metadata is not None and info != metadata:
            raise ValueError(f"Inconsistent response metadata for {slug}")
        metadata = info
        profiles.append(dict(slug=slug, label=label, lat=lat, lon=lon, url=url, daily=months))
        print(slug, len(months), info["version"], flush=True)
    snapshot = dict(
        **metadata,
        accessed=datetime.now(timezone.utc).date().isoformat(),
        attribution="NASA Langley Research Center POWER Project, NASA Earth Science Division",
        profiles=profiles,
    )
    staged = TARGET.with_suffix(".json.tmp")
    staged.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n")
    staged.replace(TARGET)


if __name__ == "__main__":
    main()
