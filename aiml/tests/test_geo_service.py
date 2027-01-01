"""Hotspot radius checks against real distances (no mocks)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from main import app  # noqa: E402
from services.geo_service import geo_service  # noqa: E402


def cluster_at(lat, lng, n=5):
    return [{"lat": lat + i * 1e-4, "long": lng} for i in range(n)]


def test_two_neighbourhoods_stay_separate():
    # Laxmi Road and Pimpri are about 13 km apart
    result = geo_service.detect_hotspots(cluster_at(18.5204, 73.8567) + cluster_at(18.6298, 73.7997))
    assert result["total_clusters"] == 2
    assert sorted(c["count"] for c in result["clusters"]) == [5, 5]


def test_radius_is_about_500_metres():
    base = cluster_at(18.5200, 73.8567)
    near = {"lat": 18.5204 + 0.0036, "long": 73.8567}  # ~400 m from the last point
    far = {"lat": 18.5204 + 0.0063, "long": 73.8567}   # ~700 m
    assert geo_service.detect_hotspots(base + [near])["total_noise"] == 0
    assert geo_service.detect_hotspots(base + [far])["total_noise"] == 1


def test_no_reports_gives_an_empty_result():
    resp = TestClient(app).post("/api/v1/detect-hotspot", json={"coordinates": []})
    assert resp.status_code == 200
    assert resp.json() == {"clusters": [], "total_clusters": 0, "noise_points": [], "total_noise": 0}
