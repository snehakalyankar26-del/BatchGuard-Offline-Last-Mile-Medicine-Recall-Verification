"""
RFC 8032 Ed25519 signing, SHA-256 hashing, look-alike canonicalization,
and deterministic Bloom filter implementation bit-for-bit compatible
with the BatchGuard TypeScript PWA client (src/lib/bloom.ts, matcher.ts, crypto.ts).
"""

from __future__ import annotations

import base64
import hashlib
import json
import math
import os
import re
from datetime import datetime, timezone
from typing import Any

from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)
from cryptography.exceptions import InvalidSignature

# Demo seed ONLY for local development and hackathon prototyping.
# In production / GitHub Actions, set ED25519_PRIVATE_KEY_HEX via Secrets / HSM.
DEMO_PUBLISHER_SEED_HEX = (
    "7f3a9e1c4b2d8f0e6a5c3b1d9e7f2a4c6b8d0e2f4a6c8b0d2e4f6a8c0b2d4e6f"
)

LOOKALIKE_MAP: dict[str, str] = {
    "O": "0",
    "Q": "0",
    "D": "0",
    "I": "1",
    "L": "1",
    "|": "1",
    "!": "1",
    "S": "5",
    "$": "5",
    "B": "8",
    "Z": "2",
    "G": "6",
}


def normalize_batch(raw: str) -> str:
    return re.sub(r"[\s\-_/.,:;'\"`~()\[\]{}]+", "", raw.upper()).strip()


def canonicalize_batch(raw_or_norm: str) -> str:
    norm = normalize_batch(raw_or_norm)
    return "".join(LOOKALIKE_MAP.get(ch, ch) for ch in norm)


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _u32(val: int) -> int:
    return val & 0xFFFFFFFF


def _imul(a: int, b: int) -> int:
    """32-bit signed/unsigned wrapping multiplication matching JS Math.imul."""
    return ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF


class BloomFilter:
    """Deterministic double-hashing Bloom filter matching src/lib/bloom.ts exactly."""

    def __init__(self, bit_size: int = 16384, hash_count: int = 7) -> None:
        self.bit_size = bit_size
        self.hash_count = hash_count
        self.data = bytearray(math.ceil(bit_size / 8))

    @classmethod
    def optimal_for(
        cls, expected_items: int, false_positive_rate: float = 0.001
    ) -> "BloomFilter":
        n = max(expected_items, 64)
        ln2 = math.log(2.0)
        m = math.ceil((-n * math.log(false_positive_rate)) / (ln2 * ln2))
        rounded_bits = math.ceil(m / 8) * 8
        k = max(3, min(12, round((rounded_bits / n) * ln2)))
        return cls(rounded_bits, k)

    def _hash_pair(self, value: str) -> tuple[int, int]:
        # Hash 1: FNV-1a 32-bit
        h1 = 0x811C9DC5
        for ch in value:
            h1 ^= ord(ch)
            h1 = _imul(h1, 0x01000193)

        # Hash 2: Murmur-inspired avalanche hash
        h2 = 0x9E3779B9
        for ch in reversed(value):
            h2 ^= _u32(ord(ch) + _u32(h2 << 6) + (h2 >> 2))
            h2 = _imul(h2, 0x85EBCA6B)
        h2 ^= h2 >> 13
        h2 = _imul(h2, 0xC2B2AE35)
        h2 ^= h2 >> 16

        return _u32(h1), _u32(h2) | 1

    def add(self, value: str) -> None:
        h1, h2 = self._hash_pair(value)
        for i in range(self.hash_count):
            bit = _u32(h1 + _imul(i, h2)) % self.bit_size
            self.data[bit >> 3] |= 1 << (bit & 7)

    def might_contain(self, value: str) -> bool:
        h1, h2 = self._hash_pair(value)
        for i in range(self.hash_count):
            bit = _u32(h1 + _imul(i, h2)) % self.bit_size
            if (self.data[bit >> 3] & (1 << (bit & 7))) == 0:
                return False
        return True

    def to_base64(self) -> str:
        return base64.b64encode(bytes(self.data)).decode("ascii")


def load_signing_key() -> tuple[Ed25519PrivateKey, str, bool]:
    """
    Loads Ed25519 private key from ED25519_PRIVATE_KEY_HEX environment variable.
    Falls back to DEMO_PUBLISHER_SEED_HEX for local development if unset.
    Returns (private_key, public_key_hex, is_demo_key).
    """
    env_hex = os.environ.get("ED25519_PRIVATE_KEY_HEX", "").strip()
    is_demo = not bool(env_hex)
    seed_hex = env_hex if env_hex else DEMO_PUBLISHER_SEED_HEX
    seed_bytes = bytes.fromhex(seed_hex)
    if len(seed_bytes) != 32:
        raise ValueError("ED25519_PRIVATE_KEY_HEX must be a 32-byte (64 hex char) seed.")
    priv = Ed25519PrivateKey.from_private_bytes(seed_bytes)
    pub_hex = priv.public_key().public_bytes_raw().hex()
    return priv, pub_hex, is_demo


