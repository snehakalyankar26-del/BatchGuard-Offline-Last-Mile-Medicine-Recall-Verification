/**
 * Deterministic Bloom Filter using double hashing (FNV-1a 32-bit + djb2/Murmur mix)
 * Serializes compactly to Base64 for offline delta packs and IndexedDB persistence.
 */

export class BloomFilter {
  public readonly bitSize: number;
  public readonly hashCount: number;
  private readonly bytes: Uint8Array;

  constructor(bitSize = 1024 * 16, hashCount = 7, existingBytes?: Uint8Array) {
    this.bitSize = bitSize;
    this.hashCount = hashCount;
    const byteLength = Math.ceil(bitSize / 8);
    this.bytes = existingBytes && existingBytes.length === byteLength
      ? existingBytes
      : new Uint8Array(byteLength);
  }

  /**
   * Computes optimal Bloom filter parameters for expected item count & target FPR.
   */
  static optimalFor(expectedItems: number, falsePositiveRate = 0.001): BloomFilter {
    const n = Math.max(expectedItems, 64);
    const ln2 = Math.LN2;
    const m = Math.ceil((-n * Math.log(falsePositiveRate)) / (ln2 * ln2));
    const roundedBits = Math.ceil(m / 8) * 8;
    const k = Math.max(3, Math.min(12, Math.round((roundedBits / n) * ln2)));
    return new BloomFilter(roundedBits, k);
  }

  private hashPair(value: string): [number, number] {
    // Hash 1: FNV-1a 32-bit
    let h1 = 0x811c9dc5;
    for (let i = 0; i < value.length; i++) {
      h1 ^= value.charCodeAt(i);
      h1 = Math.imul(h1, 0x01000193);
    }

    // Hash 2: Murmur-inspired avalanche hash
    let h2 = 0x9e3779b9;
    for (let i = value.length - 1; i >= 0; i--) {
      h2 ^= value.charCodeAt(i) + ((h2 << 6) >>> 0) + (h2 >>> 2);
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    h2 ^= h2 >>> 13;
    h2 = Math.imul(h2, 0xc2b2ae35);
    h2 ^= h2 >>> 16;

    return [h1 >>> 0, (h2 >>> 0) | 1]; // Ensure odd stride for full cycle
  }

  add(value: string): void {
    const [h1, h2] = this.hashPair(value);
    for (let i = 0; i < this.hashCount; i++) {
      const bit = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitSize;
      this.bytes[bit >>> 3] |= 1 << (bit & 7);
    }
  }

  mightContain(value: string): boolean {
    const [h1, h2] = this.hashPair(value);
    for (let i = 0; i < this.hashCount; i++) {
      const bit = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitSize;
      if ((this.bytes[bit >>> 3] & (1 << (bit & 7))) === 0) {
        return false;
      }
    }
    return true;
  }

  get byteLength(): number {
    return this.bytes.length;
  }

  getSetBitRatio(): number {
    let setBits = 0;
    for (let i = 0; i < this.bytes.length; i++) {
      let b = this.bytes[i];
      while (b) {
        setBits += b & 1;
        b >>>= 1;
      }
    }
    return setBits / this.bitSize;
  }

  estimatedFpr(itemCount: number): number {
    const exponent = (-this.hashCount * Math.max(itemCount, 1)) / this.bitSize;
    return Math.pow(1 - Math.exp(exponent), this.hashCount);
  }

  toBase64(): string {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < this.bytes.length; i += chunk) {
      binary += String.fromCharCode(...this.bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  static fromBase64(base64: string, bitSize: number, hashCount: number): BloomFilter {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new BloomFilter(bitSize, hashCount, bytes);
  }
}
