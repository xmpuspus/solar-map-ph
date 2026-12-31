"""Tests for the tile-grid generator in ncr_scan.

These are pure-function tests, no network, no model load.
"""

from __future__ import annotations

import json
import sys


def test_grid_centers_in_bbox():
    from detection.scan.ncr_scan import grid_centers

    bbox = (14.40, 120.92, 14.78, 121.13)
    centers = grid_centers(bbox)
    assert len(centers) > 1000, "NCR grid should produce thousands of cells"
    s, w, n, e = bbox
    for lat, lon in centers:
        assert s <= lat <= n
        assert w <= lon <= e


def test_grid_centers_small_bbox_is_subset():
    from detection.scan.ncr_scan import grid_centers

    big = grid_centers((14.60, 121.00, 14.62, 121.02))
    small = grid_centers((14.60, 121.00, 14.61, 121.01))
    # The smaller box has strictly fewer centers (by ~4x at fixed stride).
    assert len(small) < len(big)
    assert len(small) >= 4


def test_grid_centers_empty_bbox():
    from detection.scan.ncr_scan import grid_centers

    # Bbox with zero area should produce zero centers (well, possibly one
    # if the centers fall exactly on the seam; both are acceptable).
    centers = grid_centers((14.60, 121.00, 14.60, 121.00))
    assert len(centers) <= 1


def test_grid_label_refresh_preserves_data_and_file_date(tmp_path, monkeypatch):
    from detection.grid import build_saturation_index as grid

    published = json.loads(grid.OUT.read_text())
    labels = published["_meta"]["interpretation"]
    assert labels == grid.INTERPRETATION
    assert set(labels) == {"early", "growing", "saturated", "limits"}
    assert "cannot show adoption trends, feeder capacity or likelihood of approval" in labels["limits"]

    sample = {**published, "features": published["features"][:1]}
    temp_output = tmp_path / grid.OUT.name
    sample["_meta"]["interpretation"] = {"early": "Obsolete label"}
    temp_output.write_text(json.dumps(sample))

    monkeypatch.setattr(grid, "OUT", temp_output)
    monkeypatch.setattr(sys, "argv", ["build_saturation_index.py", "--refresh-labels"])
    assert grid.main() == 0
    sample["_meta"]["interpretation"] = labels
    assert json.loads(temp_output.read_text()) == sample
