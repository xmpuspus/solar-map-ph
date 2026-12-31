"""Check that the download note refresh changes metadata only."""

import json

import pytest

from detection.scan import recalibrate_region_detections as recalibrate


def test_note_refresh_preserves_features_and_counts(tmp_path, monkeypatch):
    monkeypatch.setattr(recalibrate, "DATA_DIR", tmp_path)
    document = {
        "type": "FeatureCollection",
        "features": [{"properties": {"calibrated": True, "score_calibrated": 0.87}}],
        "_meta": {
            "region": "cebu",
            "calibration": "Per-domain Platt (clf_v5, scan-realistic holdout)",
            "calibrated": True,
            "n_high_confidence": 1,
            "calibration_note": "Stale",
        },
    }
    cebu = tmp_path / "rooftop_solar_cebu.geojson"
    iloilo = tmp_path / "rooftop_solar_iloilo.geojson"
    cebu.write_text(json.dumps(document))
    iloilo.write_text(json.dumps({"_meta": {"region": "iloilo", "calibrated": False}}))
    with pytest.raises(ValueError, match=iloilo.name):
        recalibrate.refresh_calibration_notes(["cebu", "iloilo"])
    assert json.loads(cebu.read_text()) == document

    recalibrate.refresh_calibration_notes(["cebu"])
    document["_meta"]["calibration_note"] = recalibrate.CALIBRATION_NOTE
    assert json.loads(cebu.read_text()) == document

    for score in (1.1, -0.1, True, "0.9"):
        document["features"][0]["properties"]["score_calibrated"] = score
        cebu.write_text(json.dumps(document))
        with pytest.raises(ValueError, match=cebu.name):
            recalibrate.refresh_calibration_notes(["cebu"])
    document["features"][0]["properties"]["score_calibrated"] = 0.87
    document["features"].append({"properties": {"calibrated": False}})
    cebu.write_text(json.dumps(document))
    with pytest.raises(ValueError, match=cebu.name):
        recalibrate.refresh_calibration_notes(["cebu"])


def test_partial_scores_stop_recalibration_before_publication():
    recalibrate.require_complete_scores("cebu", 2, {0: 0.8, 1: 0.0})
    for scores in ({0: 0.9}, {0: 0.9, 1: float("nan")}, {0: 0.9, 1: 1.1}):
        with pytest.raises(ValueError, match="incomplete calibration"):
            recalibrate.require_complete_scores("cebu", 2, scores)
