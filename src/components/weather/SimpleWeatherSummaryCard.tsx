import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudRain,
  Snowflake,
  CloudFog,
  ThermometerSun,
  Wind,
  AlertTriangle,
  Sun,
  CalendarDays,
  Clock,
  Info,
  Volume2,
  Square,
  Loader2,
} from 'lucide-react';
import type { SimpleWeatherSummary, WeatherSummaryTone } from '../../utils/agriWeatherEngine';
import { generateHindiWeatherSpeech } from '../../services/gemini';
import useAiGuard from '../../hooks/useAiGuard';
import { formatHindiDate } from '../../lib/dateUtils';
import { cn } from '../../lib/utils';

interface SimpleWeatherSummaryCardProps {
  summary: SimpleWeatherSummary;
}

const TONE_THEME: Record<
  WeatherSummaryTone,
  {
    cardBorder: string;
    headerGradient: string;
    kickerText: string;
    iconBox: string;
    stepBadge: string;
    weekLabel: string;
    listenBtn: string;
    Icon: React.ElementType;
  }
> = {
  clear: {
    cardBorder: 'border-emerald-200/80',
    headerGradient: 'bg-gradient-to-br from-[#1B3B18] via-[#244E20] to-[#2D5A27]',
    kickerText: 'text-emerald-200',
    iconBox: 'bg-white/12 border-white/20 text-emerald-100',
    stepBadge: 'bg-emerald-50 text-[#2D5A27]',
    weekLabel: 'text-[#2D5A27]',
    listenBtn: 'bg-[#2D5A27] hover:bg-[#23481E] text-white border-[#2D5A27]',
    Icon: Sun,
  },
  rain: {
    cardBorder: 'border-sky-200/80',
    headerGradient: 'bg-gradient-to-br from-[#0C4A6E] via-[#075985] to-[#0369A1]',
    kickerText: 'text-sky-200',
    iconBox: 'bg-white/12 border-white/20 text-sky-100',
    stepBadge: 'bg-sky-50 text-sky-700',
    weekLabel: 'text-sky-800',
    listenBtn: 'bg-sky-700 hover:bg-sky-800 text-white border-sky-700',
    Icon: CloudRain,
  },
  cold: {
    cardBorder: 'border-indigo-200/80',
    headerGradient: 'bg-gradient-to-br from-[#1E1B4B] via-[#282463] to-[#312E81]',
    kickerText: 'text-indigo-200',
    iconBox: 'bg-white/12 border-white/20 text-indigo-100',
    stepBadge: 'bg-indigo-50 text-indigo-700',
    weekLabel: 'text-indigo-800',
    listenBtn: 'bg-indigo-700 hover:bg-indigo-800 text-white border-indigo-700',
    Icon: Snowflake,
  },
  fog: {
    cardBorder: 'border-slate-200/90',
    headerGradient: 'bg-gradient-to-br from-[#1E293B] via-[#273549] to-[#334155]',
    kickerText: 'text-slate-300',
    iconBox: 'bg-white/12 border-white/20 text-slate-100',
    stepBadge: 'bg-slate-100 text-slate-700',
    weekLabel: 'text-slate-800',
    listenBtn: 'bg-slate-800 hover:bg-slate-900 text-white border-slate-800',
    Icon: CloudFog,
  },
  heat: {
    cardBorder: 'border-amber-200/90',
    headerGradient: 'bg-gradient-to-br from-[#78350F] via-[#92400E] to-[#B45309]',
    kickerText: 'text-amber-200',
    iconBox: 'bg-white/12 border-white/20 text-amber-100',
    stepBadge: 'bg-amber-50 text-amber-700',
    weekLabel: 'text-amber-800',
    listenBtn: 'bg-amber-700 hover:bg-amber-800 text-white border-amber-700',
    Icon: ThermometerSun,
  },
  wind: {
    cardBorder: 'border-amber-200/90',
    headerGradient: 'bg-gradient-to-br from-[#451A03] via-[#78350F] to-[#9A3412]',
    kickerText: 'text-amber-200',
    iconBox: 'bg-white/12 border-white/20 text-amber-100',
    stepBadge: 'bg-amber-50 text-amber-800',
    weekLabel: 'text-amber-800',
    listenBtn: 'bg-amber-800 hover:bg-amber-900 text-white border-amber-800',
    Icon: Wind,
  },
  alert: {
    cardBorder: 'border-rose-200/90',
    headerGradient: 'bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#B91C1C]',
    kickerText: 'text-rose-200',
    iconBox: 'bg-white/12 border-white/20 text-rose-100',
    stepBadge: 'bg-rose-50 text-rose-700',
    weekLabel: 'text-rose-800',
    listenBtn: 'bg-rose-700 hover:bg-rose-800 text-white border-rose-700',
    Icon: AlertTriangle,
  },
};

