import type { LanguageCode, VerdictType } from '../types';
import { VOICE_PACKS } from './i18n';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  return audioCtx;
}

/**
 * Distinct clinical acoustic feedback tones per verdict (works 100% offline).
 */
export function playVerdictTone(verdict: VerdictType): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const playBeep = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.14) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (verdict === 'RECALLED') {
    // Urgent 3-pulse low-high alarm
    playBeep(880, 0, 0.14, 'triangle', 0.18);
    playBeep(620, 0.16, 0.14, 'triangle', 0.18);
    playBeep(880, 0.32, 0.22, 'triangle', 0.18);
  } else if (verdict === 'UNVERIFIED') {
    // Caution double mid-tone
    playBeep(520, 0, 0.12, 'sine', 0.12);
    playBeep(480, 0.16, 0.18, 'sine', 0.12);
  } else {
    // Soft neutral ascending chime
    playBeep(523.25, 0, 0.11, 'sine', 0.08);
    playBeep(659.25, 0.1, 0.16, 'sine', 0.08);
  }
}

export interface SpeechResult {
  spoke: boolean;
  message: string;
}

/**
 * Speaks the honest verdict aloud in English, Hindi, or Marathi using Web Speech API.
 */
export function speakVerdict(
  verdict: VerdictType,
  language: LanguageCode,
  batchNo: string,
  productName?: string,
  indexAgeLabel?: string
): SpeechResult {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { spoke: false, message: 'Speech synthesis unavailable in this browser.' };
  }

  try {
    window.speechSynthesis.cancel();
    const pack = VOICE_PACKS[language];
    const text = pack.spokenTemplate(verdict, batchNo, productName, indexAgeLabel);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = pack.speechLang;
    utterance.rate = language === 'en' ? 1.0 : 0.94;
    utterance.pitch = verdict === 'RECALLED' ? 1.05 : 1.0;

    // Try matching best voice for the selected language
    const voices = window.speechSynthesis.getVoices();
    const langPrefix = pack.speechLang.slice(0, 2);
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === pack.speechLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));

    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    window.speechSynthesis.speak(utterance);
    return {
      spoke: true,
      message: matchedVoice
        ? `Speaking in ${matchedVoice.name} (${matchedVoice.lang})`
        : `Speaking using default voice (${pack.speechLang})`,
    };
  } catch {
    return { spoke: false, message: 'Unable to trigger voice alert.' };
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
