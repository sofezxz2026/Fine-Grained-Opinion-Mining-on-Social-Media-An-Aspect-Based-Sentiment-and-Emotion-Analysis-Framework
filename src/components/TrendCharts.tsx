import { useState } from 'react';
import { formatInteger, formatSignedDecimal } from '../utils/formatters';
import { EMOTION_META } from '../utils/lexicon';
import type { DailyTrendPoint, TrendRange } from '../utils/threadAnalyzer';

interface TrendChartsProps {
  days: DailyTrendPoint[];
  range: TrendRange;
  onRangeChange: (range: TrendRange) => void;
  hasDemoData: boolean;
  demoCount: number;
  onLoadDemoData: () => void;
  onRemoveDemoData: () => void;
}

export function TrendCharts({
  days,
  range,
  onRangeChange,
  hasDemoData,
  demoCount,
  onLoadDemoData,
  onRemoveDemoData,
}: TrendChartsProps) {
  const [hoveredLineIdx, setHoveredLineIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const activeLinePoint =
    hoveredLineIdx !== null && days[hoveredLineIdx] ? days[hoveredLineIdx] : null;
  const activeBarPoint =
    hoveredBarIdx !== null && days[hoveredBarIdx] ? days[hoveredBarIdx] : null;

  return (
    <section
      aria-label="Trends over time"
      data-testid="trends-over-time"
      className="bg-[#ffffff] rounded-[30px] border border-[#000000] p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#000000]">
        <div>
          <h2 className="font-display text-base font-bold text-[#000000]">
            Trends Over Time
          </h2>
          {hasDemoData && (
            <p className="mt-0.5 text-xs text-[#5c4ade] font-bold">
              Demo data active ({formatInteger(demoCount)} sample posts across 30 days)
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            role="group"
            aria-label="Trend time range"
            className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#e9e9e9] p-0.5"
          >
            {(
              [
                { id: '7d', label: 'Last 7 days' },
                { id: '30d', label: 'Last 30 days' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onRangeChange(opt.id)}
                className={`px-3 py-1 text-xs font-bold uppercase tracking-[0.032em] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#000000] ${
                  range === opt.id
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'text-[#000000] hover:bg-[#ffffff]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {!hasDemoData ? (
            <button
              type="button"
              onClick={onLoadDemoData}
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Load demo data
            </button>
          ) : (
            <button
              type="button"
              onClick={onRemoveDemoData}
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#fb4903] hover:text-[#ffffff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Remove demo data
            </button>
          )}
        </div>
      </div>

      {days.length < 2 ? (
        <div
          data-testid="trends-empty-message"
          className="mt-4 rounded-[20px] border border-[#000000] bg-[#dceeff] px-4 py-6 text-center"
        >
          <p className="text-sm font-bold text-[#000000]">
            At least two different days of saved posts are needed to plot daily trends.
          </p>
          <p className="mt-1 text-xs font-medium text-[#000000]/80">
            Currently {formatInteger(days.length)}{' '}
            {days.length === 1 ? 'day is' : 'days are'} present in this range. Save posts across multiple days or load the 30-day demo dataset to explore daily sentiment and emotion charts.
          </p>
          {!hasDemoData && (
            <button
              type="button"
              onClick={onLoadDemoData}
              className="mt-3 rounded-full border border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Load 30-day demo data
            </button>
          )}
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart 1: Daily Net Sentiment Score Line Chart */}
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.032em] text-[#000000]">
                Daily Net Sentiment Score
              </h3>
              <span className="text-xs font-bold text-[#000000]/75 font-mono-num min-h-[16px]">
                {activeLinePoint
                  ? `${activeLinePoint.fullDateLabel}: ${formatSignedDecimal(
                      activeLinePoint.avgScore,
                      2
                    )} (${formatInteger(activeLinePoint.count)} ${
                      activeLinePoint.count === 1 ? 'post' : 'posts'
                    })`
                  : `${formatInteger(days.length)} days`}
              </span>
            </div>

            <DailySentimentLineChart
              days={days}
              hoveredIdx={hoveredLineIdx}
              onHoverChange={setHoveredLineIdx}
            />
          </div>

          {/* Chart 2: Daily Emotions Stacked Chart */}
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.032em] text-[#000000]">
                Emotions Per Day (100% stacked)
              </h3>
              <span
                className={`text-xs font-bold text-[#000000]/75 min-h-[16px] truncate ${
                  activeBarPoint ? 'font-mono-num' : ''
                }`}
              >
                {activeBarPoint
                  ? `${activeBarPoint.fullDateLabel}: ${[...activeBarPoint.emotions]
                      .filter((e) => e.percentage > 0)
                      .sort((a, b) => b.percentage - a.percentage)
                      .slice(0, 2)
                      .map((e) => `${e.label} ${e.percentage}%`)
                      .join(', ')}`
                  : 'Hover or focus a day bar'}
              </span>
            </div>

            <DailyEmotionsStackedChart
              days={days}
              hoveredIdx={hoveredBarIdx}
              onHoverChange={setHoveredBarIdx}
            />

            <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-medium text-[#000000]">
              {EMOTION_META.map((em) => (
                <span key={em.key} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full border border-[#000000] shrink-0"
                    style={{ backgroundColor: em.color }}
                  />
                  <span>{em.label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function DailySentimentLineChart({
  days,
  hoveredIdx,
  onHoverChange,
}: {
  days: DailyTrendPoint[];
  hoveredIdx: number | null;
  onHoverChange: (idx: number | null) => void;
}) {
  const W = 540;
  const H = 200;
  const PAD_L = 42;
  const PAD_R = 16;
  const PAD_T = 14;
  const PAD_B = 28;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xAt = (idx: number) =>
    days.length <= 1 ? PAD_L + plotW / 2 : PAD_L + (idx / (days.length - 1)) * plotW;
  const yAt = (score: number) => {
    const clamped = Math.max(-1, Math.min(1, score));
    return PAD_T + ((1 - clamped) / 2) * plotH;
  };

  const pointsAttr = days
    .map((d, idx) => `${xAt(idx).toFixed(1)},${yAt(d.avgScore).toFixed(1)}`)
    .join(' ');

  const xLabelStep = days.length > 14 ? Math.ceil(days.length / 6) : days.length > 8 ? 2 : 1;

  return (
    <div className="rounded-[20px] border border-[#000000] bg-[#dceeff]/50 p-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Line chart of daily net sentiment score from minus 1 to plus 1"
        data-testid="daily-sentiment-line-chart"
        className="w-full h-auto overflow-visible"
      >
        {[1, 0.5, 0, -0.5, -1].map((tick) => {
          const y = yAt(tick);
          const isZero = tick === 0;
          return (
            <g key={tick}>
              <line
                x1={PAD_L}
                y1={y}
                x2={W - PAD_R}
                y2={y}
                stroke={isZero ? '#000000' : '#94A3B8'}
                strokeWidth={isZero ? 1.25 : 1}
                strokeDasharray={isZero ? undefined : '3 3'}
              />
              <text
                x={PAD_L - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-[#000000] text-[10px] font-mono-num"
              >
                {formatSignedDecimal(tick, 1)}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#5c4ade"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={pointsAttr}
        />

        {days.map((d, idx) => {
          const cx = xAt(idx);
          const cy = yAt(d.avgScore);
          const dotColor =
            d.avgScore >= 0.1 ? '#1D6B42' : d.avgScore <= -0.1 ? '#B43426' : '#9A6710';
          const isActive = hoveredIdx === idx;
          const showLabel =
            idx === 0 || idx === days.length - 1 || idx % xLabelStep === 0;

          return (
            <g key={d.dateKey}>
              {showLabel && (
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  className="fill-[#000000] text-[10px]"
                >
                  {d.label}
                </text>
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isActive ? 5.5 : 4}
                fill={dotColor}
                stroke="#000000"
                strokeWidth={1.25}
              />
              <circle
                cx={cx}
                cy={cy}
                r={12}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${d.fullDateLabel}: net sentiment ${formatSignedDecimal(
                  d.avgScore,
                  2
                )} across ${d.count} posts`}
                onMouseEnter={() => onHoverChange(idx)}
                onMouseLeave={() => onHoverChange(null)}
                onFocus={() => onHoverChange(idx)}
                onBlur={() => onHoverChange(null)}
                className="cursor-pointer focus:outline-none"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DailyEmotionsStackedChart({
  days,
  hoveredIdx,
  onHoverChange,
}: {
  days: DailyTrendPoint[];
  hoveredIdx: number | null;
  onHoverChange: (idx: number | null) => void;
}) {
  const W = 540;
  const H = 200;
  const PAD_L = 38;
  const PAD_R = 12;
  const PAD_T = 14;
  const PAD_B = 28;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const slotW = plotW / days.length;
  const barW = Math.max(4, Math.min(26, slotW * 0.72));
  const xLabelStep = days.length > 14 ? Math.ceil(days.length / 6) : days.length > 8 ? 2 : 1;

  return (
    <div className="rounded-[20px] border border-[#000000] bg-[#e9ccff]/40 p-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Stacked bar chart of daily emotion percentages summing to 100 percent"
        data-testid="daily-emotions-stacked-chart"
        className="w-full h-auto overflow-visible"
      >
        {[100, 50, 0].map((pct) => {
          const y = PAD_T + ((100 - pct) / 100) * plotH;
          return (
            <g key={pct}>
              <line
                x1={PAD_L}
                y1={y}
                x2={W - PAD_R}
                y2={y}
                stroke={pct === 0 ? '#94A3B8' : '#E2E8F0'}
                strokeWidth={1}
                strokeDasharray={pct === 0 ? undefined : '3 3'}
              />
              <text
                x={PAD_L - 6}
                y={y + 3.5}
                textAnchor="end"
                className="fill-[#000000] text-[10px] font-mono-num"
              >
                {pct}%
              </text>
            </g>
          );
        })}

        {days.map((d, idx) => {
          const xCenter = PAD_L + idx * slotW + slotW / 2;
          const x = xCenter - barW / 2;
          let yCursor = PAD_T + plotH;
          const isActive = hoveredIdx === idx;
          const showLabel =
            idx === 0 || idx === days.length - 1 || idx % xLabelStep === 0;

          return (
            <g key={d.dateKey}>
              {showLabel && (
                <text
                  x={xCenter}
                  y={H - 8}
                  textAnchor="middle"
                  className="fill-[#000000] text-[10px]"
                >
                  {d.label}
                </text>
              )}

              {d.emotions.map((em) => {
                if (em.percentage <= 0) return null;
                const segH = (em.percentage / 100) * plotH;
                yCursor -= segH;
                return (
                  <rect
                    key={em.key}
                    x={x}
                    y={yCursor}
                    width={barW}
                    height={Math.max(0.5, segH)}
                    fill={em.color}
                    opacity={hoveredIdx === null || isActive ? 1 : 0.65}
                  />
                );
              })}

              <rect
                x={PAD_L + idx * slotW}
                y={PAD_T}
                width={slotW}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${d.fullDateLabel}: ${d.emotions
                  .filter((e) => e.percentage > 0)
                  .map((e) => `${e.label} ${e.percentage}%`)
                  .join(', ')}`}
                onMouseEnter={() => onHoverChange(idx)}
                onMouseLeave={() => onHoverChange(null)}
                onFocus={() => onHoverChange(idx)}
                onBlur={() => onHoverChange(null)}
                className="cursor-pointer focus:outline-none"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
