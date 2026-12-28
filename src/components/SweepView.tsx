import React, { useState } from 'react';
import {
  ClipboardList,
  Plus,
  Download,
  Printer,
  Trash2,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Flag,
} from 'lucide-react';
import type { ScanResult, SweepItem, SweepSession } from '../types';

interface SweepViewProps {
  sessions: SweepSession[];
  indexVersion: number;
  indexAgeLabel: string;
  onCreateOrUpdateSession: (session: SweepSession) => void;
  onDeleteSession: (id: string) => void;
  onVerifySilent: (raw: string) => ScanResult;
  onBulkReportHits: (items: SweepItem[], districtCode: string) => void;
}

const SAMPLE_SHELF_TEXT = `CHT-50351
CHT-5O35I
LM1888
L09-250X
DMC-260508A
PUNE-2026-K9
CH26T203
SAFE-88412
SPT-41378
MUM-90124`;

export const SweepView: React.FC<SweepViewProps> = ({
  sessions,
  indexVersion,
  indexAgeLabel,
  onCreateOrUpdateSession,
  onDeleteSession,
  onVerifySilent,
  onBulkReportHits,
}) => {
  const [selectedSessionId, setSelectedSessionId] = useState<string>(sessions[0]?.id ?? '');
  const [bulkText, setBulkText] = useState('');
  const [shelfLabel, setShelfLabel] = useState('Aisle A — OTC & Fever');
  const [newShelfName, setNewShelfName] = useState('');
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  const activeSession =
    sessions.find((s) => s.id === selectedSessionId) ?? sessions[0] ?? null;

  const ensureSession = (nameOverride?: string): SweepSession => {
    if (activeSession && !nameOverride) return activeSession;
    const now = new Date().toISOString();
    const fresh: SweepSession = {
      id: `sweep-${Date.now()}`,
      name: nameOverride || shelfLabel || `Shelf Sweep ${new Date().toLocaleDateString()}`,
      createdAt: now,
      updatedAt: now,
      items: [],
    };
    setSelectedSessionId(fresh.id);
    return fresh;
  };

  const handleRunBulkSweep = (textInput?: string) => {
    const source = (textInput ?? bulkText).trim();
    if (!source) return;
    const codes = source
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (codes.length === 0) return;

    const session = ensureSession();
    const newItems: SweepItem[] = codes.map((code) => {
      const result = onVerifySilent(code);
      return {
        ...result,
        shelfLabel: shelfLabel || 'General Shelf',
        quarantined: result.verdict === 'RECALLED',
        reported: false,
      };
    });

    const updated: SweepSession = {
      ...session,
      updatedAt: new Date().toISOString(),
      items: [...newItems, ...session.items],
    };
    onCreateOrUpdateSession(updated);
    setSelectedSessionId(updated.id);
    if (!textInput) setBulkText('');
    setReportMsg(null);
  };

  const handleCreateNewSession = () => {
    const name = newShelfName.trim() || `Shelf ${sessions.length + 1}`;
    const fresh = ensureSession(name);
    onCreateOrUpdateSession(fresh);
    setNewShelfName('');
  };

  const toggleQuarantine = (itemId: string) => {
    if (!activeSession) return;
    const updated: SweepSession = {
      ...activeSession,
      updatedAt: new Date().toISOString(),
      items: activeSession.items.map((it) =>
        it.id === itemId ? { ...it, quarantined: !it.quarantined } : it
      ),
    };
    onCreateOrUpdateSession(updated);
  };

  const handleExportCsv = () => {
    if (!activeSession) return;
    const headers = [
      'Shelf',
      'Scanned Input',
      'Verdict',
      'Matched Batch',
      'Product',
      'Category',
      'Manufacturer',
      'Reason',
      'Quarantined',
      'Index Version',
    ];
    const rows = activeSession.items.map((it) => [
      it.shelfLabel ?? '',
      it.rawInput,
      it.verdict,
      it.match.matchedEntry?.batchNo ?? '',
      it.match.matchedEntry?.productName ?? '',
      it.match.matchedEntry?.category ?? '',
      it.match.matchedEntry?.manufacturer ?? '',
      it.match.matchedEntry?.reason ?? '',
      it.quarantined ? 'YES' : 'NO',
      `v${it.indexVersion}`,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `batchguard-quarantine-${activeSession.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReportAllRecalled = () => {
    if (!activeSession) return;
    const unreported = activeSession.items.filter((it) => it.verdict === 'RECALLED' && !it.reported);
    if (unreported.length === 0) {
      setReportMsg('All recalled strips in this sweep have already been logged.');
      return;
    }
    onBulkReportHits(unreported, 'MH-PUN');
    const updated: SweepSession = {
      ...activeSession,
      updatedAt: new Date().toISOString(),
      items: activeSession.items.map((it) =>
        it.verdict === 'RECALLED' ? { ...it, reported: true } : it
      ),
    };
    onCreateOrUpdateSession(updated);
    setReportMsg(`Logged ${unreported.length} opt-in anonymous hit report(s) locally (zero PII).`);
  };

  const items = activeSession?.items ?? [];
  const recalledItems = items.filter((i) => i.verdict === 'RECALLED');
  const unverifiedItems = items.filter((i) => i.verdict === 'UNVERIFIED');
  const cleanItems = items.filter((i) => i.verdict === 'NO_ACTIVE_RECALL_FOUND');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Shelf Sweep &amp; Quarantine Report
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Scan or paste an entire pharmacy shelf offline. Automatically separates batches into{' '}
            <strong>Quarantine</strong>, <strong>Re-check</strong>, and{' '}
            <strong>No Active Recall Found</strong>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleRunBulkSweep(SAMPLE_SHELF_TEXT)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Load Sample Shelf (10 strips)
          </button>
          {items.length > 0 && (
            <>
              <button
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Sheet
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print-Only Quarantine Report Header */}
      <div className="print-only mb-4 border-b-2 border-slate-900 pb-3">
        <h1 className="text-xl font-bold">BatchGuard — Pharmacy Quarantine Report</h1>
        <p className="text-xs text-slate-600">
          Session: {activeSession?.name ?? 'Untitled'} · Updated{' '}
          {activeSession?.updatedAt
            ? new Date(activeSession.updatedAt).toLocaleString()
            : 'N/A'}{' '}
          · Offline Index v{indexVersion} ({indexAgeLabel})
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Bulk Input & Session Picker */}
        <div className="no-print space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              <ClipboardList className="h-4 w-4" />
              Add Batches to Shelf Sweep
            </h2>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Shelf / Rack Label
                </label>
                <input
                  type="text"
                  value={shelfLabel}
                  onChange={(e) => setShelfLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Paste Batch Codes (one per line or comma-separated)
                </label>
                <textarea
                  rows={5}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={'CHT-50351\nLM1888\nL09-250X\nXYZ-10293'}
                  className="font-mono-code w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs uppercase focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <button
                onClick={() => handleRunBulkSweep()}
                disabled={!bulkText.trim()}
                className="w-full rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
              >
                Check All Batches Offline
              </button>
            </div>
          </div>

          {/* Sessions List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Saved Sweep Sessions ({sessions.length})
            </h2>
            <div className="mb-3 flex gap-1.5">
              <input
                type="text"
                value={newShelfName}
                onChange={(e) => setNewShelfName(e.target.value)}
                placeholder="New session name..."
                className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
              />
              <button
                onClick={handleCreateNewSession}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
            </div>
            <div className="space-y-1.5">
              {sessions.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  No saved sweeps yet. Load the sample shelf to see it in action.
                </p>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                      s.id === activeSession?.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-white'
                    }`}
                  >
                    <button
                      onClick={() => setSelectedSessionId(s.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-bold">{s.name}</p>
                      <p className="text-[10px] opacity-70">
                        {s.items.length} scanned ·{' '}
                        {s.items.filter((i) => i.verdict === 'RECALLED').length} recalled
                      </p>
                    </button>
                    <button
                      onClick={() => onDeleteSession(s.id)}
                      className="rounded p-1 opacity-60 hover:opacity-100"
                      title="Delete session"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Results Breakdown */}
        <div className="space-y-4 lg:col-span-8">
          {/* Summary Counters */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-red-700">
                <AlertOctagon className="h-4 w-4" />
                Quarantine
              </div>
              <p className="font-mono-code mt-1 text-2xl font-extrabold text-red-900">
                {recalledItems.length}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                Re-check
              </div>
              <p className="font-mono-code mt-1 text-2xl font-extrabold text-amber-900">
                {unverifiedItems.length}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                No Alert Found
              </div>
              <p className="font-mono-code mt-1 text-2xl font-extrabold text-emerald-900">
                {cleanItems.length}
              </p>
            </div>
          </div>

          {recalledItems.length > 0 && (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs">
              <p className="font-bold text-red-900">
                {recalledItems.length} recalled strip(s) flagged for quarantine on this shelf.
              </p>
              <button
                onClick={handleReportAllRecalled}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
              >
                <Flag className="h-3.5 w-3.5" />
                Report All Anonymously
              </button>
            </div>
          )}

          {reportMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900">
              {reportMsg}
            </div>
          )}

          {/* Detailed Quarantine Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Batch Code</th>
                    <th className="px-4 py-3">Verdict</th>
                    <th className="px-4 py-3">Product / Match Note</th>
                    <th className="px-4 py-3">Speed</th>
                    <th className="no-print px-4 py-3 text-right">Quarantine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">
                        Paste batch codes on the left or click{' '}
                        <strong className="text-slate-700">Load Sample Shelf (10 strips)</strong>{' '}
                        to run an offline sweep.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr
                        key={item.id}
                        className={item.verdict === 'RECALLED' ? 'bg-red-50/35' : ''}
                      >
                        <td className="px-4 py-3">
                          <span className="font-mono-code font-bold text-slate-900">
                            {item.rawInput}
                          </span>
                          <p className="text-[10px] text-slate-400">{item.shelfLabel}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.verdict === 'RECALLED'
                                ? 'bg-red-100 text-red-800'
                                : item.verdict === 'UNVERIFIED'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-900'
                            }`}
                          >
                            {item.verdict === 'RECALLED'
                              ? item.match.matchedEntry?.category ?? 'RECALLED'
                              : item.verdict === 'UNVERIFIED'
                              ? 'UNVERIFIED'
                              : 'NO RECALL'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.match.matchedEntry ? (
                            <div>
                              <p className="font-semibold text-slate-900">
                                {item.match.matchedEntry.productName}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {item.match.type === 'lookalike'
                                  ? `Look-alike matched → ${item.match.matchedEntry.batchNo}`
                                  : `Exact batch ${item.match.matchedEntry.batchNo}`}{' '}
                                · {item.match.matchedEntry.labName}
                              </p>
                            </div>
                          ) : item.match.type === 'near_match' ? (
                            <p className="text-amber-900">
                              1 char from{' '}
                              <span className="font-mono-code font-bold">
                                {item.match.candidates?.[0]?.entry.batchNo}
                              </span>{' '}
                              — verify strip
                            </p>
                          ) : (
                            <p className="text-slate-500">
                              Not in index v{item.indexVersion} ({item.indexAgeLabel})
                            </p>
                          )}
                        </td>
                        <td className="font-mono-code px-4 py-3 text-[11px] text-slate-500">
                          {item.latencyMs.toFixed(2)} ms
                        </td>
                        <td className="no-print px-4 py-3 text-right">
                          <input
                            type="checkbox"
                            checked={item.quarantined}
                            onChange={() => toggleQuarantine(item.id)}
                            className="h-4 w-4 rounded border-slate-300 text-red-700 focus:ring-red-600"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
