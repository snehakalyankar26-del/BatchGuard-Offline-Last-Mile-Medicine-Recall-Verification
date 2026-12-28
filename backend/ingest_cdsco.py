"""
Scheduled CDSCO NSQ / Spurious Alert Ingestion & Ed25519 Signing Pipeline.

Usage:
  python -m backend.ingest_cdsco --seed
  python -m backend.ingest_cdsco --pdf path/to/cdsco_alert.pdf --version 3 --out public/data/latest-pack.json
  python -m backend.ingest_cdsco --text path/to/raw_rows.txt --version 3 --out public/data/latest-pack.json
"""

from __future__ import annotations

import argparse
import io
import json
import re
from pathlib import Path
from typing import Any

from backend.seed_data import CDSCO_JULY_2026_SEED, DEMO_DELTA_ENTRIES
from backend.signer import build_and_sign_pack, normalize_batch


def detect_anomalies(raw_batch: str, manufacturer: str, exp_date: str, reason: str) -> list[str]:
    anomalies: list[str] = []
    norm = normalize_batch(raw_batch)
    if len(norm) < 4:
        anomalies.append("Batch code unusually short (< 4 chars)")
    if any(ch.islower() for ch in raw_batch):
        anomalies.append("Mixed/lowercase batch code — auto-uppercased")
    if re.search(r"\dO\d|[A-Z]O\d|\dO[A-Z]", raw_batch.upper()):
        anomalies.append('Possible OCR "O" vs digit "0" ambiguity detected')
    if not manufacturer.strip():
        anomalies.append("Missing manufacturer field")
    if not exp_date.strip():
        anomalies.append("Missing expiry date")
    if not reason.strip():
        anomalies.append("Missing pharmacopoeial failure reason")
    return anomalies


def parse_alert_text(raw_text: str) -> list[dict[str, Any]]:
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    if not lines:
        return []
    start_idx = 1 if re.search(r"batch\s*no|product|manufacturer", lines[0], re.I) else 0
    rows: list[dict[str, Any]] = []
    for idx in range(start_idx, len(lines)):
        line = lines[idx]
        delim = "|" if "|" in line else ("\t" if "\t" in line else ",")
        cols = [c.strip() for c in line.split(delim)]
        raw_batch = cols[0] if len(cols) > 0 else ""
        product = cols[1] if len(cols) > 1 else ""
        manufacturer = cols[2] if len(cols) > 2 else ""
        mfg_date = cols[3] if len(cols) > 3 else ""
        exp_date = cols[4] if len(cols) > 4 else ""
        raw_cat = (cols[5] if len(cols) > 5 else "NSQ").upper()
        reason = cols[6] if len(cols) > 6 else ""
        lab_name = cols[7] if len(cols) > 7 else "State/Central Lab"

        category = (
            "SPURIOUS"
            if "SPURIOUS" in raw_cat
            else ("MISBRANDED" if "MISBRAND" in raw_cat else "NSQ")
        )
        anomalies = detect_anomalies(raw_batch, manufacturer, exp_date, reason)
        rows.append(
            {
                "rowId": f"ingest-{idx}",
                "rawLine": line,
                "batchNo": re.sub(r"\s+", "", raw_batch.upper()),
                "productName": product or "Unspecified Medicine",
                "manufacturer": manufacturer or "Unknown Manufacturer",
                "mfgDate": mfg_date or "Not listed",
                "expDate": exp_date or "See label",
                "category": category,
                "reason": reason or "Not specified",
                "labName": lab_name,
                "alertMonth": "CDSCO Ingest Draft",
                "source": "CDSCO_CENTRAL",
                "anomalies": anomalies,
                "status": "approved" if not anomalies else "pending_review",
            }
        )
    return rows


