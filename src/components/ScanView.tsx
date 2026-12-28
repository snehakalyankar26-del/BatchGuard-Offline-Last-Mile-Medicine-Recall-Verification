import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Keyboard,
  ImagePlus,
  Search,
  QrCode,
  X,
  Loader2,
  Clock,
  ShieldCheck,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ScanLine,
  Plane,
  Volume2,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import QRCode from 'qrcode';
import { createWorker } from 'tesseract.js';
import type { LanguageCode, ScanMethod, ScanResult } from '../types';
import { QUICK_DEMO_BATCHES } from '../data/seedData';
import { preprocessStripForOcr } from '../lib/ocrPreprocess';
import { VerdictCard } from './VerdictCard';

interface ScanViewProps {
  language: LanguageCode;
  simulatedOffline: boolean;
  browserOnline: boolean;
  indexVersion: number;
  entryCount: number;
  indexAgeLabel: string;
  history: ScanResult[];
  activeResult: ScanResult | null;
  onScan: (raw: string, method: ScanMethod) => ScanResult;
  onSelectHistory: (item: ScanResult) => void;
  onReportHit: (result: ScanResult, districtCode: string) => void;
  reportedBatchSet: Set<string>;
}

type InputMode = 'manual' | 'camera' | 'ocr';

const SAMPLE_OCR_STRIPS = [
  {
    id: 'strip-cht',
    title: 'Paracetamol 500 mg',
    lines: ['PARACETAMOL TABLETS IP 500mg', 'B.No.: CHT-50351', 'MFG: FEB 2025  EXP: JAN 2028', 'COTEC HEALTHCARE'],
    accent: '#991b1b',
  },
  {
    id: 'strip-ocr-slip',
    title: 'Smudged Print (0/O slip)',
    lines: ['PARACETAMOL IP 500mg', 'B.No.: CHT-5O35I', 'EXP: JAN 2028'],
    accent: '#92400e',
  },
  {
    id: 'strip-clean',
    title: 'Clean Test Strip',
    lines: ['VITAMIN C TABLETS 500mg', 'B.No.: PUNE-2026-K9', 'MFG: JUN 2026  EXP: MAY 2028'],
    accent: '#065f46',
  },
];

const DEMO_QR_PAYLOADS = [
  { label: 'CHT-50351 (Recalled NSQ)', payload: '(01)08901234567890(17)280131(10)CHT-50351', tag: 'GS1' },
  { label: 'LM1888 (Spurious Alert)', payload: JSON.stringify({ batch: 'LM1888', brand: 'Buprenorphine Inj', exp: '05/2029' }), tag: 'JSON QR' },
  { label: 'DMC-260508A (NSQ Assay)', payload: 'DMC-260508A', tag: 'RAW' },
  { label: 'PUNE-2026-K9 (Not in Index)', payload: 'PUNE-2026-K9', tag: 'RAW' },
];

function renderStripToDataUrl(lines: string[], accent: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean metallic-paper strip simulation with crisp high-contrast OCR text
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 640, 240);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, 616, 216);

  ctx.fillStyle = accent;
  ctx.fillRect(12, 12, 16, 216);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px monospace';
  lines.forEach((line, i) => {
    if (i === 1) {
      ctx.font = 'bold 34px monospace';
      ctx.fillStyle = '#000000';
    } else if (i === 0) {
      ctx.font = 'bold 24px sans-serif';
      ctx.fillStyle = accent;
    } else {
      ctx.font = '600 22px monospace';
      ctx.fillStyle = '#334155';
    }
    ctx.fillText(line, 48, 66 + i * 48);
  });

  return canvas.toDataURL('image/png');
}

