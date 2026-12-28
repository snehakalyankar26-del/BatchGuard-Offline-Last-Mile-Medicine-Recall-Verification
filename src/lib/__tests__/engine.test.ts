import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BloomFilter } from '../bloom';
import type { SignedIndexPack } from '../../types';
import {
  buildLookupMaps,
  canonicalizeBatch,
  damerauLevenshtein,
  normalizeBatch,
  parseScannedPayload,
  verifyBatchOffline,
} from '../matcher';
import { buildAndSignPack, getDemoPublisherKeypair, verifySignedPack } from '../crypto';
import { parseRawAlertTable } from '../pipeline';
import { CDSCO_JULY_2026_SEED, SAMPLE_MESSY_INGEST_TEXT } from '../../data/seedData';
import { runLiveBenchmark } from '../benchmark';

describe('BatchGuard Offline Verification Engine', () => {
  it('normalizes and folds OCR look-alike confusion classes', () => {
    expect(normalizeBatch(' cht-50351 ')).toBe('CHT50351');
    expect(canonicalizeBatch('CHT-5O35I')).toBe(canonicalizeBatch('CHT-50351'));
    expect(canonicalizeBatch('5B-L0Q-Z')).toBe(canonicalizeBatch('SB-100-2'));
  });

  it('computes accurate Damerau-Levenshtein distances', () => {
    expect(damerauLevenshtein('L092501', 'L09250X')).toBe(1);
    expect(damerauLevenshtein('AB12', 'BA12')).toBe(1);
    expect(damerauLevenshtein('CHT50351', 'CHT50351')).toBe(0);
  });

  it('parses GS1, JSON QR, and OCR multiline strip payloads', () => {
    expect(parseScannedPayload('(01)08901234567890(17)280131(10)CHT-50351')).toMatchObject({
      batchNo: 'CHT-50351',
      expiry: '01/2028',
      format: 'gs1',
    });
    expect(parseScannedPayload(JSON.stringify({ batch: 'LM1888', exp: '05/2029' }))).toMatchObject({
      batchNo: 'LM1888',
      expiry: '05/2029',
      format: 'json_qr',
    });
    expect(parseScannedPayload('B.No.: CHT-5O35I\nEXP: JAN 2028')).toMatchObject({
      batchNo: 'CHT-5O35I',
      expiry: 'JAN 2028',
      format: 'ocr_text',
    });
  });

  it('serializes and restores Bloom filters with zero false negatives', () => {
    const bloom = BloomFilter.optimalFor(256, 0.001);
    for (const row of CDSCO_JULY_2026_SEED) {
      bloom.add(normalizeBatch(row.batchNo));
    }
    const restored = BloomFilter.fromBase64(bloom.toBase64(), bloom.bitSize, bloom.hashCount);
    for (const row of CDSCO_JULY_2026_SEED) {
      expect(restored.mightContain(normalizeBatch(row.batchNo))).toBe(true);
    }
  });

  it('signs, verifies, and rejects 1-byte tampered Ed25519 packs', async () => {
    const { publicKeyHex } = await getDemoPublisherKeypair();
    const pack = await buildAndSignPack({
      packId: 'vitest-base',
      version: 1,
      packType: 'BASE',
      rawEntries: CDSCO_JULY_2026_SEED,
    });
    const valid = await verifySignedPack(pack, publicKeyHex);
    expect(valid.valid).toBe(true);

    const forged = {
      ...pack,
      entries: pack.entries.map((e, i) =>
        i === 0 ? { ...e, batchNo: 'FORGED-99999', normalizedBatch: 'FORGED99999' } : e
      ),
    };
    const rejected = await verifySignedPack(forged, publicKeyHex);
    expect(rejected.valid).toBe(false);
    expect(rejected.hashMatches).toBe(false);
    expect(rejected.signatureMatches).toBe(false);
  });

  it('returns the three honest verdicts correctly', async () => {
    const pack = await buildAndSignPack({
      packId: 'vitest-verdicts',
      version: 1,
      packType: 'BASE',
      rawEntries: CDSCO_JULY_2026_SEED,
    });
    const { exactMap, canonicalMap, bloom } = buildLookupMaps(pack.entries);
    const ctx = {
      entries: pack.entries,
      exactMap,
      canonicalMap,
      bloom,
      version: 1,
      issuedAt: pack.issuedAt,
      signatureVerified: true,
    };

    expect(verifyBatchOffline('CHT-50351', 'manual', ctx).verdict).toBe('RECALLED');
    const slip = verifyBatchOffline('CHT-5O35I', 'ocr', ctx);
    expect(slip.verdict).toBe('RECALLED');
    expect(slip.match.type).toBe('lookalike');

    const near = verifyBatchOffline('L09-250X', 'manual', ctx);
    expect(near.verdict).toBe('UNVERIFIED');
    expect(near.match.type).toBe('near_match');

    expect(verifyBatchOffline('??', 'ocr', ctx).verdict).toBe('UNVERIFIED');
    expect(verifyBatchOffline('PUNE-2026-K9', 'manual', ctx).verdict).toBe(
      'NO_ACTIVE_RECALL_FOUND'
    );
  });

  it('flags messy CDSCO table anomalies for human review', () => {
    const rows = parseRawAlertTable(SAMPLE_MESSY_INGEST_TEXT);
    expect(rows).toHaveLength(4);
    expect(rows.filter((r) => r.anomalies.length > 0).length).toBeGreaterThanOrEqual(3);
  });

  it('verifies Python-signed static Ed25519 packs bit-for-bit including Bloom filter', async () => {
    const { publicKeyHex } = await getDemoPublisherKeypair();
    const basePack = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/data/latest-pack.json'), 'utf-8')
    ) as SignedIndexPack;
    const deltaPack = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/data/delta-pack-v2.json'), 'utf-8')
    ) as SignedIndexPack;

    const baseCheck = await verifySignedPack(basePack, publicKeyHex);
    expect(baseCheck.valid).toBe(true);
    const deltaCheck = await verifySignedPack(deltaPack, publicKeyHex);
    expect(deltaCheck.valid).toBe(true);

    // Cross-language Bloom filter check
    const bloom = BloomFilter.fromBase64(
      basePack.bloomBase64,
      basePack.bloomBitSize,
      basePack.bloomHashCount
    );
    expect(bloom.mightContain('CHT50351')).toBe(true);
    expect(bloom.mightContain('LM1888')).toBe(true);
  });

  it('passes 100K-code stress benchmark with 0 false RECALLED', async () => {
    const pack = await buildAndSignPack({
      packId: 'vitest-bench',
      version: 1,
      packType: 'BASE',
      rawEntries: CDSCO_JULY_2026_SEED,
    });
    const res = await runLiveBenchmark(pack.entries);
    expect(res.realBatchesCaught).toBe(res.realBatchesTested);
    expect(res.ocrSlipsCaught).toBe(res.ocrSlipsTested);
    expect(res.falseRecalledCount).toBe(0);
  });
});
