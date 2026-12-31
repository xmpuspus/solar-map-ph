"""DOE utility examples retain only valid rates with their source months."""

import json
from datetime import date

import pytest

from scripts.utility_examples import SOURCE_URL, TARGET, build_snapshot

TITLE = ["Residential Electricity Rates per Distribution Utility, per Region"]
HEADER = ["DU Name", "GRID", "Region", "Island", "DU Type", "Oct-26", "Nov-26", "Dec-26", "Jan-27"]


def row(code, *values, grid="ONGRID"):
    return [code, grid, "Region", "Island", "PIOU", *values]


def test_uses_latest_valid_published_month_per_utility():
    rows = [
        TITLE,
        HEADER,
        row("VECO", "15.30", "15.69", "NDA", "18"),
        row("MORE Power", "14.74", "15.68", "13.76", ""),
        row("CENECO/NEPC", "14.27", "15.25", "0", ""),
        row("FLECO", "11.76", "", "11.76 PHP", ""),
        HEADER,
        row("CEPALCO", "14.85", "14.60", "NaN", ""),
        row("DLPC", "NDA", "-13.48", "", "Infinity"),
        row("ALECO", "11.83", "13.17", "11.11", "", grid="OFFGRID"),
        row("MERALCO", "15.06", "15.55", "15.59", ""),
    ]
    snapshot = build_snapshot(rows, date(2026, 12, 31))
    assert snapshot["source_url"] == SOURCE_URL
    assert snapshot["accessed"] == "2026-12-31"
    assert snapshot["basis"].startswith("Source: DOE Portal")
    assert [(rate["as_of"], rate["php_per_kwh"]) for rate in snapshot["rates"]] == [
        ("2026-11", 15.69),
        ("2026-12", 13.76),
        ("2026-11", 14.60),
        ("2026-11", 15.25),
        ("2026-10", 11.76),
    ]


def test_rejects_wrong_worksheet_missing_rates_and_ambiguous_months():
    accessed = date(2026, 12, 31)
    with pytest.raises(ValueError, match="Residential Historical Summary"):
        build_snapshot([["Blended Generation Charge"]], accessed)
    with pytest.raises(ValueError, match="No valid residential example"):
        build_snapshot([TITLE, HEADER, row("VECO", "", "NDA", "-11", "")], accessed)
    with pytest.raises(ValueError, match="Duplicate month columns"):
        build_snapshot([TITLE, [*HEADER, "Dec-26"]], accessed)
    with pytest.raises(ValueError, match="Duplicate utility row"):
        build_snapshot([TITLE, HEADER, row("VECO", "NDA"), row("VECO", "15.30")], accessed)


def test_published_examples_have_source_and_positive_unique_entries():
    snapshot = json.loads(TARGET.read_text(encoding="utf-8"))
    assert snapshot["source_url"] == SOURCE_URL
    accessed = date.fromisoformat(snapshot["accessed"])
    names = [rate["name"] for rate in snapshot["rates"]]
    assert names and len(names) == len(set(names))
    for entry in snapshot["rates"]:
        assert date.fromisoformat(entry["as_of"] + "-01") <= accessed
        assert entry["php_per_kwh"] > 0
