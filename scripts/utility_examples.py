"""Extract a small residential-rate snapshot from a local DOE workbook export.

Export the Residential Historical Summary (gid=0) as CSV, then run:
    python3 scripts/utility_examples.py tmp/residential-rates.csv --accessed YYYY-MM-DD
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
from collections.abc import Iterable
from datetime import date
from pathlib import Path

SOURCE_URL = "https://docs.google.com/spreadsheets/d/1oGc1iGpacELS6tkHjesvAeKZo8v2iv4UkYFY04e0p-I/edit?gid=0"
TARGET = Path(__file__).resolve().parents[1] / "site/public/data/utility-examples.json"
UTILITIES = {
    "VECO": "Visayan Electric (VECO)",
    "MORE Power": "MORE Power (Iloilo)",
    "DLPC": "Davao Light (DLPC)",
    "CEPALCO": "Cagayan Electric (CEPALCO)",
    "CENECO/NEPC": "Negros Power (NEPC)",
    "ALECO": "Albay Electric Cooperative (ALECO)",
    "FLECO": "First Laguna Electric Cooperative (FLECO)",
}
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def month_columns(labels: list[str], accessed: date) -> list[tuple[str, int]]:
    """Find published-month columns, newest first."""
    columns = []
    for index, label in enumerate(labels):
        month, _, year = label.strip().partition("-")
        if month not in MONTHS or not re.fullmatch(r"[0-9]{2}", year):
            continue
        period = date(2000 + int(year), MONTHS.index(month) + 1, 1)
        if period <= accessed:
            columns.append((period.isoformat()[:7], index))
    if len({period for period, _ in columns}) != len(columns):
        raise ValueError("Duplicate month columns in the DOE export")
    return sorted(columns, reverse=True)


def build_snapshot(rows: Iterable[list[str]], accessed: date) -> dict:
    """Select the latest positive residential rate available per named utility."""
    rows = iter(rows)
    title = next(rows, [""])
    if not title or not title[0].startswith("Residential Electricity Rates per Distribution Utility"):
        raise ValueError("Expected the DOE Residential Historical Summary export")

    columns = []
    rates = {}
    seen = set()
    for row in rows:
        if not row:
            continue
        code = row[0].strip()
        if code == "DU Name":
            columns = month_columns(row, accessed)
        if code not in UTILITIES or row[1:2] != ["ONGRID"]:
            continue
        if code in seen:
            raise ValueError(f"Duplicate utility row for {code}")
        seen.add(code)
        for period, index in columns:
            value = row[index].strip() if index < len(row) else ""
            if not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", value):
                continue
            rate = float(value)
            if math.isfinite(rate) and rate > 0:
                rates[code] = {
                    "name": UTILITIES[code],
                    "as_of": period,
                    "php_per_kwh": rate,
                }
                break

    if not rates:
        raise ValueError("No valid residential example rates in the DOE export")
    return {
        "source_url": SOURCE_URL,
        "accessed": accessed.isoformat(),
        "basis": (
            "Source: DOE Portal. Residential Historical Summary, latest available month "
            "in the export for each selected utility. These are dated residential examples "
            "in PHP/kWh. Use the rate from your bill for your estimate."
        ),
        "rates": [rates[code] for code in UTILITIES if code in rates],
    }


def main() -> None:
    """Read the downloaded CSV and replace the snapshot once parsing succeeds."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="local Residential Historical Summary CSV")
    parser.add_argument("--accessed", type=date.fromisoformat, required=True)
    parser.add_argument("--output", type=Path, default=TARGET)
    args = parser.parse_args()
    with args.csv.open(encoding="utf-8-sig", newline="") as source:
        snapshot = build_snapshot(csv.reader(source), args.accessed)
    staged = args.output.with_suffix(".json.tmp")
    staged.write_text(json.dumps(snapshot, indent=2) + "\n", encoding="utf-8")
    staged.replace(args.output)


if __name__ == "__main__":
    main()
