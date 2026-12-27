import type { RecallEntry, ScanMethod, ScanResult } from '../types';
import { BloomFilter } from './bloom';

/**
 * Look-alike character confusion map for printed pharmacy strip OCR errors.
 * Collapses visually ambiguous glyphs into canonical representatives.
 */
const LOOKALIKE_MAP: Record<string, string> = {
  O: '0',
  Q: '0',
  D: '0',
  I: '1',
  L: '1',
  '|': '1',
  '!': '1',
  S: '5',
  $: '5',
  B: '8',
  Z: '2',
  G: '6',
};

/**
 * Normalizes a raw batch string: uppercase, removes spaces/punctuation noise
 * while preserving alphanumeric structure.
 */
export function normalizeBatch(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[\s\-_/.,:;'"`~()[\]{}]+/g, '')
    .trim();
}

/**
 * Canonicalizes a normalized batch code by collapsing OCR look-alike characters.
 * Example: "CHT-5O35I" -> "CHT50351" -> "CHT50351" (matches "CHT-50351")
 */
export function canonicalizeBatch(rawOrNormalized: string): string {
  const norm = normalizeBatch(rawOrNormalized);
  let out = '';
  for (let i = 0; i < norm.length; i++) {
    const ch = norm[i];
    out += LOOKALIKE_MAP[ch] ?? ch;
  }
  return out;
}

/**
 * Finds exact character differences that were collapsed by look-alike mapping.
 */
export function explainSubstitutions(inputNorm: string, targetNorm: string): string[] {
  const subs: string[] = [];
  const len = Math.min(inputNorm.length, targetNorm.length);
  for (let i = 0; i < len; i++) {
    if (inputNorm[i] !== targetNorm[i]) {
      subs.push(`pos ${i + 1}: "${inputNorm[i]}" ↔ "${targetNorm[i]}"`);
    }
  }
  return subs;
}

/**
 * Optimal String Alignment / Damerau-Levenshtein distance for near-match detection.
 * Catches single-char OCR drops, insertions, substitutions, and adjacent transpositions.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[la][lb];
}

export interface ParsedCodePayload {
  batchNo: string;
  expiry?: string;
  brandHint?: string;
  format: 'raw' | 'gs1' | 'json_qr' | 'ocr_text';
}

/**
 * Parses GS1 DataMatrix/QR barcodes, JSON QR payloads, or raw OCR strip text.
 * Supports AI (10) Batch/Lot and AI (17) YYMMDD Expiry.
 */
export function parseScannedPayload(raw: string): ParsedCodePayload {
  const trimmed = raw.trim();

  // 1. JSON QR format: { "batch": "CHT-50351", "exp": "01/2028", "brand": "Paracetamol" }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const batchVal = obj.batch ?? obj.batchNo ?? obj.lot ?? obj.b;
      if (typeof batchVal === 'string' && batchVal.trim().length > 0) {
        return {
          batchNo: batchVal.trim(),
          expiry: typeof (obj.exp ?? obj.expiry) === 'string' ? String(obj.exp ?? obj.expiry) : undefined,
          brandHint: typeof (obj.brand ?? obj.product ?? obj.name) === 'string' ? String(obj.brand ?? obj.product ?? obj.name) : undefined,
          format: 'json_qr',
        };
      }
    } catch {
      // Fallback to other parsers
    }
  }

  // 2. GS1 format with parenthesized AIs: e.g. (01)08901234567890(17)280131(10)CHT-50351
  const gs1ParenBatch = trimmed.match(/\(10\)([A-Za-z0-9\-/]+)/);
  if (gs1ParenBatch) {
    const expMatch = trimmed.match(/\(17\)(\d{6})/);
    let expStr: string | undefined;
    if (expMatch) {
      const yy = expMatch[1].slice(0, 2);
      const mm = expMatch[1].slice(2, 4);
      expStr = `${mm}/20${yy}`;
    }
    return {
      batchNo: gs1ParenBatch[1],
      expiry: expStr,
      format: 'gs1',
    };
  }

  // 3. GS1 compact FNC1/ASCII format: 01<14 digits>17<6 digits>10<batch>
  const gs1Compact = trimmed.match(/^01\d{14}(?:17(\d{6}))?10([A-Za-z0-9\-/]{3,20})/);
  if (gs1Compact) {
    const expStr = gs1Compact[1]
      ? `${gs1Compact[1].slice(2, 4)}/20${gs1Compact[1].slice(0, 2)}`
      : undefined;
    return {
      batchNo: gs1Compact[2],
      expiry: expStr,
      format: 'gs1',
    };
  }

  // 4. OCR / multi-line label text containing B.No / Batch No / Lot
  const labelBatch = trimmed.match(
    /(?:B\.?\s*N[O0]\.?|BATCH\s*(?:NO\.?)?|LOT\s*(?:NO\.?)?)[\s.:#-]*([A-Z0-9][A-Z0-9\-/]{2,18})/i
  );
  if (labelBatch) {
    const expMatch = trimmed.match(/(?:EXP(?:IRY)?\.?[\s.:#-]*)((?:\d{2}[/-]\d{2,4})|(?:[A-Z]{3}[\s\-/]*\d{2,4}))/i);
    return {
      batchNo: labelBatch[1].trim(),
      expiry: expMatch ? expMatch[1].trim() : undefined,
      format: 'ocr_text',
    };
  }

  return { batchNo: trimmed, format: 'raw' };
}

/**
 * Formats index age honestly so users always know how fresh their offline data is.
 */
export function formatIndexAge(issuedAtIso: string): string {
  const issued = new Date(issuedAtIso).getTime();
  const now = Date.now();
  const diffMin = Math.max(0, Math.round((now - issued) / 60000));
  if (diffMin < 1) return 'Synced just now';
  if (diffMin < 60) return `${diffMin}m old`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h old`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d old`;
}

export interface IndexLookupContext {
  entries: RecallEntry[];
  exactMap: Map<string, RecallEntry>;
  canonicalMap: Map<string, RecallEntry>;
  bloom: BloomFilter;
  version: number;
  issuedAt: string;
  signatureVerified: boolean;
}

/**
 * Builds fast in-memory lookup tables + Bloom prefilter from index entries.
 */
export function buildLookupMaps(entries: RecallEntry[]) {
  const exactMap = new Map<string, RecallEntry>();
  const canonicalMap = new Map<string, RecallEntry>();
  const bloom = BloomFilter.optimalFor(Math.max(entries.length * 2, 128), 0.001);

  for (const entry of entries) {
    const norm = entry.normalizedBatch || normalizeBatch(entry.batchNo);
    const canon = entry.canonicalBatch || canonicalizeBatch(norm);
    exactMap.set(norm, entry);
    canonicalMap.set(canon, entry);
    bloom.add(norm);
    bloom.add(canon);
  }
  return { exactMap, canonicalMap, bloom };
}

/**
 * Core zero-network verification engine.
 * Guarantees 3 honest outcomes: RECALLED, UNVERIFIED, NO_ACTIVE_RECALL_FOUND.
 * Never returns a blind "Safe".
 */
export function verifyBatchOffline(
  rawInput: string,
  method: ScanMethod,
  ctx: IndexLookupContext
): ScanResult {
  const t0 = performance.now();
  const parsed = parseScannedPayload(rawInput);
  const effectiveMethod: ScanMethod = parsed.format === 'gs1' ? 'gs1' : method;
  const normalizedInput = normalizeBatch(parsed.batchNo);
  const canonicalInput = canonicalizeBatch(normalizedInput);
  const indexAgeLabel = formatIndexAge(ctx.issuedAt);

  const makeResult = (
    verdict: ScanResult['verdict'],
    headline: string,
    explanation: string,
    nextStep: string,
    bloomHit: boolean,
    match: ScanResult['match']
  ): ScanResult => ({
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    rawInput,
    normalizedInput,
    canonicalInput,
    parsedExpiry: parsed.expiry,
    parsedBrandHint: parsed.brandHint,
    method: effectiveMethod,
    verdict,
    headline,
    explanation,
    nextStep,
    latencyMs: Number((performance.now() - t0).toFixed(3)),
    bloomHit,
    indexVersion: ctx.version,
    indexIssuedAt: ctx.issuedAt,
    indexAgeLabel,
    signatureVerified: ctx.signatureVerified,
    match,
  });

  // Unreadable / too short / contains placeholder characters
  if (normalizedInput.length < 3 || /[?*#]{1,}/.test(parsed.batchNo) || !/[A-Z0-9]/.test(normalizedInput)) {
    return makeResult(
      'UNVERIFIED',
      'UNVERIFIED — Unreadable batch code',
      `Input "${rawInput || '(empty)'}" is too short or contains unreadable characters to safely verify against the recall index.`,
      'Re-check the printed strip label under bright light and enter the complete batch number manually.',
      false,
      { type: 'unreadable' }
    );
  }

  // Step 1: Bloom prefilter (fast rejection for exact/canonical hits)
  const bloomExact = ctx.bloom.mightContain(normalizedInput);
  const bloomCanon = ctx.bloom.mightContain(canonicalInput);
  const bloomHit = bloomExact || bloomCanon;

  // Step 2: Exact match check
  if (bloomExact) {
    const exact = ctx.exactMap.get(normalizedInput);
    if (exact) {
      return makeResult(
        'RECALLED',
        exact.category === 'SPURIOUS' ? 'RECALLED — SPURIOUS ALERT' : 'RECALLED — NSQ BATCH',
        `Exact match for batch ${exact.batchNo} (${exact.productName}) flagged in CDSCO ${exact.alertMonth} alert: ${exact.reason}`,
        'STOP dispensing immediately. Quarantine all strips from this batch and submit an opt-in anonymous hit report.',
        true,
        { type: 'exact', distance: 0, matchedEntry: exact }
      );
    }
  }

  // Step 3: Look-alike OCR confusion-class match (0/O, 1/I/L, 5/S, 8/B, 2/Z, 6/G)
  if (bloomCanon) {
    const lookalike = ctx.canonicalMap.get(canonicalInput);
    if (lookalike) {
      const subs = explainSubstitutions(normalizedInput, lookalike.normalizedBatch);
      return makeResult(
        'RECALLED',
        lookalike.category === 'SPURIOUS' ? 'RECALLED — SPURIOUS (OCR MATCH)' : 'RECALLED — LOOK-ALIKE MATCH',
        `Matched ${lookalike.batchNo} (${lookalike.productName}) after resolving look-alike OCR characters (${subs.join(', ') || 'character folding'}). ${lookalike.reason}`,
        'STOP dispensing. Verify the printed foil code against batch ' + lookalike.batchNo + ', quarantine stock, and file a hit report.',
        true,
        { type: 'lookalike', distance: 0, substitutions: subs, matchedEntry: lookalike }
      );
    }
  }

  // Step 4: Near-match Damerau-Levenshtein scan (catches single-character misreads like L09-250X vs L09-2501)
  const candidates: Array<{ entry: RecallEntry; distance: number; substitutions: string[] }> = [];
  for (const entry of ctx.entries) {
    if (Math.abs(entry.canonicalBatch.length - canonicalInput.length) > 1) continue;
    const dist = damerauLevenshtein(canonicalInput, entry.canonicalBatch);
    if (dist === 1) {
      candidates.push({
        entry,
        distance: dist,
        substitutions: explainSubstitutions(normalizedInput, entry.normalizedBatch),
      });
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.distance - b.distance);
    const closest = candidates[0];
    return makeResult(
      'UNVERIFIED',
      'UNVERIFIED — Near-match warning',
      `Batch "${parsed.batchNo}" is 1 character away from recalled batch ${closest.entry.batchNo} (${closest.entry.productName}). Could be an OCR slip or adjacent batch.`,
      'Do NOT assume clear. Re-read the strip closely and compare manufacturer, mfg/exp date, and every character of ' + closest.entry.batchNo + '.',
      bloomHit,
      { type: 'near_match', distance: closest.distance, candidates: candidates.slice(0, 3) }
    );
  }

  // Step 5: Honest negative outcome — NEVER a blind "Safe"
  return makeResult(
    'NO_ACTIVE_RECALL_FOUND',
    'NO ACTIVE RECALL FOUND',
    `Batch "${parsed.batchNo}" was not found in signed index v${ctx.version} (${ctx.entries.length} flagged batches, ${indexAgeLabel}). This does NOT guarantee the medicine is safe — only that no active alert matched this offline snapshot.`,
    'Sync when connectivity is available. Always inspect packaging integrity, seal, and expiry date before dispensing.',
    bloomHit,
    { type: 'none' }
  );
}
