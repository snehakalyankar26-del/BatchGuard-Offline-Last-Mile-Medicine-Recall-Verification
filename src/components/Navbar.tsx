import React from 'react';
import {
  ShieldCheck,
  ScanLine,
  ClipboardList,
  RefreshCw,
  GitPullRequest,
  BarChart3,
  Wifi,
  Plane,
  Globe,
} from 'lucide-react';
import type { LanguageCode, NavTab } from '../types';
import { VOICE_PACKS } from '../lib/i18n';

interface NavbarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  simulatedOffline: boolean;
  browserOnline: boolean;
  onToggleOffline: () => void;
  indexVersion: number;
  entryCount: number;
  indexAgeLabel: string;
  signatureValid: boolean;
  hitCount: number;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'scan', label: 'Batch Scanner', shortLabel: 'Scan', icon: ScanLine },
  { id: 'sweep', label: 'Shelf Sweep', shortLabel: 'Sweep', icon: ClipboardList },
  { id: 'sync', label: 'Index & Sync', shortLabel: 'Sync', icon: RefreshCw },
  { id: 'pipeline', label: 'Pipeline', shortLabel: 'Pipeline', icon: GitPullRequest },
  { id: 'insights', label: 'Insights & Lab', shortLabel: 'Lab', icon: BarChart3 },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  language,
  onLanguageChange,
  simulatedOffline,
  browserOnline,
  onToggleOffline,
  indexVersion,
  entryCount,
  indexAgeLabel,
  signatureValid,
  hitCount,
}) => {
  const isOffline = simulatedOffline || !browserOnline;

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <button
            onClick={() => onTabChange('scan')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-sm ring-1 ring-slate-800">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-slate-900">
                  BatchGuard
                </span>
                <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200 sm:inline-block">
                  v{indexVersion}
                </span>
              </div>
              <p className="text-[11px] font-medium leading-tight text-slate-500">
                Offline CDSCO Recall Verifier
              </p>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-100 p-1 lg:flex">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => onTabChange(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                  {id === 'insights' && hitCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                      {hitCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Signed Freshness Pill */}
            <button
              onClick={() => onTabChange('sync')}
              title="Inspect Ed25519 signature & local index freshness"
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors xl:flex ${
                signatureValid
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  signatureValid ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              />
              <span>{entryCount} batches</span>
              <span className="text-emerald-600/60">·</span>
              <span>{indexAgeLabel}</span>
            </button>

            {/* Language Selector */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <Globe className="mx-1.5 hidden h-3.5 w-3.5 text-slate-400 sm:block" />
              {(['en', 'hi', 'mr'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  onClick={() => onLanguageChange(code)}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                    language === code
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                  title={`Voice & verdict language: ${VOICE_PACKS[code].languageName}`}
                >
                  {VOICE_PACKS[code].nativeLabel}
                </button>
              ))}
            </div>

            {/* Airplane / Offline Mode Toggle */}
            <button
              onClick={onToggleOffline}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-all ${
                isOffline
                  ? 'border-amber-300 bg-amber-50 text-amber-900 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={
                !browserOnline
                  ? 'Device network is offline — running purely on local signed index'
                  : simulatedOffline
                  ? 'Simulated Airplane Mode active — click to disable demo overlay'
                  : 'Click to simulate Airplane Mode (verify zero-network lookup)'
              }
            >
              {isOffline ? (
                <>
                  <Plane className="h-3.5 w-3.5 text-amber-700" />
                  <span className="hidden sm:inline">
                    {!browserOnline ? 'Offline' : 'Airplane Mode'}
                  </span>
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Online</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
          {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => onTabChange(id)}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-bold transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="mb-0.5 h-4 w-4" />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
