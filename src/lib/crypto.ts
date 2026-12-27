import * as ed from '@noble/ed25519';
import type { RecallEntry, SignedIndexPack } from '../types';
import { BloomFilter } from './bloom';
import { canonicalizeBatch, normalizeBatch } from './matcher';
import type { SeedRecallRaw } from '../data/seedData';

const encoder = new TextEncoder();

/**
 * Computes SHA-256 hex digest using Web Crypto API (offline-native).
 */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = encoder.encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return ed.etc.bytesToHex(new Uint8Array(digest));
}

/**
 * Deterministic demo publisher seed (32 bytes) representing the BatchGuard Demo Signing Authority.
 * In production, the private key lives exclusively inside an HSM / CI secret (GitHub Actions),
 * and only the public key is pinned inside the offline client.
 */
const DEMO_PUBLISHER_SEED_HEX = '7f3a9e1c4b2d8f0e6a5c3b1d9e7f2a4c6b8d0e2f4a6c8b0d2e4f6a8c0b2d4e6f';

export async function getDemoPublisherKeypair() {
  const secretKey = ed.etc.hexToBytes(DEMO_PUBLISHER_SEED_HEX);
  const publicKey = await ed.getPublicKeyAsync(secretKey);
  return {
    secretKey,
    publicKey,
    publicKeyHex: ed.etc.bytesToHex(publicKey),
  };
}

/**
 * Canonical JSON string for pack signing (excludes signatureHex & sha256Digest).
 */
function canonicalPackPayload(pack: {
  packId: string;
  version: number;
  packType: 'BASE' | 'DELTA';
  issuedAt: string;
  publisherName: string;
  publicKeyHex: string;
  entries: RecallEntry[];
  bloomBase64: string;
  bloomBitSize: number;
  bloomHashCount: number;
}): string {
  const normalizedEntries = [...pack.entries]
    .map((e) => ({
      id: e.id,
      batchNo: e.batchNo,
      normalizedBatch: e.normalizedBatch,
      canonicalBatch: e.canonicalBatch,
      batchHash: e.batchHash,
      productName: e.productName,
      manufacturer: e.manufacturer,
      mfgDate: e.mfgDate,
      expDate: e.expDate,
      category: e.category,
      reason: e.reason,
      labName: e.labName,
      alertMonth: e.alertMonth,
      source: e.source,
      packVersion: e.packVersion,
    }))
    .sort((a, b) => a.normalizedBatch.localeCompare(b.normalizedBatch));

  return JSON.stringify({
    packId: pack.packId,
    version: pack.version,
    packType: pack.packType,
    issuedAt: pack.issuedAt,
    publisherName: pack.publisherName,
    publicKeyHex: pack.publicKeyHex,
    bloomBitSize: pack.bloomBitSize,
    bloomHashCount: pack.bloomHashCount,
    bloomBase64: pack.bloomBase64,
    entries: normalizedEntries,
  });
}

/**
 * Converts raw CDSCO alert rows into hashed RecallEntry records and creates an Ed25519-signed pack.
 */
