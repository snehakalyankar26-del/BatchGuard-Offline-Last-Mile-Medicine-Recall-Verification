import React, { useState } from 'react';
import {
  FileText,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  KeyRound,
  Send,
  Sparkles,
} from 'lucide-react';
import type { PipelineRow, SignedIndexPack } from '../types';
import { SAMPLE_MESSY_INGEST_TEXT } from '../data/seedData';
import { parseRawAlertTable } from '../lib/pipeline';
import { buildAndSignPack, shortFingerprint } from '../lib/crypto';

interface PipelineViewProps {
  nextVersion: number;
  onPublishPack: (pack: SignedIndexPack) => Promise<{ ok: boolean; message: string }>;
  onJumpToScanner: (batchNo: string) => void;
}

export const PipelineView: React.FC<PipelineViewProps> = ({
  nextVersion,
  onPublishPack,
  onJumpToScanner,
}) => {
  const [rawText, setRawText] = useState(SAMPLE_MESSY_INGEST_TEXT);
  const [rows, setRows] = useState<PipelineRow[]>([]);
  const [publishedPack, setPublishedPack] = useState<SignedIndexPack | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleParse = () => {
    const parsed = parseRawAlertTable(rawText);
    setRows(parsed);
    setPublishedPack(null);
    setStatusMsg(
      `Parsed ${parsed.length} row(s). ${
        parsed.filter((r) => r.anomalies.length > 0).length
      } row(s) flagged for human review before signing.`
    );
  };

  const setRowStatus = (rowId: string, status: PipelineRow['status']) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, status } : r)));
  };

  const updateRowBatch = (rowId: string, value: string) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, batchNo: value.toUpperCase() } : r))
    );
  };

  const approvedRows = rows.filter((r) => r.status === 'approved');

  const handleSignAndPublish = async () => {
    if (approvedRows.length === 0) return;
    setPublishing(true);
    try {
      const pack = await buildAndSignPack({
        packId: `pipeline-delta-${Date.now()}`,
        version: nextVersion,
        packType: 'DELTA',
        notes: `Human-reviewed ingestion pipeline pack (${approvedRows.length} entries)`,
        rawEntries: approvedRows.map((r) => ({
          batchNo: r.batchNo,
          productName: r.productName,
          manufacturer: r.manufacturer,
          mfgDate: r.mfgDate,
          expDate: r.expDate,
          category: r.category,
          reason: r.reason,
          labName: r.labName,
          alertMonth: 'Pipeline Published (Demo)',
          source: 'PIPELINE_LOCAL',
        })),
      });
      const res = await onPublishPack(pack);
      if (res.ok) {
        setPublishedPack(pack);
        setStatusMsg(
          `Signed & published delta pack v${pack.version} with ${pack.entries.length} batch(es). Ready to scan offline immediately!`
        );
      } else {
        setStatusMsg(res.message);
      }
    } finally {
      setPublishing(false);
    }
  };

  const steps = [
    { num: '1', label: 'Raw CDSCO Table', active: true },
    { num: '2', label: 'Parse & Normalize', active: rows.length > 0 },
    { num: '3', label: 'Human Review', active: rows.length > 0 },
    { num: '4', label: 'Ed25519 Sign & Push', active: Boolean(publishedPack) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
          Ingestion, Review &amp; Signing Pipeline
        </h1>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">
          Interactive mirror of BatchGuard’s daily cloud pipeline: messy regulator tables are
          normalized, anomalies are flagged for human review, and only approved rows are signed with{' '}
          <strong>Ed25519</strong> and pushed to the offline device index.
        </p>
      </div>

      {/* Pipeline Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s) => (
          <div
            key={s.num}
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
              s.active
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-400'
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                s.active ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {s.num}
            </span>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {/* Step 1: Raw Table Input */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-extrabold text-slate-900">
              Paste Messy CDSCO / State FDA Alert Rows (Pipe, CSV, or Tab)
            </h2>
          </div>
          <button
            onClick={() => setRawText(SAMPLE_MESSY_INGEST_TEXT)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
          >
            <Sparkles className="h-3 w-3" />
            Restore Messy Sample
          </button>
        </div>

        <textarea
          rows={5}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          className="font-mono-code w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            Notice the sample intentionally includes lowercase letters, <span className="font-mono-code">O/0</span>{' '}
            ambiguity, missing expiry, and an incomplete row (<span className="font-mono-code">BAD</span>).
          </p>
          <button
            onClick={handleParse}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            <span>Parse &amp; Flag Anomalies</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          {statusMsg}
        </div>
      )}

      {/* Step 2 & 3: Human Review Queue */}
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Human Review Queue ({approvedRows.length} / {rows.length} approved)
              </h2>
              <p className="text-[11px] text-slate-500">
                Edit batch strings if OCR/PDF misread a digit, then approve or reject before signing.
              </p>
            </div>
            <button
              onClick={handleSignAndPublish}
              disabled={publishing || approvedRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {publishing
                ? 'Signing...'
                : `Sign (Ed25519) & Publish ${approvedRows.length} Row(s)`}
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {rows.map((row) => (
              <div
                key={row.rowId}
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between ${
                  row.status === 'rejected'
                    ? 'bg-slate-50 opacity-55'
                    : row.anomalies.length > 0
                    ? 'bg-amber-50/35'
                    : 'bg-white'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={row.batchNo}
                      onChange={(e) => updateRowBatch(row.rowId, e.target.value)}
                      className="font-mono-code w-36 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        row.category === 'SPURIOUS'
                          ? 'bg-red-700 text-white'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {row.category}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{row.productName}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {row.manufacturer} · Mfg: {row.mfgDate} · Exp: {row.expDate} · {row.labName}
                  </p>
                  <p className="text-[11px] text-slate-700">Reason: {row.reason}</p>

                  {row.anomalies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {row.anomalies.map((a, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-100/80 px-2 py-0.5 text-[10px] font-bold text-amber-900"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          {a}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => setRowStatus(row.rowId, 'approved')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      row.status === 'approved'
                        ? 'bg-emerald-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    onClick={() => setRowStatus(row.rowId, 'rejected')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      row.status === 'rejected'
                        ? 'bg-slate-800 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-red-50'
                    }`}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Published Confirmation */}
      {publishedPack && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-extrabold text-emerald-950">
                Pack v{publishedPack.version} Signed &amp; Live in Offline Index
              </p>
              <p className="font-mono-code mt-1 text-[11px] text-emerald-800">
                SHA-256: {shortFingerprint(publishedPack.sha256Digest)} · Ed25519 Sig:{' '}
                {shortFingerprint(publishedPack.signatureHex)}
              </p>
            </div>
            <button
              onClick={() => onJumpToScanner(publishedPack.entries[0]?.batchNo ?? '')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Send className="h-3.5 w-3.5" />
              Scan {publishedPack.entries[0]?.batchNo} Now
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
