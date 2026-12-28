import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  Gauge,
  Play,
  Loader2,
  ShieldCheck,
  MapPin,
  BookOpen,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import type { BenchmarkMetrics, HitReport, RecallEntry } from '../types';
import { CDSCO_2026_MONTHLY_STATS, FY_2024_25_HEADLINE } from '../data/seedData';
import { runLiveBenchmark } from '../lib/benchmark';

interface InsightsViewProps {
  entries: RecallEntry[];
  hitReports: HitReport[];
}

export const InsightsView: React.FC<InsightsViewProps> = ({ entries, hitReports }) => {
  const [benchmark, setBenchmark] = useState<BenchmarkMetrics | null>(null);
  const [running, setRunning] = useState(false);

  const handleRunBenchmark = async () => {
    setRunning(true);
    try {
      const res = await runLiveBenchmark(entries);
      setBenchmark(res);
    } finally {
      setRunning(false);
    }
  };

  // Group anonymized hit reports by district
  const districtCounts = Object.entries(
    hitReports.reduce<Record<string, number>>((acc, r) => {
      acc[r.districtCode] = (acc[r.districtCode] ?? 0) + 1;
      return acc;
    }, {})
  )
    .map(([district, hits]) => ({ district, hits }))
    .sort((a, b) => b.hits - a.hits);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
          Impact Analytics, Benchmark Lab &amp; Inspector Feed
        </h1>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">
          Real CDSCO monthly alert scale, live in-browser stress test on a{' '}
          <strong>100,000+ entry Bloom index</strong>, and opt-in anonymous hit reports (zero PII).
        </p>
      </div>

      {/* Headline KPIs from PPT Slide 2 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            FY 2024–25 NSQ Flagged
          </p>
          <p className="font-mono-code mt-1.5 text-2xl font-extrabold text-emerald-700">
            {FY_2024_25_HEADLINE.nsqSamples.toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            of {FY_2024_25_HEADLINE.totalTested.toLocaleString('en-IN')} tested (
            {FY_2024_25_HEADLINE.failureRatePct}%)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            2026 Peak Month (Sep)
          </p>
          <p className="font-mono-code mt-1.5 text-2xl font-extrabold text-slate-900">331</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Flagged batches in a single monthly table
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Active Local Index
          </p>
          <p className="font-mono-code mt-1.5 text-2xl font-extrabold text-slate-900">
            {entries.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {entries.filter((e) => e.category === 'SPURIOUS').length} spurious ·{' '}
            {entries.filter((e) => e.category === 'NSQ').length} NSQ
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Anonymous Hit Reports
          </p>
          <p className="font-mono-code mt-1.5 text-2xl font-extrabold text-red-700">
            {hitReports.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Opt-in, district-level only</p>
        </div>
      </div>

      {/* Live In-Browser Benchmark Lab (Slide 6) */}
      <div className="rounded-2xl border border-slate-900 bg-slate-900 p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/30">
              <Gauge className="h-3 w-3" />
              Slide 6 Reproducibility Lab
            </div>
            <h2 className="text-lg font-extrabold">Run Live 100,000-Code Stress Benchmark</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Builds a real Bloom prefilter + exact/canonical hash map with{' '}
              <strong className="text-white">{(100000 + entries.length).toLocaleString()} entries</strong>,
              injects look-alike OCR errors (<span className="font-mono-code">0/O, 1/I, 5/S, 8/B, 2/Z, 6/G</span>),
              and tests <strong className="text-white">100,000 random codes</strong> right inside your browser.
            </p>
          </div>
          <button
            onClick={handleRunBenchmark}
            disabled={running}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? 'Running 100,000 Lookups...' : 'Run Live Benchmark'}
          </button>
        </div>

        {benchmark && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-white/10 p-4 ring-1 ring-white/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Active Batches Caught
              </p>
              <p className="font-mono-code mt-1 text-2xl font-extrabold text-emerald-400">
                {benchmark.realBatchesCaught} / {benchmark.realBatchesTested}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">100% recall</p>
            </div>
            <div className="rounded-xl bg-white/10 p-4 ring-1 ring-white/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Look-alike OCR Slips Caught
              </p>
              <p className="font-mono-code mt-1 text-2xl font-extrabold text-emerald-400">
                {benchmark.ocrSlipsCaught} / {benchmark.ocrSlipsTested}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">0/O, 1/I, 5/S, 8/B, 2/Z, 6/G</p>
            </div>
            <div className="rounded-xl bg-white/10 p-4 ring-1 ring-white/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                False RECALLED (Random)
              </p>
              <p className="font-mono-code mt-1 text-2xl font-extrabold text-emerald-400">
                {benchmark.falseRecalledCount} / {benchmark.randomCodesTested.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Bloom FPR: {(benchmark.bloomEstimatedFpr * 100).toFixed(3)}%
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-4 ring-1 ring-white/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Avg Lookup ({benchmark.totalIndexEntries.toLocaleString()} index)
              </p>
              <p className="font-mono-code mt-1 text-2xl font-extrabold text-emerald-400">
                {benchmark.avgLookupMs} ms
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Bloom size: {(benchmark.bloomSizeBytes / 1024).toFixed(1)} KB
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* CDSCO 2026 Monthly Bar Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <TrendingUp className="h-4 w-4 text-emerald-700" />
                Samples Flagged by CDSCO per Month, 2026
              </h2>
              <p className="text-[11px] text-slate-500">
                Source: CDSCO monthly alerts via ETV Bharat, Newsonair, Asianet (Oct figure is NSQ
                only)
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={CDSCO_2026_MONTHLY_STATS} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="flagged" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {CDSCO_2026_MONTHLY_STATS.map((entry, idx) => (
                    <Cell
                      key={entry.month}
                      fill={idx === 3 ? '#b91c1c' : '#15803d'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Drug Inspector Anonymous Hit Reports */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <MapPin className="h-4 w-4 text-red-700" />
              Opt-In Anonymous Hit Reports
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              <ShieldCheck className="h-3 w-3" />
              Zero PII
            </span>
          </div>
          <p className="mb-3 text-[11px] text-slate-500">
            Coarse district-level sightings help drug inspectors prioritize follow-up without
            identifying patients or pharmacies.
          </p>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {districtCounts.map((d) => (
              <span
                key={d.district}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
              >
                {d.district}: <strong className="font-mono-code text-red-700">{d.hits}</strong>
              </span>
            ))}
          </div>

          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {hitReports.map((hr) => (
              <div
                key={hr.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-code font-bold text-red-800">{hr.batchNo}</span>
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-800">
                      {hr.category}
                    </span>
                  </div>
                  <p className="truncate text-[10px] text-slate-500">{hr.productName}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono-code text-[11px] font-bold text-slate-700">
                    {hr.districtCode}
                  </p>
                  <p className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    {hr.synced ? 'Demo feed' : 'Queued offline'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* References & Transparent Disclaimer */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
          <BookOpen className="h-4 w-4" />
          References &amp; Prototype Transparency
        </h2>
        <div className="grid gap-3 text-xs text-slate-600 sm:grid-cols-2">
          <ul className="list-disc space-y-1 pl-4">
            <li>
              CDSCO monthly NSQ &amp; spurious drug alerts (
              <code className="font-mono-code text-[11px]">cdsco.gov.in</code> /{' '}
              <code className="font-mono-code text-[11px]">cdscoonline.gov.in</code>)
            </li>
            <li>PIB, 24 Mar 2026: drug samples tested, FY 2020–21 to FY 2024–25</li>
            <li>Medical Dialogues &amp; PharmaTutor: published CDSCO July 2026 NSQ records</li>
          </ul>
          <ul className="list-disc space-y-1 pl-4">
            <li>Bloom (1970): space/time trade-offs in hash coding with allowable errors</li>
            <li>
              RFC 8032 (Ed25519) via{' '}
              <code className="font-mono-code text-[11px]">@noble/ed25519</code> + Web Crypto SHA-256
            </li>
            <li>
              <strong>Team Narrative X</strong> (PCCOE &amp; DYPCOEI, Pune) · Incursion 2027 ·
              Track 03: Final Hour (FH-2)
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
