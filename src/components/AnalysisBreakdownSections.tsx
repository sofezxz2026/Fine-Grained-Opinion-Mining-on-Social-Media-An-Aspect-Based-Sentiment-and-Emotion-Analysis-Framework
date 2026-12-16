import type React from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import {
  formatEnglishDateTime,
  formatInteger,
  formatSignedDecimal,
} from '../utils/formatters';
import type { SentimentLabel } from '../utils/lexicon';
import type { BatchPipelineItem } from '../utils/pipelineTypes';
import type {
  EmotionScore,
  SentimentAnalysisResult,
} from '../utils/sentimentEngine';
import { SentimentBadge, sentimentTextColor } from './SentimentBadge';

function isSafeHttpUrl(raw?: string): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface BreakdownAspectRow {
  aspect: string;
  subtitle: string;
  score: number;
  sentiment: SentimentLabel;
}

export interface BreakdownItem {
  id: string;
  analysis: SentimentAnalysisResult;
  itemTestId?: string;
  platformBadge?: string;
  authorLabel?: string;
  publishedAt?: string;
  views?: number;
  postUrl?: string;
  badgeNote?: string;
}

export interface AnalysisBreakdownSectionsProps {
  // Section 1: Sentiment Summary
  summaryTitle: string;
  summaryAriaLabel?: string;
  summaryTestId?: string;
  overallSentiment: SentimentLabel;
  scoreLabel: string;
  dominantEmotion: string | null;
  percentages: {
    positive: number;
    neutral: number;
    mixed: number;
    negative: number;
  };
  counts?: {
    positive: number;
    neutral: number;
    mixed: number;
    negative: number;
  };
  summaryMeta?: React.ReactNode;
  headerActions?: React.ReactNode;
  headerNotice?: React.ReactNode;

  // Section 2: Emotions
  emotionsTitle: string;
  emotionsAriaLabel?: string;
  emotionsTestId?: string;
  emotions: EmotionScore[];

  // Section 3: Aspects
  aspectsTitle: string;
  aspectsAriaLabel?: string;
  aspects: BreakdownAspectRow[];
  emptyAspectsMessage: string;
  aspectFilter: string;
  onAspectFilterChange: (aspect: string) => void;

  // Section 4: Breakdown
  breakdownTitle: string;
  breakdownAriaLabel?: string;
  items: BreakdownItem[];
  sentimentFilter: 'All' | SentimentLabel;
  onSentimentFilterChange: (filter: 'All' | SentimentLabel) => void;
  batchLookup?: Map<string, BatchPipelineItem>;
  batchLoading?: boolean;
  batchError?: string | null;
  batchLimitNote?: string | null;
  emptyItemsMessage?: string;
  onInspectItem?: (item: BreakdownItem) => void;
  inspectButtonLabel?: string;
  onSaveItem?: (item: BreakdownItem) => void;
  saveButtonLabel?: string;
}

