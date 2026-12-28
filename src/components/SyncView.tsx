import React, { useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  Upload,
  RefreshCw,
  Search,
  KeyRound,
  Cpu,
  AlertTriangle,
  CheckCircle2,
  Database,
  RotateCcw,
} from 'lucide-react';
import type { RecallEntry, SignedIndexPack } from '../types';
import { shortFingerprint, verifySignedPack, type PackVerificationResult } from '../lib/crypto';
import { DEMO_DELTA_ENTRIES } from '../data/seedData';
import { buildAndSignPack } from '../lib/crypto';
import { formatIndexAge } from '../lib/matcher';

interface SyncViewProps {
  packs: SignedIndexPack[];
  entries: RecallEntry[];
  bloomByteSize: number;
  bloomFpr: number;
  pinnedPublicKeyHex: string;
  onApplyPack: (pack: SignedIndexPack) => Promise<{ ok: boolean; message: string }>;
  onResetDemoData: () => Promise<void>;
}

export const SyncView: React.FC<SyncViewProps> = ({
  packs,
  entries,
  bloomByteSize,
  bloomFpr,
  pinnedPublicKeyHex,
  onApplyPack,
  onResetDemoData,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'NSQ' | 'SPURIOUS'>('ALL');
  const [syncStatus, setSyncStatus] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [tamperReport, setTamperReport] = useState<PackVerificationResult | null>(null);
  const [applyingDelta, setApplyingDelta] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const latestPack = packs[packs.length - 1];
  const hasDemoDelta = packs.some((p) => p.packId === 'delta-demo-v2');

  const handleApplyDemoDelta = async () => {
    setApplyingDelta(true);
    setTamperReport(null);
    try {
      // First attempt to fetch the real Python-signed static delta pack over HTTP (CDN / GitHub Actions artifact)
      let pack: SignedIndexPack | null = null;
      let sourceLabel = 'CDN / Static Signed Feed';
      try {
        const resp = await fetch('/data/delta-pack-v2.json', { cache: 'no-store' });
        if (resp.ok) {
          pack = (await resp.json()) as SignedIndexPack;
          sourceLabel = 'Python-signed /data/delta-pack-v2.json';
        }
      } catch {
        // Offline fallback below
      }

      if (!pack) {
        const nextVersion = Math.max(2, (latestPack?.version ?? 1) + 1);
        pack = await buildAndSignPack({
          packId: 'delta-demo-v2',
          version: nextVersion,
          packType: 'DELTA',
          notes: 'Demo incremental delta pack (3 sample entries) signed locally while offline.',
          rawEntries: DEMO_DELTA_ENTRIES,
        });
        sourceLabel = 'Local Offline Demo Signer';
      }

      const res = await onApplyPack(pack);
      setSyncStatus({
        kind: res.ok ? 'success' : 'error',
        text: `${res.message} [Source: ${sourceLabel}]`,
      });
    } catch (err) {
      setSyncStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to apply delta pack.',
      });
    } finally {
      setApplyingDelta(false);
    }
  };

  const handleTamperSimulation = async () => {
    setSyncStatus(null);
    const pack = await buildAndSignPack({
      packId: 'tampered-test-pack',
      version: 99,
      packType: 'DELTA',
      notes: 'Simulated MITM/corrupted delta pack',
      rawEntries: [DEMO_DELTA_ENTRIES[0]],
    });
    // Attacker secretly alters a batch number in transit without possessing the Ed25519 private key
    const forgedPack: SignedIndexPack = {
      ...pack,
      entries: pack.entries.map((e, i) =>
        i === 0 ? { ...e, batchNo: 'FORGED-99999', normalizedBatch: 'FORGED99999' } : e
      ),
    };
    const verification = await verifySignedPack(forgedPack, pinnedPublicKeyHex);
    setTamperReport(verification);
  };

  const handleExportPack = () => {
    if (!latestPack) return;
    const blob = new Blob([JSON.stringify(latestPack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${latestPack.packId}-v${latestPack.version}.batchguard.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSyncStatus({
      kind: 'info',
      text: `Exported signed pack (${(blob.size / 1024).toFixed(1)} KB) for offline phone-to-phone sharing.`,
    });
  };

  const handleImportPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SignedIndexPack;
      const res = await onApplyPack(parsed);
      setSyncStatus({ kind: res.ok ? 'success' : 'error', text: res.message });
    } catch {
      setSyncStatus({
        kind: 'error',
        text: 'Invalid pack file. Expected a valid .batchguard.json signed index pack.',
      });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const filteredEntries = entries.filter((e) => {
    const matchesCat = categoryFilter === 'ALL' || e.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      e.batchNo.toLowerCase().includes(q) ||
      e.productName.toLowerCase().includes(q) ||
      e.manufacturer.toLowerCase().includes(q) ||
      e.labName.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Signed Index &amp; Delta Sync Center
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Every recall pack is verified offline using <strong>SHA-256</strong> and{' '}
            <strong>RFC 8032 Ed25519</strong> signatures before entering the device Bloom filter.
          </p>
        </div>
        <button
          onClick={onResetDemoData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Local DB
        </button>
      </div>

      {/* Crypto & Index Telemetry Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            <ShieldCheck className="h-4 w-4" />
            Trust Status
          </div>
          <p className="mt-2 text-lg font-extrabold text-emerald-950">Ed25519 Verified</p>
          <p className="font-mono-code mt-0.5 text-[11px] text-emerald-800/80">
            {shortFingerprint(pinnedPublicKeyHex)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Database className="h-4 w-4 text-slate-400" />
            Local Index Size
          </div>
          <p className="font-mono-code mt-2 text-lg font-extrabold text-slate-900">
            {entries.length} batches
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {packs.length} signed pack(s) · v{latestPack?.version ?? 1}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Cpu className="h-4 w-4 text-slate-400" />
            Bloom Prefilter
          </div>
          <p className="font-mono-code mt-2 text-lg font-extrabold text-slate-900">
            {(bloomByteSize / 1024).toFixed(2)} KB
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Est. FPR: {(bloomFpr * 100).toFixed(4)}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <KeyRound className="h-4 w-4 text-slate-400" />
            Index Freshness
          </div>
          <p className="mt-2 text-lg font-extrabold text-slate-900">
            {latestPack ? formatIndexAge(latestPack.issuedAt) : 'Not synced'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {latestPack ? new Date(latestPack.issuedAt).toLocaleString() : '—'}
          </p>
        </div>
      </div>

      {/* Actions Panel: Delta Sync, Nearby Share & Tamper Test */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-extrabold text-slate-900">1. Tiny Delta Sync</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Applies an Ed25519-signed incremental update pack (3 demo entries including{' '}
            <span className="font-mono-code font-semibold text-slate-700">AZM-260914</span>) without
            re-downloading the base index.
          </p>
          <button
            onClick={handleApplyDemoDelta}
            disabled={applyingDelta || hasDemoDelta}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${applyingDelta ? 'animate-spin' : ''}`} />
            {hasDemoDelta ? 'Delta Pack v2 Already Applied' : 'Fetch & Verify Delta Pack'}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-extrabold text-slate-900">2. Nearby Share (Offline File)</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Export a signed <span className="font-mono-code">.batchguard.json</span> pack to share
            phone-to-phone via Bluetooth/Quick Share, or import one offline.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportPack}
            className="hidden"
          />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={handleExportPack}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
          <h2 className="text-sm font-extrabold text-amber-950">3. Tamper Defense Test</h2>
          <p className="mt-1 text-xs leading-relaxed text-amber-900/80">
            Simulates a man-in-the-middle modifying 1 batch number in transit without the private
            key. Watch Ed25519 reject it offline.
          </p>
          <button
            onClick={handleTamperSimulation}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 py-2.5 text-xs font-bold text-white transition hover:bg-amber-700"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Simulate 1-Byte Tamper Attack
          </button>
        </div>
      </div>

      {/* Sync Status Banner */}
      {syncStatus && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            syncStatus.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : syncStatus.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          {syncStatus.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          ) : syncStatus.kind === 'error' ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <Database className="h-4 w-4 shrink-0 text-slate-500" />
          )}
          <span>{syncStatus.text}</span>
        </div>
      )}

      {/* Tamper Verification Result */}
      {tamperReport && (
        <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-red-900">{tamperReport.reason}</p>
              <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-mono-code">
                <span>SHA-256 Match: {tamperReport.hashMatches ? 'YES' : 'NO (TAMPERED)'}</span>
                <span>Ed25519 Sig Valid: {tamperReport.signatureMatches ? 'YES' : 'NO (BLOCKED)'}</span>
                <span>Trusted Key: {tamperReport.trustedPublisher ? 'YES' : 'NO'}</span>
              </div>
              <p className="text-[11px] text-red-800/80">
                Your local offline index was protected and remains completely unchanged.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Active Pack Chain */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Verified Pack Chain on Device
        </h2>
        <div className="space-y-2">
          {packs.map((pack) => (
            <div
              key={pack.packId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {pack.packType}
                  </span>
                  <span className="font-mono-code font-bold text-slate-900">{pack.packId}</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    v{pack.version} · {pack.entries.length} entries
                  </span>
                </div>
                {pack.notes && <p className="mt-1 text-[11px] text-slate-500">{pack.notes}</p>}
              </div>
              <div className="text-right font-mono-code text-[10px] text-slate-500">
                <p>SHA256: {shortFingerprint(pack.sha256Digest)}</p>
                <p>SIG: {shortFingerprint(pack.signatureHex)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Offline Recall Index Directory */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Offline Recall Directory ({filteredEntries.length} / {entries.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Published CDSCO July 2026 NSQ &amp; Spurious records (plus any applied delta packs).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter batch, drug, lab..."
                className="rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
              {(['ALL', 'NSQ', 'SPURIOUS'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md px-2.5 py-1 transition ${
                    categoryFilter === cat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Batch No</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Product &amp; Manufacturer</th>
                <th className="px-4 py-3">Failure Reason</th>
                <th className="px-4 py-3">Lab / Period</th>
                <th className="px-4 py-3">SHA-256 Key</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <span className="font-mono-code font-bold text-slate-900">{entry.batchNo}</span>
                    <p className="font-mono-code text-[10px] text-slate-400">
                      canon: {entry.canonicalBatch}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        entry.category === 'SPURIOUS'
                          ? 'bg-red-700 text-white'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {entry.category}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{entry.productName}</p>
                    <p className="text-[11px] text-slate-500">{entry.manufacturer}</p>
                  </td>
                  <td className="max-w-xs px-4 py-3 text-[11px] text-slate-700">{entry.reason}</td>
                  <td className="px-4 py-3 text-[11px] text-slate-600">
                    <p className="font-medium">{entry.labName}</p>
                    <p className="text-[10px] text-slate-400">{entry.alertMonth}</p>
                  </td>
                  <td className="font-mono-code px-4 py-3 text-[10px] text-slate-400">
                    {entry.batchHash.slice(0, 12)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
