import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Volume2,
  VolumeX,
  Flag,
  Clock,
  ShieldCheck,
  Zap,
  Sparkles,
  FileWarning,
  Building2,
  FlaskConical,
  Calendar,
} from 'lucide-react';
import type { LanguageCode, ScanResult } from '../types';
import { VOICE_PACKS } from '../lib/i18n';
import { speakVerdict, stopSpeaking } from '../lib/audio';

interface VerdictCardProps {
  result: ScanResult;
  language: LanguageCode;
  onReportHit: (result: ScanResult, districtCode: string) => void;
  alreadyReported?: boolean;
}

const DISTRICT_OPTIONS = [
  { code: 'MH-PUN', label: 'Pune, MH' },
  { code: 'MH-MUM', label: 'Mumbai, MH' },
  { code: 'MH-NGP', label: 'Nagpur, MH' },
  { code: 'DL-NCR', label: 'Delhi NCR' },
  { code: 'KA-BLR', label: 'Bengaluru, KA' },
  { code: 'GJ-AMD', label: 'Ahmedabad, GJ' },
  { code: 'UP-LKO', label: 'Lucknow, UP' },
  { code: 'WB-CCU', label: 'Kolkata, WB' },
];

export const VerdictCard: React.FC<VerdictCardProps> = ({
  result,
  language,
  onReportHit,
  alreadyReported = false,
}) => {
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [showReportForm, setShowReportForm] = useState(false);
  const [districtCode, setDistrictCode] = useState('MH-PUN');
  const [reportedLocal, setReportedLocal] = useState(alreadyReported);

  const pack = VOICE_PACKS[language];
  const entry = result.match.matchedEntry;
  const isRecalled = result.verdict === 'RECALLED';
  const isUnverified = result.verdict === 'UNVERIFIED';

  const theme = isRecalled
    ? {
        wrapper: 'border-red-300 bg-white ring-2 ring-red-100',
        banner: 'bg-red-700 text-white',
        badge: 'bg-red-100 text-red-800 border-red-200',
        actionBox: 'bg-red-50 border-red-200 text-red-900',
        icon: AlertOctagon,
        title: pack.verdictTitle.RECALLED,
        actionText: pack.verdictAction.RECALLED,
      }
    : isUnverified
    ? {
        wrapper: 'border-amber-300 bg-white ring-2 ring-amber-100',
        banner: 'bg-amber-600 text-white',
        badge: 'bg-amber-100 text-amber-900 border-amber-200',
        actionBox: 'bg-amber-50 border-amber-200 text-amber-900',
        icon: AlertTriangle,
        title: pack.verdictTitle.UNVERIFIED,
        actionText: pack.verdictAction.UNVERIFIED,
      }
    : {
        wrapper: 'border-emerald-300 bg-white ring-2 ring-emerald-100',
        banner: 'bg-emerald-700 text-white',
        badge: 'bg-emerald-100 text-emerald-900 border-emerald-200',
        actionBox: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
        icon: CheckCircle2,
        title: pack.verdictTitle.NO_ACTIVE_RECALL_FOUND,
        actionText: pack.verdictAction.NO_ACTIVE_RECALL_FOUND,
      };

  const Icon = theme.icon;

  const handleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      setVoiceNote(null);
      return;
    }
    const res = speakVerdict(
      result.verdict,
      language,
      entry?.batchNo ?? result.rawInput,
      entry?.productName,
      result.indexAgeLabel
    );
    setSpeaking(res.spoke);
    setVoiceNote(res.message);
    if (res.spoke) {
      setTimeout(() => setSpeaking(false), 6500);
    }
  };

  const handleConfirmReport = () => {
    onReportHit(result, districtCode);
    setReportedLocal(true);
    setShowReportForm(false);
  };

  return (
    <div className={`animate-verdict overflow-hidden rounded-2xl border shadow-sm ${theme.wrapper}`}>
      {/* Unmistakable Top Verdict Banner */}
      <div className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${theme.banner}`}>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs">
            <Icon className="h-6 w-6 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight sm:text-xl">
                {theme.title}
              </span>
              {entry?.category === 'SPURIOUS' && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-800">
                  SPURIOUS ALERT
                </span>
              )}
              {entry?.category === 'NSQ' && (
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  NSQ
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs font-medium text-white/90">
              {result.headline} · Checked in{' '}
              <span className="font-mono-code font-bold">{result.latencyMs.toFixed(3)} ms</span>{' '}
              (offline)
            </p>
          </div>
        </div>

        {/* Voice Button */}
        <button
          onClick={handleSpeak}
          className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
        >
          {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{speaking ? 'Stop Voice' : `Speak (${pack.nativeLabel})`}</span>
        </button>
      </div>

      {/* Body */}
      <div className="space-y-4 p-5">
        {voiceNote && (
          <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-medium text-slate-600">
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>{voiceNote}</span>
          </div>
        )}

        {/* Scanned Input vs Canonical Key */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Scanned Input
            </span>
            <p className="font-mono-code text-sm font-bold text-slate-900">{result.rawInput}</p>
          </div>
          <div className="hidden h-7 w-px bg-slate-200 sm:block" />
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Canonical OCR Key
            </span>
            <p className="font-mono-code text-sm font-semibold text-slate-700">
              {result.canonicalInput}
            </p>
          </div>
          {result.parsedExpiry && (
            <>
              <div className="hidden h-7 w-px bg-slate-200 sm:block" />
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Parsed Expiry
                </span>
                <p className="font-mono-code text-sm font-semibold text-slate-700">
                  {result.parsedExpiry}
                </p>
              </div>
            </>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <span className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Via {result.method}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
                result.bloomHit
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <Zap className="h-3 w-3" />
              Bloom: {result.bloomHit ? 'HIT → VERIFIED' : 'MISS (O(1))'}
            </span>
          </div>
        </div>

        {/* Look-alike OCR Slip Callout */}
        {result.match.type === 'lookalike' && result.match.substitutions && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">Look-alike OCR Slip Caught Automatically</p>
              <p className="mt-0.5 text-amber-900/90">
                Resolved character confusion ({result.match.substitutions.join(', ')}) to match
                recalled batch{' '}
                <span className="font-mono-code font-bold">{entry?.batchNo}</span>. Always compare
                physically against the foil strip.
              </p>
            </div>
          </div>
        )}

        {/* Recalled Drug Details */}
        {entry && (
          <div className="rounded-xl border border-red-200/80 bg-red-50/40 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-red-700">
                  Flagged Medicine · {entry.alertMonth}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-slate-900">{entry.productName}</h3>
                {entry.brandName && (
                  <p className="text-xs font-medium text-slate-600">Brand: {entry.brandName}</p>
                )}
              </div>
              <span className="rounded-lg border border-red-200 bg-white px-2.5 py-1 font-mono-code text-sm font-bold text-red-800">
                Batch: {entry.batchNo}
              </span>
            </div>

            <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div className="flex items-start gap-2 rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Manufacturer
                  </span>
                  <p className="font-medium text-slate-800">{entry.manufacturer}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400">Mfg / Exp</span>
                  <p className="font-medium text-slate-800">
                    {entry.mfgDate} · {entry.expDate}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70 sm:col-span-2 lg:col-span-1">
                <FlaskConical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Reporting Lab
                  </span>
                  <p className="font-medium text-slate-800">{entry.labName}</p>
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-red-200 bg-white px-3 py-2.5 text-xs">
              <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <span className="font-bold text-red-800">Reason for Failure: </span>
                <span className="text-slate-800">{entry.reason}</span>
              </div>
            </div>
          </div>
        )}

        {/* Near-Match Candidates (for UNVERIFIED) */}
        {result.match.type === 'near_match' && result.match.candidates && (
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Closest Recalled Batch(es) — Edit Distance 1
            </p>
            {result.match.candidates.map((cand) => (
              <div
                key={cand.entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2.5 text-xs ring-1 ring-amber-200"
              >
                <div>
                  <span className="font-mono-code font-bold text-red-700">
                    {cand.entry.batchNo}
                  </span>{' '}
                  <span className="font-medium text-slate-800">— {cand.entry.productName}</span>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {cand.entry.manufacturer} · {cand.entry.alertMonth}
                  </p>
                </div>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  1 char diff
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Action Instruction Box (Localized) */}
        <div className={`rounded-xl border px-4 py-3.5 ${theme.actionBox}`}>
          <p className="text-xs font-extrabold uppercase tracking-wider opacity-75">
            Next Step ({pack.languageName})
          </p>
          <p className="mt-1 text-sm font-semibold leading-relaxed">{theme.actionText}</p>
        </div>

        {/* Footer: Freshness, Honest Disclaimer & One-Tap Hit Report */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              Index v{result.indexVersion} · <strong className="text-slate-700">{result.indexAgeLabel}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck
                className={`h-3.5 w-3.5 ${
                  result.signatureVerified ? 'text-emerald-600' : 'text-red-600'
                }`}
              />
              {result.signatureVerified ? 'Ed25519 Signed' : 'Signature Unverified'}
            </span>
            <span className="hidden italic text-slate-400 sm:inline">{pack.disclaimer}</span>
          </div>

          {isRecalled && (
            <div>
              {reportedLocal ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Anonymous Hit Logged
                </span>
              ) : (
                <button
                  onClick={() => setShowReportForm((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-red-800"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Report Anonymous Hit
                </button>
              )}
            </div>
          )}
        </div>

        {/* Opt-in Anonymous Hit Report Form */}
        {showReportForm && !reportedLocal && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-900">
              Opt-in Anonymous Hit Report (Zero Patient / Pharmacy PII)
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Shares only the recalled batch code, timestamp, and coarse district code so drug
              inspectors can spot where recalled stock sits.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                value={districtCode}
                onChange={(e) => setDistrictCode(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-500 focus:outline-none"
              >
                {DISTRICT_OPTIONS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label} ({d.code})
                  </option>
                ))}
              </select>
              <button
                onClick={handleConfirmReport}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                Confirm & Log Locally
              </button>
              <button
                onClick={() => setShowReportForm(false)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
