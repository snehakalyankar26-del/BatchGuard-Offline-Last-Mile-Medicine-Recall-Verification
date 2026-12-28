import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import type {
  HitReport,
  LanguageCode,
  NavTab,
  RecallEntry,
  ScanMethod,
  ScanResult,
  SignedIndexPack,
  SweepItem,
  SweepSession,
} from './types';
import { CDSCO_JULY_2026_SEED, INITIAL_HIT_REPORTS } from './data/seedData';
import {
  buildAndSignPack,
  getDemoPublisherKeypair,
  verifySignedPack,
} from './lib/crypto';
import {
  deleteSweepSession,
  getAllEntries,
  getAllHitReports,
  getAllPacks,
  getAllSweepSessions,
  getRecentScans,
  resetAllLocalData,
  saveHitReport,
  saveScanResult,
  saveSignedPack,
  saveSweepSession,
} from './lib/db';
import {
  buildLookupMaps,
  formatIndexAge,
  verifyBatchOffline,
} from './lib/matcher';
import { playVerdictTone } from './lib/audio';
import { Navbar } from './components/Navbar';
import { ScanView } from './components/ScanView';
import { SweepView } from './components/SweepView';
import { SyncView } from './components/SyncView';
import { PipelineView } from './components/PipelineView';
import { InsightsView } from './components/InsightsView';