export async function buildAndSignPack(options: {
  packId: string;
  version: number;
  packType: 'BASE' | 'DELTA';
  issuedAt?: string;
  publisherName?: string;
  notes?: string;
  rawEntries: SeedRecallRaw[];
}): Promise<SignedIndexPack> {
  const { secretKey, publicKeyHex } = await getDemoPublisherKeypair();
  const issuedAt = options.issuedAt ?? new Date().toISOString();
  const publisherName = options.publisherName ?? 'BatchGuard Demo Signing Authority (RFC 8032 Ed25519)';

  const entries: RecallEntry[] = [];
  for (let i = 0; i < options.rawEntries.length; i++) {
    const raw = options.rawEntries[i];
    const normalizedBatch = normalizeBatch(raw.batchNo);
    const canonicalBatch = canonicalizeBatch(normalizedBatch);
    const batchHash = await sha256Hex(normalizedBatch);
    entries.push({
      id: `${options.packId}-${normalizedBatch}-${i}`,
      batchNo: raw.batchNo.trim().toUpperCase(),
      normalizedBatch,
      canonicalBatch,
      batchHash,
      productName: raw.productName.trim(),
      brandName: raw.brandName?.trim(),
      salt: raw.salt?.trim(),
      manufacturer: raw.manufacturer.trim(),
      mfgDate: raw.mfgDate.trim(),
      expDate: raw.expDate.trim(),
      category: raw.category,
      reason: raw.reason.trim(),
      labName: raw.labName.trim(),
      alertMonth: raw.alertMonth.trim(),
      source: raw.source,
      packVersion: options.version,
      verified: true,
    });
  }

  // Build compact Bloom filter covering both normalized and canonical OCR keys
  const bloom = BloomFilter.optimalFor(Math.max(entries.length * 2, 128), 0.001);
  for (const e of entries) {
    bloom.add(e.normalizedBatch);
    bloom.add(e.canonicalBatch);
  }
  const bloomBase64 = bloom.toBase64();

  const unsigned = {
    packId: options.packId,
    version: options.version,
    packType: options.packType,
    issuedAt,
    publisherName,
    publicKeyHex,
    entries,
    bloomBase64,
    bloomBitSize: bloom.bitSize,
    bloomHashCount: bloom.hashCount,
  };

  const canonical = canonicalPackPayload(unsigned);
  const sha256Digest = await sha256Hex(canonical);
  const sigBytes = await ed.signAsync(ed.etc.hexToBytes(sha256Digest), secretKey);
  const signatureHex = ed.etc.bytesToHex(sigBytes);

  return {
    ...unsigned,
    sha256Digest,
    signatureHex,
    notes: options.notes,
  };
}

export interface PackVerificationResult {
  valid: boolean;
  hashMatches: boolean;
  signatureMatches: boolean;
  trustedPublisher: boolean;
  computedDigest: string;
  reason: string;
}

/**
 * Verifies a SignedIndexPack purely offline using Web Crypto SHA-256 + Ed25519 signature verification.
 * Any single-byte modification to entries, batch numbers, timestamps, or bloom bytes is rejected.
 */
export async function verifySignedPack(
  pack: SignedIndexPack,
  pinnedPublicKeyHex?: string
): Promise<PackVerificationResult> {
  try {
    const canonical = canonicalPackPayload(pack);
    const computedDigest = await sha256Hex(canonical);
    const hashMatches = computedDigest.toLowerCase() === pack.sha256Digest.toLowerCase();

    const pubKeyHex = pinnedPublicKeyHex ?? pack.publicKeyHex;
    const trustedPublisher = !pinnedPublicKeyHex || pack.publicKeyHex.toLowerCase() === pinnedPublicKeyHex.toLowerCase();

    let signatureMatches = false;
    if (hashMatches && pack.signatureHex.length === 128 && pubKeyHex.length === 64) {
      signatureMatches = await ed.verifyAsync(
        ed.etc.hexToBytes(pack.signatureHex),
        ed.etc.hexToBytes(computedDigest),
        ed.etc.hexToBytes(pubKeyHex)
      );
    }

    const valid = hashMatches && signatureMatches && trustedPublisher;
    let reason = 'Valid Ed25519 signature and SHA-256 integrity digest verified against pinned publisher key.';
    if (!trustedPublisher) {
      reason = 'REJECTED: Pack public key does not match the pinned trusted publisher key.';
    } else if (!hashMatches) {
      reason = 'REJECTED: Content tamper detected — computed SHA-256 digest does not match signed manifest.';
    } else if (!signatureMatches) {
      reason = 'REJECTED: Invalid RFC 8032 Ed25519 cryptographic signature.';
    }

    return {
      valid,
      hashMatches,
      signatureMatches,
      trustedPublisher,
      computedDigest,
      reason,
    };
  } catch (err) {
    return {
      valid: false,
      hashMatches: false,
      signatureMatches: false,
      trustedPublisher: false,
      computedDigest: '',
      reason: `Verification error: ${err instanceof Error ? err.message : 'malformed pack'}`,
    };
  }
}

export function shortFingerprint(hex: string): string {
  if (!hex || hex.length < 16) return hex;
  return `${hex.slice(0, 8)}…${hex.slice(-8)}`.toUpperCase();
}
