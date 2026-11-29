import React from 'react';
import {
  CheckCircle2,
  CloudRain,
  Snowflake,
  CloudFog,
  ThermometerSun,
  Wind,
  AlertTriangle,
  Sprout,
  Info,
} from 'lucide-react';
import type { FarmerWeatherAdvice, WeatherAdviceTone } from '../../utils/agriWeatherEngine';
import { cn } from '../../lib/utils';

interface FarmerWeatherAdviceCardProps {
  advice: FarmerWeatherAdvice;
}

const TONE_THEME: Record<
  WeatherAdviceTone,
  {
    cardBorder: string;
    headerGradient: string;
    kickerText: string;
    iconBox: string;
    stepBadge: string;
    accentLine: string;
    Icon: React.ElementType;
  }
> = {
  favorable: {
    cardBorder: 'border-emerald-200/80',
    headerGradient: 'bg-gradient-to-br from-[#1B3B18] via-[#244E20] to-[#2D5A27]',
    kickerText: 'text-emerald-200',
    iconBox: 'bg-white/12 border-white/20 text-emerald-100',
    stepBadge: 'bg-emerald-50 text-[#2D5A27]',
    accentLine: 'bg-emerald-200/70',
    Icon: Sprout,
  },
  rain: {
    cardBorder: 'border-sky-200/80',
    headerGradient: 'bg-gradient-to-br from-[#0C4A6E] via-[#075985] to-[#0369A1]',
    kickerText: 'text-sky-200',
    iconBox: 'bg-white/12 border-white/20 text-sky-100',
    stepBadge: 'bg-sky-50 text-sky-700',
    accentLine: 'bg-sky-200/70',
    Icon: CloudRain,
  },
  cold: {
    cardBorder: 'border-indigo-200/80',
    headerGradient: 'bg-gradient-to-br from-[#1E1B4B] via-[#282463] to-[#312E81]',
    kickerText: 'text-indigo-200',
    iconBox: 'bg-white/12 border-white/20 text-indigo-100',
    stepBadge: 'bg-indigo-50 text-indigo-700',
    accentLine: 'bg-indigo-200/70',
    Icon: Snowflake,
  },
  fog: {
    cardBorder: 'border-slate-200/90',
    headerGradient: 'bg-gradient-to-br from-[#1E293B] via-[#273549] to-[#334155]',
    kickerText: 'text-slate-300',
    iconBox: 'bg-white/12 border-white/20 text-slate-100',
    stepBadge: 'bg-slate-100 text-slate-700',
    accentLine: 'bg-slate-200',
    Icon: CloudFog,
  },
  heat: {
    cardBorder: 'border-amber-200/90',
    headerGradient: 'bg-gradient-to-br from-[#78350F] via-[#92400E] to-[#B45309]',
    kickerText: 'text-amber-200',
    iconBox: 'bg-white/12 border-white/20 text-amber-100',
    stepBadge: 'bg-amber-50 text-amber-700',
    accentLine: 'bg-amber-200/70',
    Icon: ThermometerSun,
  },
  wind: {
    cardBorder: 'border-amber-200/90',
    headerGradient: 'bg-gradient-to-br from-[#451A03] via-[#78350F] to-[#9A3412]',
    kickerText: 'text-amber-200',
    iconBox: 'bg-white/12 border-white/20 text-amber-100',
    stepBadge: 'bg-amber-50 text-amber-800',
    accentLine: 'bg-amber-200/70',
    Icon: Wind,
  },
  alert: {
    cardBorder: 'border-rose-200/90',
    headerGradient: 'bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#B91C1C]',
    kickerText: 'text-rose-200',
    iconBox: 'bg-white/12 border-white/20 text-rose-100',
    stepBadge: 'bg-rose-50 text-rose-700',
    accentLine: 'bg-rose-200/70',
    Icon: AlertTriangle,
  },
};

export const FarmerWeatherAdviceCard: React.FC<FarmerWeatherAdviceCardProps> = ({ advice }) => {
  const theme = TONE_THEME[advice.tone];
  const IconComp = theme.Icon;
  const StatusIcon = advice.tone === 'alert' ? AlertTriangle : CheckCircle2;
  const gridColsClass =
    advice.tips.length === 1
      ? 'md:grid-cols-1'
      : advice.tips.length === 2
      ? 'md:grid-cols-2'
      : 'md:grid-cols-3';

  return (
    <section aria-label="मौसम के अनुसार किसान सलाह">
      <article
        className={cn(
          'bg-white rounded-3xl border shadow-sm overflow-hidden transition-colors',
          theme.cardBorder
        )}
      >
        {/* High-Contrast Atmospheric Header (color adapts dynamically to weather tone) */}
        <div
          className={cn(
            'relative px-5 py-5 sm:px-7 sm:py-6 flex items-center justify-between gap-4 overflow-hidden',
            theme.headerGradient
          )}
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className={cn('inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide', theme.kickerText)}>
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{advice.statusLabel}</span>
              <span aria-hidden="true" className="opacity-60">·</span>
              <span className="opacity-90">किसान मार्गदर्शन</span>
            </div>
            <h2 className="text-lg sm:text-[22px] font-bold text-white leading-snug tracking-tight text-balance">
              {advice.title}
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

        {/* Crisp Editorial Summary Lead */}
        <div className="bg-white px-5 py-4.5 sm:px-7 sm:py-5">
          <p className="text-[14px] sm:text-[15.5px] text-gray-800 leading-relaxed font-medium">
            {advice.summary}
          </p>
        </div>

        {/* Architectural Hairline-Divided Action Grid */}
        <ol className={cn('grid grid-cols-1 gap-px bg-gray-100 border-t border-gray-100', gridColsClass)}>
          {advice.tips.map((tip, index) => (
            <li
              key={index}
              className="bg-white p-4.5 sm:p-5.5 flex md:flex-col items-start gap-3.5 md:gap-3"
            >
              <div className="flex items-center gap-2.5 md:w-full shrink-0">
                <span
                  className={cn(
                    'w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold tabular-nums',
                    theme.stepBadge
                  )}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className={cn('hidden md:block h-px flex-1', theme.accentLine)} aria-hidden="true" />
              </div>

              <p className="text-[13.5px] sm:text-sm text-gray-700 leading-relaxed">
                {tip}
              </p>
            </li>
          ))}
        </ol>

        {/* Quiet Utility Footer Band */}
        <div className="bg-slate-50/75 border-t border-gray-100 px-5 py-3.5 sm:px-7 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
          <p className="text-[11.5px] sm:text-xs text-gray-600 leading-relaxed">
            <span className="font-semibold text-gray-700">नोट: </span>
            {advice.disclaimer}
          </p>
        </div>
      </article>
    </section>
  );
};