function toSpokenHindiText(summary: SimpleWeatherSummary): string {
  const raw = [
    `नमस्ते किसान भाई। ${summary.title}।`,
    summary.todayLead,
    'आज के पूरे दिन का हाल:',
    ...summary.todayPoints.map((p) => `${p.label}: ${p.text}`),
    'अगले आने वाले 7 दिनों की संभावना:',
    ...summary.weekPoints.map((p) => `${p.label}: ${p.text}`),
  ].join(' ');

  return raw
    .replace(/°C/g, ' डिग्री')
    .replace(/km\/h/g, ' किलोमीटर प्रति घंटा')
    .replace(/\bmm\b/g, ' मिलीमीटर')
    .replace(/%/g, ' प्रतिशत')
    .replace(/–/g, ' से ')
    .replace(/~/g, 'लगभग ');
}

function pickBestSystemHindiVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const hindiVoices = voices.filter((v) => v.lang?.toLowerCase().startsWith('hi'));
  if (hindiVoices.length === 0) return undefined;

  // Prefer online / neural / natural Hindi voices over basic offline voices
  const preferred = hindiVoices.find((v) =>
    /google|natural|neural|online|swara|madhur|lekha/i.test(v.name)
  );
  return preferred || hindiVoices[0];
}

export const SimpleWeatherSummaryCard: React.FC<SimpleWeatherSummaryCardProps> = ({ summary }) => {
  const { apiKey } = useAiGuard();
  const [speechState, setSpeechState] = useState<'idle' | 'loading' | 'speaking'>('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestCancelledRef = useRef(false);

  const canUseBrowserSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const canSpeak = Boolean(apiKey) || canUseBrowserSpeech;

  const theme = TONE_THEME[summary.tone];
  const IconComp = theme.Icon;
  const StatusIcon = summary.tone === 'alert' ? AlertTriangle : CheckCircle2;
  const todayDateLabel = formatHindiDate(new Date());

  const stopAllSpeech = useCallback(() => {
    requestCancelledRef.current = true;
    if (audioRef.current) {
      audioRef.current.onplaying = null;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState('idle');
  }, []);

  useEffect(() => {
    return () => {
      stopAllSpeech();
    };
  }, [summary, stopAllSpeech]);

  const speakWithBrowserVoice = useCallback((spokenText: string) => {
    if (!canUseBrowserSpeech) {
      setSpeechState('idle');
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = 'hi-IN';
      utterance.rate = 0.9;
      utterance.pitch = 1.02;

      const bestVoice = pickBestSystemHindiVoice(window.speechSynthesis.getVoices());
      if (bestVoice) {
        utterance.voice = bestVoice;
      }

      utterance.onstart = () => setSpeechState('speaking');
      utterance.onend = () => setSpeechState('idle');
      utterance.onerror = () => setSpeechState('idle');

      setSpeechState('speaking');
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeechState('idle');
    }
  }, [canUseBrowserSpeech]);

  const handleToggleSpeech = async () => {
    if (!canSpeak) return;

    if (speechState !== 'idle') {
      stopAllSpeech();
      return;
    }

    requestCancelledRef.current = false;
    const spokenText = toSpokenHindiText(summary);

    // Priority: Farmer's personal Gemini API Key -> natural Zephyr neural voice (zero server cost)
    // Silently falls back to system voice without any popup if no key or if TTS fails.
    if (apiKey) {
      setSpeechState('loading');
      // Create Audio element synchronously inside tap gesture for mobile autoplay compatibility
      const audioEl = new Audio();
      audioRef.current = audioEl;

      const wavUrl = await generateHindiWeatherSpeech(spokenText, apiKey);
      if (requestCancelledRef.current) {
        return;
      }

      if (wavUrl) {
        try {
          audioEl.src = wavUrl;
          audioEl.onplaying = () => setSpeechState('speaking');
          audioEl.onended = () => setSpeechState('idle');
          audioEl.onerror = () => {
            if (!requestCancelledRef.current) {
              speakWithBrowserVoice(spokenText);
            }
          };
          await audioEl.play();
          setSpeechState('speaking');
          return;
        } catch {
          // If mobile browser blocked async audio.play(), fall back seamlessly
          audioRef.current = null;
        }
      }
    }

    if (!requestCancelledRef.current) {
      speakWithBrowserVoice(spokenText);
    }
  };

  return (
    <section aria-label="सरल हिंदी मौसम सारांश">
      <article
        className={cn(
          'bg-white rounded-3xl border shadow-sm overflow-hidden transition-colors',
          theme.cardBorder
        )}
      >
        {/* High-Contrast Atmospheric Header */}
        <div
          className={cn(
            'relative px-5 py-5 sm:px-7 sm:py-6 flex items-center justify-between gap-4 overflow-hidden',
            theme.headerGradient
          )}
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className={cn('inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide', theme.kickerText)}>
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{summary.statusLabel}</span>
              <span aria-hidden="true" className="opacity-60">·</span>
              <span className="opacity-90">सरल मौसम विवरण</span>
            </div>
            <h2 className="text-lg sm:text-[22px] font-bold text-white leading-snug tracking-tight text-balance">
              {summary.title}
            </h2>
          </div>

          <div
            className={cn(
              'w-13 h-13 sm:w-14 sm:h-14 rounded-2xl border backdrop-blur-sm flex items-center justify-center shrink-0',
              theme.iconBox
            )}
          >
            <IconComp className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.9]" />
          </div>
        </div>

        {/* Lead Today Summary + Voice Read-Aloud Control */}
        <div className="bg-white px-5 py-4.5 sm:px-7 sm:py-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <p className="text-[14px] sm:text-[15.5px] text-gray-800 leading-relaxed font-medium flex-1">
            {summary.todayLead}
          </p>

          {canSpeak && (
            <button
              type="button"
              onClick={handleToggleSpeech}
              aria-pressed={speechState !== 'idle'}
              className={cn(
                'inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border text-xs sm:text-[13px] font-bold shadow-xs active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center',
                speechState === 'speaking'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                  : theme.listenBtn
              )}
            >
              {speechState === 'loading' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>आवाज़ तैयार हो रही है...</span>
                </>
              ) : speechState === 'speaking' ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>सुनना रोकें</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>मौसम सुनें</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Part 1: Today's Full-Day Breakdown (Morning, Afternoon, Wind/Rain, Night) */}
        <div className="bg-white">
          <div className="px-5 py-3 sm:px-7 bg-slate-50/60 border-b border-gray-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-[13px] font-bold text-gray-800">
              <Clock className="w-3.5 h-3.5 text-gray-500 shrink-0" />
              <span>आज के पूरे दिन का हाल</span>
            </div>
            <span className="text-[11.5px] font-medium text-gray-500 tabular-nums whitespace-nowrap">
              {todayDateLabel}
            </span>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-gray-100 border-b border-gray-100">
            {summary.todayPoints.map((point, index) => (
              <li key={point.label} className="bg-white p-4.5 sm:p-5.5 flex flex-col gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'w-6.5 h-6.5 rounded-lg flex items-center justify-center text-[11px] font-extrabold tabular-nums shrink-0',
                      theme.stepBadge
                    )}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="text-[13.5px] font-bold text-gray-900">
                    {point.label}
                  </h3>
                </div>
                <p className="text-[13px] sm:text-sm text-gray-700 leading-relaxed">
                  {point.text}
                </p>
              </li>
            ))}
          </ol>
        </div>

        {/* Part 2: Next 7 Days Simple Possibility */}
        <div className="bg-white">
          <div className="px-5 py-3 sm:px-7 bg-slate-50/60 border-b border-gray-100 flex items-center gap-2 text-xs sm:text-[13px] font-bold text-gray-800">
            <CalendarDays className="w-3.5 h-3.5 text-gray-500 shrink-0" />
            <span>अगले आने वाले 7 दिनों की संभावना</span>
          </div>

          <ul className="divide-y divide-gray-100">
            {summary.weekPoints.map((point) => (
              <li
                key={point.label}
                className="px-5 py-3.5 sm:px-7 sm:py-4 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4"
              >
                <span className={cn('text-[12.5px] sm:text-[13px] font-bold shrink-0 sm:w-40', theme.weekLabel)}>
                  {point.label}
                </span>
                <p className="text-[13px] sm:text-sm text-gray-700 leading-relaxed flex-1">
                  {point.text}
                </p>
              </li>
            ))}
          </ul>
        </div>

        {/* Quiet Utility Footer Note (Preserved) */}
        <div className="bg-slate-50/75 border-t border-gray-100 px-5 py-3.5 sm:px-7 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
          <p className="text-[11.5px] sm:text-xs text-gray-600 leading-relaxed">
            <span className="font-semibold text-gray-700">नोट: </span>
            {summary.note}
          </p>
        </div>
      </article>
    </section>
  );
};
