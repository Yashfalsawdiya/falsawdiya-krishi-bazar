import React from 'react';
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
} from 'lucide-react';
import type { SimpleWeatherSummary, WeatherSummaryTone } from '../../utils/agriWeatherEngine';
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
    Icon: Sun,
  },
  rain: {
    cardBorder: 'border-sky-200/80',
    headerGradient: 'bg-gradient-to-br from-[#0C4A6E] via-[#075985] to-[#0369A1]',
    kickerText: 'text-sky-200',
    iconBox: 'bg-white/12 border-white/20 text-sky-100',
    stepBadge: 'bg-sky-50 text-sky-700',
    weekLabel: 'text-sky-800',
    Icon: CloudRain,
  },
  cold: {
    cardBorder: 'border-indigo-200/80',
    headerGradient: 'bg-gradient-to-br from-[#1E1B4B] via-[#282463] to-[#312E81]',
    kickerText: 'text-indigo-200',
    iconBox: 'bg-white/12 border-white/20 text-indigo-100',
    stepBadge: 'bg-indigo-50 text-indigo-700',
    weekLabel: 'text-indigo-800',
    Icon: Snowflake,
  },
  fog: {
    cardBorder: 'border-slate-200/90',
    headerGradient: 'bg-gradient-to-br from-[#1E293B] via-[#273549] to-[#334155]',
    kickerText: 'text-slate-300',
    iconBox: 'bg-white/12 border-white/20 text-slate-100',
    stepBadge: 'bg-slate-100 text-slate-700',
    weekLabel: 'text-slate-800',
    Icon: CloudFog,
  },
  heat: {
    cardBorder: 'border-amber-200/90',
    headerGradient: 'bg-gradient-to-br from-[#78350F] via-[#92400E] to-[#B45309]',
    kickerText: 'text-amber-200',
    iconBox: 'bg-white/12 border-white/20 text-amber-100',
    stepBadge: 'bg-amber-50 text-amber-700',
    weekLabel: 'text-amber-800',
    Icon: ThermometerSun,
  },
  wind: {
    cardBorder: 'border-amber-200/90',
    headerGradient: 'bg-gradient-to-br from-[#451A03] via-[#78350F] to-[#9A3412]',
    kickerText: 'text-amber-200',
    iconBox: 'bg-white/12 border-white/20 text-amber-100',
    stepBadge: 'bg-amber-50 text-amber-800',
    weekLabel: 'text-amber-800',
    Icon: Wind,
  },
  alert: {
    cardBorder: 'border-rose-200/90',
    headerGradient: 'bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#B91C1C]',
    kickerText: 'text-rose-200',
    iconBox: 'bg-white/12 border-white/20 text-rose-100',
    stepBadge: 'bg-rose-50 text-rose-700',
    weekLabel: 'text-rose-800',
    Icon: AlertTriangle,
  },
};

export const SimpleWeatherSummaryCard: React.FC<SimpleWeatherSummaryCardProps> = ({ summary }) => {
  const theme = TONE_THEME[summary.tone];
  const IconComp = theme.Icon;
  const StatusIcon = summary.tone === 'alert' ? AlertTriangle : CheckCircle2;
  const todayDateLabel = formatHindiDate(new Date());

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

        {/* Lead Today Summary */}
        <div className="bg-white px-5 py-4.5 sm:px-7 sm:py-5 border-b border-gray-100">
          <p className="text-[14px] sm:text-[15.5px] text-gray-800 leading-relaxed font-medium">
            {summary.todayLead}
          </p>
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