export const ScanView: React.FC<ScanViewProps> = ({
  language,
  simulatedOffline,
  browserOnline,
  indexVersion,
  entryCount,
  indexAgeLabel,
  history,
  activeResult,
  onScan,
  onSelectHistory,
  onReportHit,
  reportedBatchSet,
}) => {
  const [mode, setMode] = useState<InputMode>('manual');
  const [batchInput, setBatchInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const qrRef = useRef<Html5Qrcode | null>(null);

  // OCR state
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null);
  const [ocrProcessedUrl, setOcrProcessedUrl] = useState<string | null>(null);
  const [enhanceFoilOcr, setEnhanceFoilOcr] = useState(true);
  const [ocrRawText, setOcrRawText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Demo QR modal
  const [showDemoQr, setShowDemoQr] = useState(false);
  const [qrImages, setQrImages] = useState<Array<{ label: string; payload: string; tag: string; url: string }>>([]);

  const isOffline = simulatedOffline || !browserOnline;

  // Cleanup camera on unmount or mode change
  useEffect(() => {
    return () => {
      if (qrRef.current && qrRef.current.isScanning) {
        qrRef.current.stop().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (mode !== 'camera' && qrRef.current && qrRef.current.isScanning) {
      qrRef.current.stop().catch(() => {});
      setCameraActive(false);
    }
  }, [mode]);

  // Generate QR codes when modal opens
  useEffect(() => {
    if (!showDemoQr || qrImages.length > 0) return;
    Promise.all(
      DEMO_QR_PAYLOADS.map(async (item) => ({
        ...item,
        url: await QRCode.toDataURL(item.payload, { width: 220, margin: 1 }),
      }))
    ).then(setQrImages);
  }, [showDemoQr, qrImages.length]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchInput.trim()) return;
    onScan(batchInput.trim(), 'manual');
  };

  const handleQuickDemo = (code: string) => {
    setBatchInput(code);
    onScan(code, 'manual');
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const instance = new Html5Qrcode('batchguard-qr-reader');
      qrRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 180 } },
        (decodedText) => {
          onScan(decodedText, 'barcode');
          instance.stop().catch(() => {});
          setCameraActive(false);
        },
        () => {}
      );
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. You can still use Batch Input, Strip OCR, or the Demo QR generator.`
          : 'Unable to access camera. Check browser permissions or use Batch Input / OCR.'
      );
      setCameraActive(false);
    }
  };

  const stopCamera = async () => {
    if (qrRef.current && qrRef.current.isScanning) {
      await qrRef.current.stop().catch(() => {});
    }
    setCameraActive(false);
  };

  const runOcrOnImage = async (imgUrl: string) => {
    setOcrPreviewUrl(imgUrl);
    setOcrProcessedUrl(null);
    setOcrRunning(true);
    setOcrRawText('');
    setOcrStatus(
      enhanceFoilOcr
        ? 'Applying foil glare removal & adaptive thresholding...'
        : 'Initializing Tesseract OCR engine...'
    );
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      const targetUrl = enhanceFoilOcr
        ? await preprocessStripForOcr(imgUrl, { enhanceContrast: true, adaptiveThreshold: true })
        : imgUrl;
      setOcrProcessedUrl(enhanceFoilOcr ? targetUrl : null);

      worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status) {
            const pct = m.progress ? ` (${Math.round(m.progress * 100)}%)` : '';
            setOcrStatus(`${m.status}${pct}`);
          }
        },
      });
      const ret = await worker.recognize(targetUrl);
      const text = ret.data.text.trim();
      setOcrRawText(text);
      setOcrStatus('OCR complete — running look-alike recall match...');
      const res = onScan(text, 'ocr');
      setBatchInput(res.normalizedInput);
    } catch (err) {
      setOcrStatus(
        `OCR error: ${
          err instanceof Error ? err.message : 'Unable to load OCR worker (check connection on first run).'
        }`
      );
    } finally {
      if (worker) await worker.terminate().catch(() => {});
      setOcrRunning(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runOcrOnImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSampleStrip = (strip: (typeof SAMPLE_OCR_STRIPS)[number]) => {
    const dataUrl = renderStripToDataUrl(strip.lines, strip.accent);
    runOcrOnImage(dataUrl);
  };

  return (
    <div className="space-y-6">
      {/* Compact Clinical Hero Bar */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div className="max-w-2xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/30">
                <ShieldCheck className="h-3 w-3" />
                Zero-Network Lookup · Ed25519 Signed
              </span>
              {isOffline && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 ring-1 ring-amber-300/30">
                  <Plane className="h-3 w-3" />
                  Airplane Mode Active — Local Index Only
                </span>
              )}
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Check any medicine batch in under a millisecond.
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Matches barcode, GS1, QR, or printed batch OCR against signed CDSCO NSQ &amp;
              spurious drug alerts with <strong className="text-white">look-alike tolerance</strong>{' '}
              and <strong className="text-white">three honest verdicts</strong> — never a blind “Safe”.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
            <button
              onClick={() => setShowDemoQr(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"
            >
              <QrCode className="h-4 w-4 text-emerald-300" />
              <span>Demo QR Sheet</span>
            </button>
            <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              <span>
                v{indexVersion} · {entryCount} batches · {indexAgeLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Scanner Panel */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            {/* Input Mode Tabs */}
            <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'manual', label: 'Batch / GS1', icon: Keyboard },
                  { id: 'camera', label: 'Camera QR', icon: Camera },
                  { id: 'ocr', label: 'Strip OCR', icon: ImagePlus },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                    mode === id
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Mode 1: Manual / GS1 / Barcode Input */}
            {mode === 'manual' && (
              <div className="space-y-4">
                <form onSubmit={handleManualSubmit} className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={batchInput}
                      onChange={(e) => setBatchInput(e.target.value)}
                      placeholder="Enter batch (e.g. CHT-50351) or paste GS1 / JSON QR payload..."
                      className="font-mono-code w-full rounded-xl border border-slate-300 bg-slate-50/70 py-3 pl-10 pr-9 text-sm font-semibold uppercase tracking-wide text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100"
                    />
                    {batchInput && (
                      <button
                        type="button"
                        onClick={() => setBatchInput('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 active:scale-[0.99]"
                  >
                    <ScanLine className="h-4 w-4" />
                    <span>Verify Batch</span>
                  </button>
                </form>

                {/* Quick Demo Pills */}
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Quick-Test Scenarios (One-Tap Demo)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_DEMO_BATCHES.map((item) => (
                      <button
                        key={item.code}
                        onClick={() => handleQuickDemo(item.code)}
                        className={`group flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                          item.kind === 'recalled'
                            ? 'border-red-200 bg-red-50/60 text-red-900 hover:bg-red-100'
                            : item.kind === 'unverified'
                            ? 'border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-100'
                        }`}
                      >
                        <span className="font-mono-code font-bold">{item.label}</span>
                        <span className="text-[10px] font-medium opacity-75">· {item.tag}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Mode 2: Live Camera QR / Barcode */}
            {mode === 'camera' && (
              <div className="space-y-3">
                <div
                  id="batchguard-qr-reader"
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
                  style={{ minHeight: cameraActive ? 260 : 0 }}
                />
                {!cameraActive && (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <Camera className="mb-2 h-8 w-8 text-slate-400" />
                    <p className="text-sm font-bold text-slate-800">
                      Live QR &amp; Barcode Scanner
                    </p>
                    <p className="mt-1 max-w-md text-xs text-slate-500">
                      Point your camera at a medicine strip QR code, GS1 DataMatrix/barcode, or open
                      the <strong>Demo QR Sheet</strong> on another screen to scan live.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button
                        onClick={startCamera}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Start Camera
                      </button>
                      <button
                        onClick={() => setShowDemoQr(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Show Printable QRs
                      </button>
                    </div>
                  </div>
                )}
                {cameraActive && (
                  <div className="flex justify-center">
                    <button
                      onClick={stopCamera}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                    >
                      Stop Camera
                    </button>
                  </div>
                )}
                {cameraError && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                    {cameraError}
                  </div>
                )}
              </div>
            )}

            {/* Mode 3: Real Tesseract.js Strip Photo OCR */}
            {mode === 'ocr' && (
              <div className="space-y-4">
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
                  <ImagePlus className="mb-2 h-7 w-7 text-slate-400" />
                  <p className="text-sm font-bold text-slate-800">
                    Scan Printed Batch Number via Tesseract OCR
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-500">
                    Upload a photo of a medicine foil/label or click a generated sample strip below
                    to run real in-browser OCR + look-alike character matching.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={ocrRunning}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Strip Photo
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={enhanceFoilOcr}
                        onChange={(e) => setEnhanceFoilOcr(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      Enhanced foil preprocessing (glare &amp; contrast)
                    </label>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Or Test With Synthetic Medicine Strip Images (Real OCR)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {SAMPLE_OCR_STRIPS.map((strip) => (
                      <button
                        key={strip.id}
                        disabled={ocrRunning}
                        onClick={() => handleSampleStrip(strip)}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-slate-400 hover:shadow-xs disabled:opacity-50"
                      >
                        <p className="text-xs font-bold text-slate-900">{strip.title}</p>
                        <p className="font-mono-code mt-0.5 text-[11px] text-slate-500">
                          {strip.lines[1]}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {(ocrRunning || ocrPreviewUrl) && (
                  <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      {ocrPreviewUrl && (
                        <div>
                          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Original Strip
                          </p>
                          <img
                            src={ocrPreviewUrl}
                            alt="Strip preview for OCR"
                            className="max-h-28 w-full rounded-lg border border-slate-200 bg-white object-contain"
                          />
                        </div>
                      )}
                      {ocrProcessedUrl && (
                        <div>
                          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            Adaptive Thresholded (OCR Input)
                          </p>
                          <img
                            src={ocrProcessedUrl}
                            alt="Preprocessed foil strip for OCR"
                            className="max-h-28 w-full rounded-lg border border-emerald-200 bg-white object-contain"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col justify-center space-y-2 text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        {ocrRunning && <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />}
                        <span>{ocrStatus}</span>
                      </div>
                      {ocrRawText && (
                        <pre className="font-mono-code max-h-24 overflow-auto rounded-lg border border-slate-200 bg-white p-2 text-[10px] text-slate-700">
                          {ocrRawText}
                        </pre>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Active Verdict Card */}
          {activeResult ? (
            <VerdictCard
              result={activeResult}
              language={language}
              onReportHit={onReportHit}
              alreadyReported={
                activeResult.match.matchedEntry
                  ? reportedBatchSet.has(activeResult.match.matchedEntry.batchNo)
                  : false
              }
            />
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <ScanLine className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Ready for counter verification</h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Click <strong className="text-slate-700">CHT-50351</strong> above for the Slide 8
                demo flow — instant RECALLED verdict with localized Hindi/Marathi/English voice
                alert and one-tap anonymous hit reporting.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <AlertOctagon className="h-3.5 w-3.5 text-red-600" /> Recalled (Stop &amp; Report)
                </span>
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Unverified (Re-check)
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> No Active Recall Found
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Counter History & 3-Outcome Legend */}
        <div className="space-y-4 lg:col-span-4">
          {/* 3 Honest Outcomes Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Three Honest Outcomes
              </h2>
              <Volume2 className="h-4 w-4 text-slate-400" />
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl bg-red-50 p-2.5 ring-1 ring-red-100">
                <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <div>
                  <p className="font-bold text-red-900">RECALLED</p>
                  <p className="text-[11px] text-red-800/80">
                    Exact or look-alike match. Stop. Quarantine. Report.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 p-2.5 ring-1 ring-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-bold text-amber-900">UNVERIFIED</p>
                  <p className="text-[11px] text-amber-800/80">
                    Unreadable code or 1-char near match. Re-check label.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 p-2.5 ring-1 ring-emerald-100">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <p className="font-bold text-emerald-900">NO ACTIVE RECALL FOUND</p>
                  <p className="text-[11px] text-emerald-800/80">
                    Never a blind “Safe” — shows index age &amp; signature status.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Offline Scan Log */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Recent Checks ({history.length})
              </h2>
              <span className="text-[10px] font-medium text-slate-400">Stored in IndexedDB</span>
            </div>
            {history.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No scans yet in this session.
              </p>
            ) : (
              <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                {history.slice(0, 12).map((item) => {
                  const dotColor =
                    item.verdict === 'RECALLED'
                      ? 'bg-red-600'
                      : item.verdict === 'UNVERIFIED'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600';
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelectHistory(item)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-left transition hover:border-slate-300 hover:bg-white"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                          <span className="font-mono-code truncate text-xs font-bold text-slate-900">
                            {item.normalizedInput || item.rawInput}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate pl-4 text-[10px] text-slate-500">
                          {item.verdict === 'RECALLED'
                            ? item.match.matchedEntry?.productName ?? 'Recalled'
                            : item.verdict === 'UNVERIFIED'
                            ? 'Needs manual re-check'
                            : 'No active recall found'}
                        </p>
                      </div>
                      <span className="font-mono-code shrink-0 text-[10px] text-slate-400">
                        {item.latencyMs.toFixed(2)}ms
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Demo QR Code Sheet Modal */}
      {showDemoQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Demo QR &amp; GS1 Test Sheet
                </h2>
                <p className="text-xs text-slate-500">
                  Point your phone or webcam at these codes, or click any card to scan its payload
                  directly inside BatchGuard.
                </p>
              </div>
              <button
                onClick={() => setShowDemoQr(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {qrImages.map((qr) => (
                <div
                  key={qr.label}
                  className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center"
                >
                  <img
                    src={qr.url}
                    alt={qr.label}
                    className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-2"
                  />
                  <span className="mt-2 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    {qr.tag}
                  </span>
                  <p className="mt-1 text-xs font-bold text-slate-900">{qr.label}</p>
                  <p className="font-mono-code mt-0.5 max-w-full truncate text-[10px] text-slate-500">
                    {qr.payload}
                  </p>
                  <button
                    onClick={() => {
                      setShowDemoQr(false);
                      onScan(qr.payload, 'barcode');
                    }}
                    className="mt-2.5 w-full rounded-lg bg-emerald-700 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    Simulate Scan
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