def parse_cdsco_pdf_bytes(pdf_bytes: bytes) -> list[dict[str, Any]]:
    """Extracts structured NSQ/Spurious alert table rows from a CDSCO PDF using pdfplumber."""
    import pdfplumber  # Imported lazily so pure text ingestion needs zero PDF deps

    rows: list[dict[str, Any]] = []
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page_num, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables() or []
            for table in tables:
                for row in table:
                    cleaned = [str(cell or "").replace("\n", " ").strip() for cell in row]
                    if len(cleaned) < 4:
                        continue
                    joined = " ".join(cleaned).lower()
                    if "batch" in joined and ("product" in joined or "drug" in joined):
                        continue
                    # Support common CDSCO column orders: [Sr, Name, Batch, Mfg/Exp, MfgBy, Reason, Lab]
                    if cleaned[0].isdigit() and len(cleaned) >= 6:
                        product, raw_batch, mfg_exp, manufacturer, reason = cleaned[1:6]
                        lab = cleaned[6] if len(cleaned) > 6 else f"CDSCO PDF p.{page_num}"
                    else:
                        raw_batch, product, manufacturer = cleaned[0], cleaned[1], cleaned[2]
                        mfg_exp = cleaned[3] if len(cleaned) > 3 else ""
                        reason = cleaned[4] if len(cleaned) > 4 else ""
                        lab = cleaned[5] if len(cleaned) > 5 else f"CDSCO PDF p.{page_num}"

                    batch_no = re.sub(r"\s+", "", raw_batch.upper())
                    if not batch_no or len(batch_no) < 3:
                        continue
                    anomalies = detect_anomalies(raw_batch, manufacturer, mfg_exp, reason)
                    category = "SPURIOUS" if "spurious" in (reason + " " + product).lower() else "NSQ"
                    rows.append(
                        {
                            "rowId": f"pdf-p{page_num}-{len(rows)}",
                            "rawLine": " | ".join(cleaned),
                            "batchNo": batch_no,
                            "productName": product or "Unspecified Medicine",
                            "manufacturer": manufacturer or "Unknown Manufacturer",
                            "mfgDate": mfg_exp or "See label",
                            "expDate": "See label",
                            "category": category,
                            "reason": reason or "Not specified",
                            "labName": lab,
                            "alertMonth": "CDSCO PDF Alert",
                            "source": "CDSCO_CENTRAL",
                            "anomalies": anomalies,
                            "status": "approved" if not anomalies else "pending_review",
                        }
                    )
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description="BatchGuard CDSCO ingestion & Ed25519 signer")
    parser.add_argument("--seed", action="store_true", help="Generate static signed packs from verified seed data")
    parser.add_argument("--pdf", type=Path, help="Path to CDSCO alert PDF file")
    parser.add_argument("--text", type=Path, help="Path to messy CSV/pipe text file")
    parser.add_argument("--version", type=int, default=1, help="Index pack version number")
    parser.add_argument("--out-dir", type=Path, default=Path("public/data"), help="Output directory for signed packs")
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)

    if args.seed or (not args.pdf and not args.text):
        base_pack = build_and_sign_pack(
            pack_id="cdsco-july-2026-base",
            version=1,
            pack_type="BASE",
            issued_at="2026-12-27T00:00:00.000Z",
            publisher_name="BatchGuard Publisher (RFC 8032 Ed25519)",
            notes="Verified published CDSCO July 2026 NSQ & Spurious base recall index signed by Python pipeline.",
            raw_entries=CDSCO_JULY_2026_SEED,
        )
        delta_pack = build_and_sign_pack(
            pack_id="delta-demo-v2",
            version=2,
            pack_type="DELTA",
            issued_at="2026-12-28T00:00:00.000Z",
            publisher_name="BatchGuard Publisher (RFC 8032 Ed25519)",
            notes="Incremental Ed25519-signed delta update pack (3 demo entries) served from static CDN / GitHub Actions.",
            raw_entries=DEMO_DELTA_ENTRIES,
        )
        (args.out_dir / "latest-pack.json").write_text(json.dumps(base_pack, indent=2), encoding="utf-8")
        (args.out_dir / "delta-pack-v2.json").write_text(json.dumps(delta_pack, indent=2), encoding="utf-8")
        print(f"[OK] Wrote {args.out_dir / 'latest-pack.json'} (v1, {len(base_pack['entries'])} entries, pub={base_pack['publicKeyHex'][:16]}...)")
        print(f"[OK] Wrote {args.out_dir / 'delta-pack-v2.json'} (v2, {len(delta_pack['entries'])} entries)")
        return

    if args.pdf:
        parsed = parse_cdsco_pdf_bytes(args.pdf.read_bytes())
    else:
        parsed = parse_alert_text(args.text.read_text(encoding="utf-8"))

    approved = [r for r in parsed if r["status"] == "approved"]
    pack = build_and_sign_pack(
        pack_id=f"cdsco-ingested-v{args.version}",
        version=args.version,
        pack_type="DELTA",
        notes=f"Automated ingestion: {len(approved)} approved / {len(parsed)} parsed rows.",
        raw_entries=approved,
    )
    out_file = args.out_dir / "latest-pack.json"
    out_file.write_text(json.dumps(pack, indent=2), encoding="utf-8")
    print(f"[OK] Ingested {len(parsed)} rows ({len(approved)} approved) -> {out_file}")


if __name__ == "__main__":
    main()