export function App() {
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('scan');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Local signed database state
  const [pinnedPublicKeyHex, setPinnedPublicKeyHex] = useState('');
  const [packs, setPacks] = useState<SignedIndexPack[]>([]);
  const [entries, setEntries] = useState<RecallEntry[]>([]);
  const [signatureValid, setSignatureValid] = useState(true);

  // Operational state
  const [history, setHistory] = useState<ScanResult[]>([]);
  const [activeResult, setActiveResult] = useState<ScanResult | null>(null);
  const [sweeps, setSweeps] = useState<SweepSession[]>([]);
  const [hitReports, setHitReports] = useState<HitReport[]>([]);

  // Live online/offline browser events
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const bootstrapDatabase = useCallback(async () => {
    setBooting(true);
    try {
      const { publicKeyHex } = await getDemoPublisherKeypair();
      setPinnedPublicKeyHex(publicKeyHex);

      let storedPacks = await getAllPacks();
      if (storedPacks.length === 0) {
        let basePack: SignedIndexPack | null = null;
        try {
          const resp = await fetch('/data/latest-pack.json', { cache: 'no-store' });
          if (resp.ok) {
            const candidate = (await resp.json()) as SignedIndexPack;
            const check = await verifySignedPack(candidate, publicKeyHex);
            if (check.valid) basePack = candidate;
          }
        } catch {
          // Offline first boot fallback
        }
        if (!basePack) {
          basePack = await buildAndSignPack({
            packId: 'cdsco-july-2026-base',
            version: 1,
            packType: 'BASE',
            notes:
              'Base offline recall pack built from published CDSCO July 2026 NSQ & Spurious alert entries.',
            rawEntries: CDSCO_JULY_2026_SEED,
          });
        }
        await saveSignedPack(basePack);
        storedPacks = [basePack];
      }

      // Verify every stored pack offline on boot
      const verifications = await Promise.all(
        storedPacks.map((p) => verifySignedPack(p, publicKeyHex))
      );
      setSignatureValid(verifications.every((v) => v.valid));

      const [storedEntries, storedHistory, storedSweeps, storedReports] =
        await Promise.all([
          getAllEntries(),
          getRecentScans(30),
          getAllSweepSessions(),
          getAllHitReports(),
        ]);

      setPacks(storedPacks);
      setEntries(storedEntries);
      setHistory(storedHistory);
      setSweeps(storedSweeps);

      if (storedReports.length === 0) {
        for (const hr of INITIAL_HIT_REPORTS) {
          await saveHitReport(hr);
        }
        setHitReports(INITIAL_HIT_REPORTS);
      } else {
        setHitReports(storedReports);
      }
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void bootstrapDatabase();
  }, [bootstrapDatabase]);

  // Build in-memory Bloom Filter + O(1) maps whenever entries change
  const lookupEngine = useMemo(() => {
    return buildLookupMaps(entries);
  }, [entries]);

  const latestPack = packs[packs.length - 1];
  const indexVersion = latestPack?.version ?? 1;
  const indexIssuedAt = latestPack?.issuedAt ?? '2026-12-27T00:00:00.000Z';
  const indexAgeLabel = latestPack ? formatIndexAge(indexIssuedAt) : 'Sync pending';

  const lookupContext = useMemo(
    () => ({
      entries,
      exactMap: lookupEngine.exactMap,
      canonicalMap: lookupEngine.canonicalMap,
      bloom: lookupEngine.bloom,
      version: indexVersion,
      issuedAt: indexIssuedAt,
      signatureVerified: signatureValid,
    }),
    [entries, lookupEngine, indexVersion, indexIssuedAt, signatureValid]
  );

  const handleScan = useCallback(
    (raw: string, method: ScanMethod): ScanResult => {
      const result = verifyBatchOffline(raw, method, lookupContext);
      setActiveResult(result);
      setHistory((prev) => [result, ...prev.slice(0, 29)]);
      saveScanResult(result).catch(() => {});
      playVerdictTone(result.verdict);
      return result;
    },
    [lookupContext]
  );

  const handleVerifySilent = useCallback(
    (raw: string): ScanResult => {
      return verifyBatchOffline(raw, 'sweep', lookupContext);
    },
    [lookupContext]
  );

  const handleReportHit = useCallback(
    (result: ScanResult, districtCode: string) => {
      const entry = result.match.matchedEntry;
      const report: HitReport = {
        id: `hit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        batchNo: entry?.batchNo ?? result.normalizedInput,
        productName: entry?.productName ?? 'Unknown Medicine',
        category: entry?.category ?? 'NSQ',
        districtCode,
        reportedAt: new Date().toISOString(),
        synced: false,
        verdict: result.verdict,
      };
      setHitReports((prev) => [report, ...prev]);
      saveHitReport(report).catch(() => {});
    },
    []
  );

  const handleBulkReportHits = useCallback(
    (items: SweepItem[], districtCode: string) => {
      const created: HitReport[] = items.map((it, idx) => ({
        id: `hit-bulk-${Date.now()}-${idx}`,
        batchNo: it.match.matchedEntry?.batchNo ?? it.normalizedInput,
        productName: it.match.matchedEntry?.productName ?? 'Unknown Medicine',
        category: it.match.matchedEntry?.category ?? 'NSQ',
        districtCode,
        reportedAt: new Date().toISOString(),
        synced: false,
        verdict: it.verdict,
      }));
      setHitReports((prev) => [...created, ...prev]);
      created.forEach((hr) => saveHitReport(hr).catch(() => {}));
    },
    []
  );

  const handleSaveSweep = useCallback((session: SweepSession) => {
    setSweeps((prev) => {
      const rest = prev.filter((s) => s.id !== session.id);
      return [session, ...rest].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
    });
    saveSweepSession(session).catch(() => {});
  }, []);

  const handleDeleteSweep = useCallback((id: string) => {
    setSweeps((prev) => prev.filter((s) => s.id !== id));
    deleteSweepSession(id).catch(() => {});
  }, []);

  const handleApplyPack = useCallback(
    async (pack: SignedIndexPack): Promise<{ ok: boolean; message: string }> => {
      const verification = await verifySignedPack(pack, pinnedPublicKeyHex);
      if (!verification.valid) {
        return { ok: false, message: verification.reason };
      }
      await saveSignedPack(pack);
      const [updatedPacks, updatedEntries] = await Promise.all([
        getAllPacks(),
        getAllEntries(),
      ]);
      setPacks(updatedPacks);
      setEntries(updatedEntries);
      setSignatureValid(true);
      return {
        ok: true,
        message: `Verified Ed25519 signature & loaded pack "${pack.packId}" (v${pack.version}, ${pack.entries.length} entries). Total index: ${updatedEntries.length} batches.`,
      };
    },
    [pinnedPublicKeyHex]
  );

  const handleResetDemoData = useCallback(async () => {
    await resetAllLocalData();
    setActiveResult(null);
    await bootstrapDatabase();
  }, [bootstrapDatabase]);

  const handleJumpToScanner = useCallback(
    (batchNo: string) => {
      setActiveTab('scan');
      if (batchNo) {
        handleScan(batchNo, 'manual');
      }
    },
    [handleScan]
  );

  const reportedBatchSet = useMemo(
    () => new Set(hitReports.map((hr) => hr.batchNo)),
    [hitReports]
  );

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-emerald-400 shadow-md">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
          Verifying Ed25519-signed offline recall index...
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Building Bloom prefilter &amp; SHA-256 lookup tables locally
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f8fa] pb-20 lg:pb-8">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        language={language}
        onLanguageChange={setLanguage}
        simulatedOffline={simulatedOffline}
        browserOnline={browserOnline}
        onToggleOffline={() => setSimulatedOffline((o) => !o)}
        indexVersion={indexVersion}
        entryCount={entries.length}
        indexAgeLabel={indexAgeLabel}
        signatureValid={signatureValid}
        hitCount={hitReports.length}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'scan' && (
          <ScanView
            language={language}
            simulatedOffline={simulatedOffline}
            browserOnline={browserOnline}
            indexVersion={indexVersion}
            entryCount={entries.length}
            indexAgeLabel={indexAgeLabel}
            history={history}
            activeResult={activeResult}
            onScan={handleScan}
            onSelectHistory={(res) => setActiveResult(res)}
            onReportHit={handleReportHit}
            reportedBatchSet={reportedBatchSet}
          />
        )}

        {activeTab === 'sweep' && (
          <SweepView
            sessions={sweeps}
            indexVersion={indexVersion}
            indexAgeLabel={indexAgeLabel}
            onCreateOrUpdateSession={handleSaveSweep}
            onDeleteSession={handleDeleteSweep}
            onVerifySilent={handleVerifySilent}
            onBulkReportHits={handleBulkReportHits}
          />
        )}

        {activeTab === 'sync' && (
          <SyncView
            packs={packs}
            entries={entries}
            bloomByteSize={lookupEngine.bloom.byteLength}
            bloomFpr={lookupEngine.bloom.estimatedFpr(entries.length * 2)}
            pinnedPublicKeyHex={pinnedPublicKeyHex}
            onApplyPack={handleApplyPack}
            onResetDemoData={handleResetDemoData}
          />
        )}

        {activeTab === 'pipeline' && (
          <PipelineView
            nextVersion={indexVersion + 1}
            onPublishPack={handleApplyPack}
            onJumpToScanner={handleJumpToScanner}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView entries={entries} hitReports={hitReports} />
        )}
      </main>

      <footer className="no-print mx-auto max-w-7xl border-t border-slate-200 px-4 py-5 text-center text-[11px] text-slate-500 sm:flex sm:items-center sm:justify-between sm:px-6 sm:text-left">
        <p>
          <strong className="text-slate-700">BatchGuard</strong> · Last-Mile
          Offline Medicine Recall Verification · Team{' '}
          <strong className="text-slate-700">Narrative X</strong> (PCCOE &amp;
          DYPCOEI, Pune)
        </p>
        <p className="mt-1 sm:mt-0">
          Incursion 2027 · Track 03: Final Hour (FH-2) · Never a blind “Safe” —
          always shows index age
        </p>
      </footer>
    </div>
  );
}

export default App;
