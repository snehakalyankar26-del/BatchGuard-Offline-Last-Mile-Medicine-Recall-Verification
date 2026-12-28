"""
BatchGuard FastAPI Backend Server.
Provides:
  - Signed recall pack distribution (Ed25519 + SHA-256 + Bloom filter)
  - CDSCO messy table & PDF ingestion with anomaly detection
  - Human-reviewed delta pack signing (server-side private key)
  - Zero-PII anonymous hit reporting & district aggregation
  - SQLite persistence (swappable to PostgreSQL in production)
"""

from __future__ import annotations

import json
import os
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.ingest_cdsco import parse_alert_text, parse_cdsco_pdf_bytes
from backend.seed_data import CDSCO_JULY_2026_SEED
from backend.signer import build_and_sign_pack, load_signing_key, verify_signed_pack

DB_PATH = Path(os.environ.get("BATCHGUARD_DB_PATH", str(Path(__file__).parent / "batchguard.db")))


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS packs (
                pack_id TEXT PRIMARY KEY,
                version INTEGER NOT NULL,
                pack_type TEXT NOT NULL,
                issued_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS hit_reports (
                id TEXT PRIMARY KEY,
                batch_no TEXT NOT NULL,
                product_name TEXT NOT NULL,
                category TEXT NOT NULL,
                district_code TEXT NOT NULL,
                reported_at TEXT NOT NULL
            )
            """
        )
        count = conn.execute("SELECT COUNT(*) FROM packs").fetchone()[0]
        if count == 0:
            base = build_and_sign_pack(
                pack_id="cdsco-july-2026-base",
                version=1,
                pack_type="BASE",
                issued_at="2026-12-27T00:00:00.000Z",
                notes="Seeded CDSCO July 2026 NSQ & Spurious base pack.",
                raw_entries=CDSCO_JULY_2026_SEED,
            )
            conn.execute(
                "INSERT INTO packs (pack_id, version, pack_type, issued_at, payload_json) VALUES (?, ?, ?, ?, ?)",
                (base["packId"], base["version"], base["packType"], base["issuedAt"], json.dumps(base)),
            )
        conn.commit()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="BatchGuard Recall Index API",
    version="1.0.0",
    description="Offline-first medicine recall pack signer, CDSCO PDF/text ingestion pipeline, and zero-PII hit report aggregator.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class IngestTextRequest(BaseModel):
    raw_text: str = Field(..., min_length=3)


class ApprovedRow(BaseModel):
    batchNo: str = Field(..., min_length=3)
    productName: str
    manufacturer: str
    mfgDate: str = "Not listed"
    expDate: str = "See label"
    category: str = "NSQ"
    reason: str = "Not specified"
    labName: str = "State/Central Lab"
    alertMonth: str = "Pipeline Published"
    source: str = "CDSCO_CENTRAL"


class PublishPackRequest(BaseModel):
    pack_id: str | None = None
    notes: str = "Human-reviewed CDSCO delta pack"
    entries: list[ApprovedRow] = Field(..., min_length=1)


class HitReportRequest(BaseModel):
    batchNo: str = Field(..., min_length=3, max_length=40)
    productName: str = Field(default="Unknown Medicine", max_length=200)
    category: str = Field(default="NSQ", pattern="^(NSQ|SPURIOUS|MISBRANDED)$")
    districtCode: str = Field(..., pattern="^[A-Z]{2}-[A-Z0-9]{2,5}$")


@app.get("/api/health")
def health() -> dict[str, Any]:
    _, pub_hex, is_demo = load_signing_key()
    with get_conn() as conn:
        pack_count = conn.execute("SELECT COUNT(*) FROM packs").fetchone()[0]
        hit_count = conn.execute("SELECT COUNT(*) FROM hit_reports").fetchone()[0]
        latest_ver = conn.execute("SELECT COALESCE(MAX(version), 0) FROM packs").fetchone()[0]
    return {
        "status": "ok",
        "latestVersion": latest_ver,
        "packCount": pack_count,
        "hitReportCount": hit_count,
        "publicKeyHex": pub_hex,
        "devKeyMode": is_demo,
    }


@app.get("/api/public-key")
def public_key() -> dict[str, Any]:
    _, pub_hex, is_demo = load_signing_key()
    return {
        "algorithm": "Ed25519 (RFC 8032)",
        "publicKeyHex": pub_hex,
        "devKeyMode": is_demo,
    }


@app.get("/api/packs/latest")
def get_latest_pack() -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload_json FROM packs ORDER BY version DESC LIMIT 1"
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="No recall packs available")
    return json.loads(row["payload_json"])


@app.get("/api/packs")
def list_packs() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT payload_json FROM packs ORDER BY version ASC"
        ).fetchall()
    return [json.loads(r["payload_json"]) for r in rows]


@app.post("/api/pipeline/ingest")
def ingest_text(body: IngestTextRequest) -> dict[str, Any]:
    rows = parse_alert_text(body.raw_text)
    return {
        "parsedCount": len(rows),
        "flaggedCount": sum(1 for r in rows if r["anomalies"]),
        "rows": rows,
    }


@app.post("/api/pipeline/ingest-pdf")
async def ingest_pdf(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted.")
    raw = await file.read()
    if len(raw) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF exceeds 15 MB limit.")
    rows = parse_cdsco_pdf_bytes(raw)
    return {
        "filename": file.filename,
        "parsedCount": len(rows),
        "flaggedCount": sum(1 for r in rows if r["anomalies"]),
        "rows": rows,
    }


@app.post("/api/pipeline/publish")
def publish_pack(body: PublishPackRequest) -> dict[str, Any]:
    with get_conn() as conn:
        latest_ver = conn.execute("SELECT COALESCE(MAX(version), 0) FROM packs").fetchone()[0]
        next_ver = latest_ver + 1
        pack_id = body.pack_id or f"cdsco-delta-v{next_ver}"
        pack = build_and_sign_pack(
            pack_id=pack_id,
            version=next_ver,
            pack_type="DELTA",
            notes=body.notes,
            raw_entries=[e.model_dump() for e in body.entries],
        )
        check = verify_signed_pack(pack)
        if not check["valid"]:
            raise HTTPException(status_code=500, detail="Self-verification of signed pack failed")
        conn.execute(
            "INSERT INTO packs (pack_id, version, pack_type, issued_at, payload_json) VALUES (?, ?, ?, ?, ?)",
            (pack["packId"], pack["version"], pack["packType"], pack["issuedAt"], json.dumps(pack)),
        )
        conn.commit()
    return pack


@app.post("/api/reports/hit", status_code=201)
def create_hit_report(body: HitReportRequest) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    report_id = f"hit-{int(datetime.now(timezone.utc).timestamp() * 1000)}"
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO hit_reports (id, batch_no, product_name, category, district_code, reported_at) VALUES (?, ?, ?, ?, ?, ?)",
            (report_id, body.batchNo.upper().strip(), body.productName.strip(), body.category, body.districtCode, now_iso),
        )
        conn.commit()
    return {
        "id": report_id,
        "batchNo": body.batchNo.upper().strip(),
        "productName": body.productName.strip(),
        "category": body.category,
        "districtCode": body.districtCode,
        "reportedAt": now_iso,
        "synced": True,
    }


@app.get("/api/reports/summary")
def reports_summary() -> dict[str, Any]:
    with get_conn() as conn:
        by_district = conn.execute(
            "SELECT district_code, COUNT(*) as cnt FROM hit_reports GROUP BY district_code ORDER BY cnt DESC"
        ).fetchall()
        recent = conn.execute(
            "SELECT id, batch_no, product_name, category, district_code, reported_at FROM hit_reports ORDER BY reported_at DESC LIMIT 50"
        ).fetchall()
    return {
        "privacy": "Zero PII — stores only batch code, category, timestamp, and coarse district code.",
        "districts": [{"districtCode": r["district_code"], "hits": r["cnt"]} for r in by_district],
        "reports": [
            {
                "id": r["id"],
                "batchNo": r["batch_no"],
                "productName": r["product_name"],
                "category": r["category"],
                "districtCode": r["district_code"],
                "reportedAt": r["reported_at"],
            }
            for r in recent
        ],
    }
