"""Offline checks for the NASA POWER climatology import."""

import pytest

from scripts.solar_climate import extract


@pytest.fixture
def response():
    return {
        "geometry": {"coordinates": [121.05, 14.65, 22]},
        "header": {"range": "2001-2025", "api": {"version": "v1"}, "sources": ["CERES"]},
        "properties": {
            "parameter": {
                "ALLSKY_SFC_SW_DWN": {
                    "ANN": 4.5,
                    "DEC": 3.9,
                    "NOV": 4.1,
                    "OCT": 4.2,
                    "SEP": 4.3,
                    "AUG": 4.4,
                    "JUL": 4.6,
                    "JUN": 4.8,
                    "MAY": 5.1,
                    "APR": 5.4,
                    "MAR": 5.0,
                    "FEB": 4.7,
                    "JAN": 4.0,
                }
            }
        },
        "parameters": {"ALLSKY_SFC_SW_DWN": {"units": "kW-hr/m^2/day"}},
    }


def test_extract_returns_months_in_calendar_order_and_source_metadata(response):
    months, metadata = extract(response, 14.65, 121.05)
    assert months == [4.0, 4.7, 5.0, 5.4, 5.1, 4.8, 4.6, 4.4, 4.3, 4.2, 4.1, 3.9]
    assert metadata == {
        "period": "2001-2025",
        "version": "v1",
        "sources": ["CERES"],
        "units": "kW-hr/m^2/day",
        "parameter": "ALLSKY_SFC_SW_DWN",
    }


@pytest.mark.parametrize("coords", [[121.1, 14.65], [121.05, 14.7]])
def test_extract_rejects_a_response_for_another_point(response, coords):
    response["geometry"]["coordinates"] = coords
    with pytest.raises(ValueError, match="Unexpected POWER coordinates"):
        extract(response, 14.65, 121.05)


def test_extract_rejects_missing_month_even_if_annual_average_is_present(response):
    del response["properties"]["parameter"]["ALLSKY_SFC_SW_DWN"]["FEB"]
    with pytest.raises(KeyError, match="FEB"):
        extract(response, 14.65, 121.05)


def test_extract_rejects_different_irradiance_units(response):
    response["parameters"]["ALLSKY_SFC_SW_DWN"]["units"] = "W/m^2"
    with pytest.raises(ValueError, match="Check irradiance values and units"):
        extract(response, 14.65, 121.05)


def test_extract_rejects_missing_data_sentinel(response):
    response["properties"]["parameter"]["ALLSKY_SFC_SW_DWN"]["MAR"] = -999
    with pytest.raises(ValueError, match="Check irradiance values and units"):
        extract(response, 14.65, 121.05)
