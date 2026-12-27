export type VerdictType = 'RECALLED' | 'UNVERIFIED' | 'NO_ACTIVE_RECALL_FOUND';

export type AlertCategory = 'NSQ' | 'SPURIOUS' | 'MISBRANDED';

export type LanguageCode = 'en' | 'hi' | 'mr';

export type ScanMethod = 'manual' | 'barcode' | 'ocr' | 'sweep' | 'gs1';

export type DataSourceType = 'CDSCO_CENTRAL' | 'CDSCO_STATE' | 'STATE_FDA' | 'PIPELINE_LOCAL';

export interface RecallEntry {
  id: string;
  batchNo: string;
  normalizedBatch: string;
  canonicalBatch: string; // Look-alike collapsed key (0/O->0, 1/I/L->1, 5/S->5, etc.)
  batchHash: string;      // SHA-256 hex of normalizedBatch
  productName: string;
  brandName?: string;
  salt?: string;
  manufacturer: string;
  mfgDate: string;
  expDate: string;
  category: AlertCategory;
  reason: string;
  labName: string;
  alertMonth: string;     // e.g. "July 2026"
  source: DataSourceType;
  sourceUrl?: string;
  packVersion: number;
  verified: boolean;
}

export interface SignedIndexPack {
  packId: string;
  version: number;
  packType: 'BASE' | 'DELTA';
  issuedAt: string;       // ISO timestamp
  publisherName: string;
  publicKeyHex: string;
  sha256Digest: string;   // SHA-256 of canonical payload
  signatureHex: string;   // Ed25519 signature of sha256Digest bytes
  entries: RecallEntry[];
  bloomBase64: string;
  bloomBitSize: number;
  bloomHashCount: number;
  notes?: string;
}

export interface MatchDetail {
  type: 'exact' | 'lookalike' | 'near_match' | 'unreadable' | 'none';
  distance?: number;
  substitutions?: string[]; // e.g., ["O → 0", "I → 1"]
  matchedEntry?: RecallEntry;
  candidates?: Array<{ entry: RecallEntry; distance: number; substitutions: string[] }>;
}

export interface ScanResult {
  id: string;
  timestamp: string;
  rawInput: string;
  normalizedInput: string;
  canonicalInput: string;
  parsedExpiry?: string;
  parsedBrandHint?: string;
  method: ScanMethod;
  verdict: VerdictType;
  headline: string;
  explanation: string;
  nextStep: string;
  latencyMs: number;
  bloomHit: boolean;
  indexVersion: number;
  indexIssuedAt: string;
  indexAgeLabel: string;
  signatureVerified: boolean;
  match: MatchDetail;
}

export interface SweepItem extends ScanResult {
  shelfLabel?: string;
  quarantined: boolean;
  reported: boolean;
}

export interface SweepSession {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  items: SweepItem[];
}

export interface HitReport {
  id: string;
  batchNo: string;
  productName: string;
  category: AlertCategory;
  districtCode: string; // Coarse, non-PII region/district e.g. "MH-PUN"
  reportedAt: string;
  synced: boolean;
  verdict: VerdictType;
}

export interface PipelineRow {
  rowId: string;
  rawLine: string;
  batchNo: string;
  productName: string;
  manufacturer: string;
  mfgDate: string;
  expDate: string;
  category: AlertCategory;
  reason: string;
  labName: string;
  alertMonth: string;
  anomalies: string[];
  status: 'pending_review' | 'approved' | 'rejected';
}

export interface BenchmarkMetrics {
  runAt: string;
  totalIndexEntries: number;
  realBatchesTested: number;
  realBatchesCaught: number;
  ocrSlipsTested: number;
  ocrSlipsCaught: number;
  randomCodesTested: number;
  falseRecalledCount: number;
  avgLookupMs: number;
  p95LookupMs: number;
  bloomSizeBytes: number;
  bloomEstimatedFpr: number;
}

export type NavTab = 'scan' | 'sweep' | 'sync' | 'pipeline' | 'insights';