def canonical_pack_payload(pack: dict[str, Any]) -> str:
    """
    Produces the EXACT same canonical JSON string (separators=(',', ':'), no spaces)
    as JavaScript JSON.stringify() in src/lib/crypto.ts.
    """
    normalized_entries = sorted(
        [
            {
                "id": e["id"],
                "batchNo": e["batchNo"],
                "normalizedBatch": e["normalizedBatch"],
                "canonicalBatch": e["canonicalBatch"],
                "batchHash": e["batchHash"],
                "productName": e["productName"],
                "manufacturer": e["manufacturer"],
                "mfgDate": e["mfgDate"],
                "expDate": e["expDate"],
                "category": e["category"],
                "reason": e["reason"],
                "labName": e["labName"],
                "alertMonth": e["alertMonth"],
                "source": e["source"],
                "packVersion": e["packVersion"],
            }
            for e in pack["entries"]
        ],
        key=lambda item: item["normalizedBatch"],
    )

    payload = {
        "packId": pack["packId"],
        "version": pack["version"],
        "packType": pack["packType"],
        "issuedAt": pack["issuedAt"],
        "publisherName": pack["publisherName"],
        "publicKeyHex": pack["publicKeyHex"],
        "bloomBitSize": pack["bloomBitSize"],
        "bloomHashCount": pack["bloomHashCount"],
        "bloomBase64": pack["bloomBase64"],
        "entries": normalized_entries,
    }
    return json.dumps(payload, separators=(",", ":"), ensure_ascii=False)


def build_and_sign_pack(
    pack_id: str,
    version: int,
    pack_type: str,
    raw_entries: list[dict[str, Any]],
    notes: str = "",
    issued_at: str | None = None,
    publisher_name: str = "BatchGuard Demo Signing Authority (RFC 8032 Ed25519)",
) -> dict[str, Any]:
    priv_key, pub_hex, is_demo = load_signing_key()
    issued_iso = issued_at or (
        datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    )

    entries: list[dict[str, Any]] = []
    for idx, raw in enumerate(raw_entries):
        batch_no = str(raw["batchNo"]).strip().upper()
        norm = normalize_batch(batch_no)
        canon = canonicalize_batch(norm)
        entry: dict[str, Any] = {
            "id": f"{pack_id}-{norm}-{idx}",
            "batchNo": batch_no,
            "normalizedBatch": norm,
            "canonicalBatch": canon,
            "batchHash": sha256_hex(norm),
            "productName": str(raw.get("productName", "Unspecified Medicine")).strip(),
            "manufacturer": str(raw.get("manufacturer", "Unknown Manufacturer")).strip(),
            "mfgDate": str(raw.get("mfgDate", "Not listed")).strip(),
            "expDate": str(raw.get("expDate", "See label")).strip(),
            "category": str(raw.get("category", "NSQ")).strip().upper(),
            "reason": str(raw.get("reason", "Not specified")).strip(),
            "labName": str(raw.get("labName", "State/Central Lab")).strip(),
            "alertMonth": str(raw.get("alertMonth", "CDSCO Alert")).strip(),
            "source": str(raw.get("source", "CDSCO_CENTRAL")).strip(),
            "packVersion": version,
            "verified": True,
        }
        if raw.get("brandName"):
            entry["brandName"] = str(raw["brandName"]).strip()
        if raw.get("salt"):
            entry["salt"] = str(raw["salt"]).strip()
        entries.append(entry)

    bloom = BloomFilter.optimal_for(max(len(entries) * 2, 128), 0.001)
    for e in entries:
        bloom.add(e["normalizedBatch"])
        bloom.add(e["canonicalBatch"])

    unsigned: dict[str, Any] = {
        "packId": pack_id,
        "version": version,
        "packType": pack_type,
        "issuedAt": issued_iso,
        "publisherName": publisher_name + (" [DEV]" if is_demo and "[DEV]" not in publisher_name else ""),
        "publicKeyHex": pub_hex,
        "entries": entries,
        "bloomBase64": bloom.to_base64(),
        "bloomBitSize": bloom.bit_size,
        "bloomHashCount": bloom.hash_count,
    }

    canonical_json = canonical_pack_payload(unsigned)
    digest_hex = sha256_hex(canonical_json)
    sig_hex = priv_key.sign(bytes.fromhex(digest_hex)).hex()

    return {
        **unsigned,
        "sha256Digest": digest_hex,
        "signatureHex": sig_hex,
        "notes": notes,
    }


def verify_signed_pack(
    pack: dict[str, Any], pinned_public_key_hex: str | None = None
) -> dict[str, Any]:
    canonical_json = canonical_pack_payload(pack)
    computed_digest = sha256_hex(canonical_json)
    hash_matches = computed_digest.lower() == str(pack.get("sha256Digest", "")).lower()

    pub_hex = pinned_public_key_hex or pack.get("publicKeyHex", "")
    trusted_publisher = (
        not pinned_public_key_hex
        or str(pack.get("publicKeyHex", "")).lower() == pinned_public_key_hex.lower()
    )

    sig_matches = False
    if hash_matches and len(pub_hex) == 64:
        try:
            pub_key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(pub_hex))
            pub_key.verify(
                bytes.fromhex(pack["signatureHex"]),
                bytes.fromhex(computed_digest),
            )
            sig_matches = True
        except (InvalidSignature, ValueError, KeyError):
            sig_matches = False

    return {
        "valid": hash_matches and sig_matches and trusted_publisher,
        "hashMatches": hash_matches,
        "signatureMatches": sig_matches,
        "trustedPublisher": trusted_publisher,
        "computedDigest": computed_digest,
    }
