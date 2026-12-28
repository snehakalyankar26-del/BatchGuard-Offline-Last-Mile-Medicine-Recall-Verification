import os
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

from backend.ingest_cdsco import parse_alert_text
from backend.seed_data import CDSCO_JULY_2026_SEED
from backend.signer import (
    BloomFilter,
    build_and_sign_pack,
    canonicalize_batch,
    load_signing_key,
    normalize_batch,
    verify_signed_pack,
)


def test_normalize_and_lookalike_canonicalization():
    assert normalize_batch("cht-50351 ") == "CHT50351"
    assert canonicalize_batch("CHT-5O35I") == canonicalize_batch("CHT-50351")
    assert canonicalize_batch("S8B-Z2G6") == canonicalize_batch("588-2266")


def test_bloom_filter_no_false_negatives():
    bloom = BloomFilter.optimal_for(256, 0.001)
    for row in CDSCO_JULY_2026_SEED:
        norm = normalize_batch(row["batchNo"])
        bloom.add(norm)
        bloom.add(canonicalize_batch(norm))
    for row in CDSCO_JULY_2026_SEED:
        norm = normalize_batch(row["batchNo"])
        assert bloom.might_contain(norm)
        assert bloom.might_contain(canonicalize_batch(norm))


def test_ed25519_sign_verify_and_tamper_rejection():
    _, pub_hex, _ = load_signing_key()
    pack = build_and_sign_pack(
        pack_id="test-base",
        version=1,
        pack_type="BASE",
        raw_entries=CDSCO_JULY_2026_SEED,
    )
    ok = verify_signed_pack(pack, pub_hex)
    assert ok["valid"] is True
    assert ok["hashMatches"] is True
    assert ok["signatureMatches"] is True

    # Tamper 1 entry without private key
    tampered = {**pack, "entries": [dict(e) for e in pack["entries"]]}
    tampered["entries"][0]["batchNo"] = "FORGED-99999"
    tampered["entries"][0]["normalizedBatch"] = "FORGED99999"
    bad = verify_signed_pack(tampered, pub_hex)
    assert bad["valid"] is False
    assert bad["hashMatches"] is False


def test_messy_table_anomaly_detection():
    sample = """Batch No | Product | Manufacturer | Mfg | Exp | Category | Reason | Lab
amx-5O221 | Amoxicillin 500mg | Apex Demo | Jan 2026 | Dec 2027 | NSQ | Failed Dissolution | CDL
BAD | Unclear Entry | | | | NSQ | Missing fields | OCR"""
    rows = parse_alert_text(sample)
    assert len(rows) == 2
    assert len(rows[0]["anomalies"]) >= 2  # lowercase + O/0 ambiguity
    assert rows[1]["status"] == "pending_review"
    assert len(rows[1]["anomalies"]) >= 3


def test_fastapi_endpoints_end_to_end():
    tmp_db = Path(tempfile.mkdtemp()) / "test.db"
    os.environ["BATCHGUARD_DB_PATH"] = str(tmp_db)

    from backend import app as app_mod

    app_mod.DB_PATH = tmp_db
    with TestClient(app_mod.app) as client:
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"
        assert h.json()["latestVersion"] >= 1

        pk = client.get("/api/public-key")
        assert pk.status_code == 200
        pub_hex = pk.json()["publicKeyHex"]
        assert len(pub_hex) == 64

        latest = client.get("/api/packs/latest")
        assert latest.status_code == 200
        assert verify_signed_pack(latest.json(), pub_hex)["valid"] is True

        ing = client.post(
            "/api/pipeline/ingest",
            json={"raw_text": "XYZ-1234 | Test Tab | Test Mfg | 2026 | 2028 | NSQ | Assay fail | CDL"},
        )
        assert ing.status_code == 200
        assert ing.json()["parsedCount"] == 1

        pub = client.post(
            "/api/pipeline/publish",
            json={
                "notes": "Test delta",
                "entries": [
                    {
                        "batchNo": "XYZ-1234",
                        "productName": "Test Tab",
                        "manufacturer": "Test Mfg",
                        "category": "NSQ",
                        "reason": "Assay fail",
                    }
                ],
            },
        )
        assert pub.status_code == 200
        delta = pub.json()
        assert delta["version"] == 2
        assert verify_signed_pack(delta, pub_hex)["valid"] is True

        hit = client.post(
            "/api/reports/hit",
            json={
                "batchNo": "CHT-50351",
                "productName": "Paracetamol Tablets IP 500 mg",
                "category": "NSQ",
                "districtCode": "MH-PUN",
            },
        )
        assert hit.status_code == 201
        summary = client.get("/api/reports/summary")
        assert summary.status_code == 200
        assert summary.json()["districts"][0]["districtCode"] == "MH-PUN"
