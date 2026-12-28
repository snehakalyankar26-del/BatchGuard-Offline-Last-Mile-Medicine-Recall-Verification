# BatchGuard — Offline Last-Mile Medicine Recall Verification

[![Live Demo](https://img.shields.io/badge/Live%20Demo-batchguard--beta.vercel.app-15803d?style=for-the-badge&logo=vercel&logoColor=white)](https://batchguard-beta.vercel.app/)
[![Build & Typecheck](https://github.com/snehakalyankar26-del/BatchGuard-Offline-Last-Mile-Medicine-Recall-Verification/actions/workflows/ci.yml/badge.svg)](https://github.com/snehakalyankar26-del/BatchGuard-Offline-Last-Mile-Medicine-Recall-Verification/actions)

**Live App:** https://batchguard-beta.vercel.app/

> **Team Narrative X** · PCCOE & DYPCOEI, Pune  
> **GDG DIT × Incursion 2027** · Track 03: Final Hour (`FH-2`)  
> *Sneha S. Kalyankar · Agast L. Kamble*

**BatchGuard** is an offline-first Progressive Web Application (PWA) that helps pharmacists, health workers, and patients verify medicine strips against **CDSCO Not of Standard Quality (NSQ) and spurious drug alerts** with **zero internet connection**.

Instead of scrolling through long monthly regulatory PDFs, counter staff scan a QR/GS1 barcode, run printed-label OCR, or type a batch code and receive one of **three honest verdicts** in under a millisecond—never a blind *"Safe"*.

---

## Core Capabilities

- **Three Honest Verdicts (Never a Blind "Safe")**
  - **RECALLED** — Stop dispensing, quarantine, and report (exact or look-alike OCR match).
  - **UNVERIFIED** — Unreadable code or 1-character near-match warning; re-check the physical strip.
  - **NO ACTIVE RECALL FOUND** — Displays exact index version, Ed25519 signature status, and data freshness age.
- **Zero-Network Cryptographic Index**
  - Local **IndexedDB** store + compact **Bloom filter** prefilter + **SHA-256** hashed batch keys.
  - **RFC 8032 Ed25519** signature verification (`@noble/ed25519` + Web Crypto) protects against tampered packs.
  - Includes a built-in **1-Byte Tamper Defense Test**, incremental **Delta Sync**, and offline `.batchguard.json` **Nearby Share** export/import.
- **Multi-Mode Counter Scanner**
  - Quick batch entry with **GS1 `(10)`/`(17)` barcode** and JSON QR parsing.
  - Live **Camera QR / Barcode Scanner** (`html5-qrcode`) plus a printable **Demo QR Sheet**.
  - Real in-browser **Tesseract.js OCR** with synthetic medicine strip generators for instant demos.
- **Look-Alike OCR Tolerance**
  - Automatically collapses visual confusion classes (`0↔O↔Q↔D`, `1↔I↔L`, `5↔S`, `8↔B`, `2↔Z`, `6↔G`) and runs Damerau-Levenshtein near-match checks (`distance = 1`).
- **Local-Language Voice Alerts**
  - Instant spoken alerts and translated action instructions in **English**, **Hindi (`हिन्दी`)**, and **Marathi (`मराठी`)** via Web Speech API + offline acoustic tones.
- **Pharmacist Shelf Sweep & Quarantine Reports**
  - Scan or paste an entire shelf, auto-classify into Quarantine / Re-check / No Alert Found, export **CSV**, or print a clean **Pharmacy Quarantine Sheet**.
- **Regulator Ingestion & Signing Pipeline**
  - Parse messy CDSCO-style tables, auto-flag anomalies (`O/0` ambiguity, missing expiry, short codes), review/approve rows, and **sign & publish a real Ed25519 delta pack** directly into the local offline index.
- **Live 100,000+ Entry Stress Benchmark & Inspector Feed**
  - Run the reproducibility benchmark directly in your browser (real batch recall, OCR mutation matrix, 100,000 random non-recalled codes, and avg lookup latency).
  - Opt-in **Anonymous Hit Reports** log only batch code, timestamp, and coarse district code (zero patient or pharmacy PII).

---

## Live Demo Flow (Slide 8)

1. Click **Airplane Mode** in the top bar (or turn off Wi-Fi after first load — PWA Service Worker caches all assets).
2. Click **`CHT-50351`** (Paracetamol Tablets IP 500 mg — CDSCO July 2026 NSQ alert).
3. Observe the instant **`RECALLED`** verdict, localized voice alert (`EN` / `हिन्दी` / `मराठी`), Bloom hit trace, and measured sub-millisecond latency.
4. Tap **Report Anonymous Hit** to log a privacy-preserving district sighting.
5. Try **`CHT-5O35I`** (OCR look-alike slip) and **`L09-250X`** (near-match warning), then run the **100,000-code Benchmark** in **Insights & Lab**.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Cloud["Daily Cloud Pipeline (GitHub Actions / FastAPI)"]
    S["CDSCO NSQ & Spurious Alerts"] --> I["pdfplumber + Text Ingest"]
    I --> R["Normalize & Flag Anomalies"]
    R --> K["Ed25519 Sign + SHA-256 + Bloom"]
  end
  subgraph CDN["Static CDN / Vercel"]
    K --> P["public/data/latest-pack.json & delta-pack-v2.json"]
  end
  subgraph Device["Offline-First PWA (Zero Signal)"]
    P --> V["Verify Ed25519 + SHA-256"]
    V --> DB["IndexedDB + Bloom Prefilter"]
    DB --> M["GS1 / QR / Foil-Preprocessed OCR"]
    M --> O["3 Honest Verdicts + EN/HI/MR Voice"]
  end
```

---

## Automated Tests & Backend API

```bash
# Frontend: Typecheck, Lint, Unit & Cross-Language Crypto Tests (Vitest)
npx tsc --noEmit
npm run lint
npm test

# Backend: FastAPI, pdfplumber, Ed25519 & Bloom Compatibility Tests (pytest)
python -m pip install -r backend/requirements.txt
python -m pytest backend/tests -v

# Generate fresh Ed25519-signed static recall packs (runs daily via GitHub Actions)
python -m backend.ingest_cdsco --seed --out-dir public/data

# Run local FastAPI backend server
uvicorn backend.app:app --reload --port 8000
```

### FastAPI Endpoints (`backend/app.py`)
- `GET /api/health` — API health, latest pack version, and pinned public key fingerprint
- `GET /api/public-key` — RFC 8032 Ed25519 verification key
- `GET /api/packs/latest` & `GET /api/packs` — Signed recall packs (SHA-256 + Bloom + Ed25519)
- `POST /api/pipeline/ingest` & `POST /api/pipeline/ingest-pdf` — Messy CSV/text & CDSCO PDF (`pdfplumber`) parser with anomaly flagging
- `POST /api/pipeline/publish` — Server-side Ed25519 signing & SQLite persistence
- `POST /api/reports/hit` & `GET /api/reports/summary` — Opt-in zero-PII district hit aggregation

---

## Tech Stack

- **Frontend / PWA:** React 19, TypeScript, Vite 8 (code-split), Tailwind CSS v4, `vite-plugin-pwa` (Workbox)
- **Offline Storage & Index:** IndexedDB (`idb`), deterministic Bloom filter (FNV-1a + Murmur double hashing), Web Crypto `SHA-256`
- **Backend & Scheduled Sync:** Python 3.12+, FastAPI, `pdfplumber`, SQLite (PostgreSQL-ready), `cryptography` (Ed25519), GitHub Actions daily cron
- **Cryptography:** Cross-language RFC 8032 **Ed25519** (`@noble/ed25519` ↔ Python `cryptography`)
- **Capture & Voice:** `html5-qrcode`, `qrcode`, `tesseract.js` + Canvas adaptive-threshold foil preprocessing, Web Speech API, Web Audio API
- **Testing & CI:** Vitest, pytest, `oxlint`, GitHub Actions CI (`ci.yml` + `daily-sync.yml`)
- **Analytics & UI:** Recharts, Lucide Icons, Inter + JetBrains Mono

---

## Local Development

```bash
# Install dependencies
npm install

# Run dev server
npm run dev

# Type-check and build production PWA
npx tsc --noEmit && npm run build

# Preview production build (with Service Worker)
npm run preview
```

---

## Deployment

Works out of the box on **Vercel**, **Netlify**, or **Cloudflare Pages** (zero backend or API keys required):

- **Build command:** `npm run build`
- **Output directory:** `dist`

---

## Data Sources & Transparency

- Seeded base pack includes **14 verified real records** cited from published **CDSCO July 2026 NSQ & Spurious Drug Alerts** (`cdscoonline.gov.in`, Medical Dialogues, PharmaTutor, The Health Master). A failure designation applies **only to the tested batch**.
- The **Delta Sync v2** entries and **Pipeline Console** sample rows are clearly marked **synthetic demo records** used to demonstrate Ed25519 incremental updates and human-review workflows.
- The demo Ed25519 signing key runs client-side strictly for interactive demonstration. In production, signing keys reside inside an HSM / protected CI secret (e.g., GitHub Actions) with only the public key pinned in client apps.
- References: CDSCO monthly alerts (`cdsco.gov.in`), PIB (24 Mar 2026), Bloom (1970), RFC 8032 (Ed25519).