export function AnalysisBreakdownSections({
  summaryTitle,
  summaryAriaLabel,
  summaryTestId,
  overallSentiment,
  scoreLabel,
  dominantEmotion,
  percentages,
  counts,
  summaryMeta,
  headerActions,
  headerNotice,
  emotionsTitle,
  emotionsAriaLabel,
  emotionsTestId,
  emotions,
  aspectsTitle,
  aspectsAriaLabel,
  aspects,
  emptyAspectsMessage,
  aspectFilter,
  onAspectFilterChange,
  breakdownTitle,
  breakdownAriaLabel,
  items,
  sentimentFilter,
  onSentimentFilterChange,
  batchLookup,
  batchLoading = false,
  batchError = null,
  batchLimitNote = null,
  emptyItemsMessage = 'No items match the active filter.',
  onInspectItem,
  inspectButtonLabel = 'Inspect in Analyze',
  onSaveItem,
  saveButtonLabel = 'Save',
}: AnalysisBreakdownSectionsProps) {
  const filteredItems = items.filter((item) => {
    if (
      sentimentFilter !== 'All' &&
      item.analysis.overallSentiment !== sentimentFilter
    ) {
      return false;
    }
    if (
      aspectFilter !== 'All' &&
      !item.analysis.aspects.some((a) => a.aspect === aspectFilter)
    ) {
      return false;
    }
    return true;
  });

  return (
    <>
      {/* Section 1: Sentiment Summary Card */}
      <section
        aria-label={summaryAriaLabel || summaryTitle}
        data-testid={summaryTestId}
        className="bg-[#ffffff] rounded-[30px] border border-[#000000] p-6"
      >
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#000000]">
              {summaryTitle}
            </h2>
            {summaryMeta && <div className="mt-1.5">{summaryMeta}</div>}
            <div className="mt-2 flex items-baseline gap-2.5 flex-wrap">
              <span
                className={`font-display text-3xl font-extrabold tracking-tight ${sentimentTextColor(
                  overallSentiment
                )}`}
              >
                {overallSentiment}
              </span>
              <span className="text-sm font-bold text-[#000000]/75 font-mono-num">
                {scoreLabel}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 flex-wrap justify-end">
            {dominantEmotion && (
              <div className="rounded-[16px] border border-[#000000] bg-[#dceeff] px-3.5 py-2 text-right">
                <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/75">
                  Top Emotion
                </span>
                <span className="text-sm font-bold text-[#000000]">
                  {dominantEmotion}
                </span>
              </div>
            )}
            {headerActions}
          </div>
        </div>

        {headerNotice && <div className="mt-3">{headerNotice}</div>}

        {/* Stacked sentiment bar */}
        <div className="mt-4">
          <div className="h-3 w-full rounded-full border border-[#000000] bg-[#e9e9e9] overflow-hidden flex">
            {percentages.positive > 0 && (
              <div
                style={{ width: `${percentages.positive}%` }}
                className="bg-[#1D6B42] h-full"
              />
            )}
            {percentages.neutral > 0 && (
              <div
                style={{ width: `${percentages.neutral}%` }}
                className="bg-slate-400 h-full"
              />
            )}
            {percentages.mixed > 0 && (
              <div
                style={{ width: `${percentages.mixed}%` }}
                className="bg-[#D99B26] h-full"
              />
            )}
            {percentages.negative > 0 && (
              <div
                style={{ width: `${percentages.negative}%` }}
                className="bg-[#B43426] h-full"
              />
            )}
          </div>
          <div className="mt-2.5 flex items-center gap-4 text-xs text-[#000000] tabular-nums flex-wrap">
            <span>
              <strong className="text-[#14532D] font-bold">
                {counts ? `${formatInteger(counts.positive)} ` : ''}
              </strong>
              Positive ({percentages.positive}%)
            </span>
            <span>
              <strong className="text-[#000000] font-bold">
                {counts ? `${formatInteger(counts.neutral)} ` : ''}
              </strong>
              Neutral ({percentages.neutral}%)
            </span>
            <span>
              <strong className="text-[#92400E] font-bold">
                {counts ? `${formatInteger(counts.mixed)} ` : ''}
              </strong>
              Mixed ({percentages.mixed}%)
            </span>
            <span>
              <strong className="text-[#B43426] font-bold">
                {counts ? `${formatInteger(counts.negative)} ` : ''}
              </strong>
              Negative ({percentages.negative}%)
            </span>
          </div>
        </div>
      </section>

      {/* Section 2: Emotions */}
      <section
        aria-label={emotionsAriaLabel || emotionsTitle}
        data-testid={emotionsTestId}
        className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
      >
        <h2 className="font-display text-base font-bold text-[#000000] pb-3 border-b border-[#000000]">
          {emotionsTitle}
        </h2>
        <div className="mt-3.5 space-y-2.5">
          {emotions.map((em) => (
            <div
              key={em.key}
              className="grid grid-cols-[124px_1fr_42px] items-center gap-3 text-[13px]"
            >
              <div className="flex items-center gap-2 font-medium text-[#000000] truncate">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full border border-[#000000] shrink-0"
                  style={{ backgroundColor: em.color }}
                />
                <span className="truncate">{em.label}</span>
              </div>
              <div className="h-2.5 rounded-full border border-[#000000] bg-[#e9e9e9] overflow-hidden">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${em.percentage}%`,
                    backgroundColor: em.color,
                  }}
                />
              </div>
              <span className="text-right text-[#000000] font-mono-num font-bold">
                {em.percentage}%
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Aspects */}
      <section
        aria-label={aspectsAriaLabel || aspectsTitle}
        className="bg-[#dceeff] rounded-[24px] border border-[#000000] p-6"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#000000]">
          <h2 className="font-display text-base font-bold text-[#000000]">
            {aspectsTitle}
          </h2>
          {aspectFilter !== 'All' && (
            <button
              type="button"
              onClick={() => onAspectFilterChange('All')}
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] cursor-pointer"
            >
              Clear aspect filter
            </button>
          )}
        </div>

        {aspects.length === 0 ? (
          <p className="mt-3 text-sm text-[#000000]/75">
            {emptyAspectsMessage}
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {aspects.map((asp) => {
              const isSelected = aspectFilter === asp.aspect;
              return (
                <div
                  key={asp.aspect}
                  className={`py-2.5 px-3.5 rounded-[16px] border border-[#000000] flex items-center justify-between gap-4 transition-colors ${
                    isSelected ? 'bg-[#ffd731]' : 'bg-[#ffffff]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onAspectFilterChange(isSelected ? 'All' : asp.aspect)
                    }
                    className="text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#000000]">
                        {asp.aspect}
                      </span>
                      <span className="text-xs text-[#000000]/75 font-mono-num">
                        {asp.subtitle}
                      </span>
                    </div>
                  </button>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-bold text-[#000000] font-mono-num">
                      {formatSignedDecimal(asp.score, 2)}
                    </span>
                    <SentimentBadge sentiment={asp.sentiment} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 4: Individual Items Breakdown */}
      <section
        aria-label={breakdownAriaLabel || breakdownTitle}
        className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
      >
        <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-[#000000]">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-base font-bold text-[#000000]">
              {breakdownTitle} ({filteredItems.length})
            </h2>
            {batchLoading && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#000000] bg-[#ffd731] px-2.5 py-0.5 text-xs font-bold text-[#000000]"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Running Transformer &amp; NLTK...
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter items by sentiment"
            className="flex items-center gap-1 rounded-full border border-[#000000] bg-[#e9e9e9] p-0.5 flex-wrap"
          >
            {(['All', 'Positive', 'Neutral', 'Mixed', 'Negative'] as const).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onSentimentFilterChange(f)}
                  className={`px-2.5 py-1 text-xs font-bold uppercase tracking-[0.032em] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sentimentFilter === f
                      ? 'bg-[#000000] text-[#ffffff]'
                      : 'text-[#000000] hover:bg-[#ffffff]'
                  }`}
                >
                  {f}
                </button>
              )
            )}
          </div>
        </div>

        {batchLimitNote && (
          <p className="mt-2.5 text-xs font-medium text-[#000000]/75">
            {batchLimitNote}
          </p>
        )}

        {batchError && (
          <p className="mt-2.5 text-xs font-bold text-[#B43426]">{batchError}</p>
        )}

        {filteredItems.length === 0 ? (
          <p className="mt-4 text-sm text-[#000000]/75">{emptyItemsMessage}</p>
        ) : (
          <div className="mt-3 divide-y divide-[#000000]/15">
            {filteredItems.map((item) => {
              const batchInfo = batchLookup?.get(item.analysis.text);
              const hasMeta = Boolean(
                item.platformBadge ||
                  item.authorLabel ||
                  item.publishedAt ||
                  item.views !== undefined ||
                  isSafeHttpUrl(item.postUrl) ||
                  item.badgeNote
              );
              return (
                <article
                  key={item.id}
                  data-testid={item.itemTestId}
                  className="py-3.5 first:pt-2 last:pb-0"
                >
                  {hasMeta && (
                    <div className="mb-1.5 flex items-center gap-2 flex-wrap text-xs text-[#000000]/70">
                      {item.platformBadge && (
                        <span className="rounded-full border border-[#000000] bg-[#dceeff] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.032em] text-[#000000]">
                          {item.platformBadge}
                        </span>
                      )}
                      {item.badgeNote && (
                        <span className="rounded-full border border-[#000000] bg-[#ffd731] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.032em] text-[#000000]">
                          {item.badgeNote}
                        </span>
                      )}
                      {item.authorLabel && (
                        <span className="font-bold text-[#000000]">
                          {item.authorLabel}
                        </span>
                      )}
                      {item.publishedAt && (
                        <span className="font-mono-num">
                          {formatEnglishDateTime(item.publishedAt)}
                        </span>
                      )}
                      {item.views !== undefined && (
                        <span className="font-mono-num">
                          · {formatInteger(item.views)} views
                        </span>
                      )}
                      {isSafeHttpUrl(item.postUrl) && (
                        <a
                          href={item.postUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#000000] underline"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm text-[#000000] leading-relaxed">
                      {item.analysis.text}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-[#000000] font-mono-num">
                        {formatSignedDecimal(item.analysis.score, 2)}
                      </span>
                      <SentimentBadge sentiment={item.analysis.overallSentiment} />
                    </div>
                  </div>

                  {batchInfo && (
                    <div className="mt-1.5 flex items-center gap-2.5 flex-wrap text-xs text-[#000000]/75 font-mono-num">
                      {batchInfo.transformer && (
                        <span>
                          Transformer:{' '}
                          <span
                            className={`font-bold ${sentimentTextColor(
                              batchInfo.transformer.sentiment
                            )}`}
                          >
                            {batchInfo.transformer.sentiment}
                          </span>{' '}
                          ({formatSignedDecimal(batchInfo.transformer.score, 2)})
                        </span>
                      )}
                      <span>
                        · VADER {formatSignedDecimal(batchInfo.nltk.vader.compound, 2)}
                      </span>
                      <span>
                        · TextBlob {formatSignedDecimal(batchInfo.textblob.polarity, 2)}
                      </span>
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-between gap-3 flex-wrap text-xs text-[#000000]/75">
                    <div className="flex items-center gap-2 flex-wrap">
                      {item.analysis.aspects.length > 0 ? (
                        item.analysis.aspects.map((a) => (
                          <span
                            key={a.aspect}
                            className="inline-flex items-center gap-1.5"
                          >
                            <span className="font-bold text-[#000000]">
                              {a.aspect}:
                            </span>
                            <span
                              className={`font-bold ${sentimentTextColor(a.sentiment)}`}
                            >
                              {a.sentiment}
                            </span>
                          </span>
                        ))
                      ) : (
                        <span>General statement</span>
                      )}
                      {item.analysis.dominantEmotion && (
                        <span>· {item.analysis.dominantEmotion}</span>
                      )}
                    </div>

                    {(onInspectItem || onSaveItem) && (
                      <div className="flex items-center gap-2 shrink-0">
                        {onInspectItem && (
                          <button
                            type="button"
                            onClick={() => onInspectItem(item)}
                            className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                          >
                            {inspectButtonLabel}
                          </button>
                        )}
                        {onSaveItem && (
                          <button
                            type="button"
                            onClick={() => onSaveItem(item)}
                            className="rounded-full border border-[#000000] bg-[#dceeff] px-3 py-1 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#55db9c] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                          >
                            {saveButtonLabel}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
