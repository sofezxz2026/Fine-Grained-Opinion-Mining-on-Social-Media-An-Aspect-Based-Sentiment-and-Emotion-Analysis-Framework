import { useMemo, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import {
  buildTrackerHistoryCsv,
  buildTrackerHistoryPdfBytes,
  triggerFileDownload,
} from '../utils/exporters';
import {
  formatEnglishDateTime,
  formatInteger,
  formatSignedDecimal,
  normalizePercentagesTo100,
} from '../utils/formatters';
import type { SentimentLabel } from '../utils/lexicon';
import type { SocialPlatform } from '../utils/sentimentEngine';
import {
  aggregateCollection,
  buildDailyTrends,
  type SavedPostEntry,
  type TrendRange,
} from '../utils/threadAnalyzer';
import { ConfirmDialog } from './ConfirmDialog';
import { SentimentBadge, sentimentTextColor } from './SentimentBadge';
import { TrendCharts } from './TrendCharts';

interface TrackerViewProps {
  entries: SavedPostEntry[];
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onRestoreDemo: () => void;
  onLoadDemoData: () => void;
  onRemoveDemoData: () => void;
  onInspectEntry: (entry: SavedPostEntry) => void;
  onGoToAnalyze: () => void;
}

export function TrackerView({
  entries,
  onDeleteEntry,
  onClearAll,
  onRestoreDemo,
  onLoadDemoData,
  onRemoveDemoData,
  onInspectEntry,
  onGoToAnalyze,
}: TrackerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'All' | SocialPlatform>('All');
  const [sentimentFilter, setSentimentFilter] = useState<'All' | SentimentLabel>('All');
  const [aspectFilter, setAspectFilter] = useState<string>('All');
  const [trendRange, setTrendRange] = useState<TrendRange>('30d');

  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<SavedPostEntry | null>(
    null
  );
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const feedSummary = useMemo(
    () => aggregateCollection(entries.map((e) => e.result)),
    [entries]
  );

  const trendsData = useMemo(
    () => buildDailyTrends(entries, trendRange),
    [entries, trendRange]
  );

  const demoEntriesCount = useMemo(
    () => entries.filter((e) => e.isDemo).length,
    [entries]
  );

  const availablePlatforms = useMemo(() => {
    const set = new Set<SocialPlatform>();
    for (const e of entries) set.add(e.result.platform);
    return Array.from(set);
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (
        platformFilter !== 'All' &&
        entry.result.platform !== platformFilter
      ) {
        return false;
      }
      if (
        sentimentFilter !== 'All' &&
        entry.result.overallSentiment !== sentimentFilter
      ) {
        return false;
      }
      if (
        aspectFilter !== 'All' &&
        !entry.result.aspects.some((a) => a.aspect === aspectFilter)
      ) {
        return false;
      }
      if (q) {
        const matchesText = entry.result.text.toLowerCase().includes(q);
        const matchesAspect = entry.result.aspects.some((a) =>
          a.aspect.toLowerCase().includes(q)
        );
        if (!matchesText && !matchesAspect) return false;
      }
      return true;
    });
  }, [entries, platformFilter, sentimentFilter, aspectFilter, searchQuery]);

  const topAspect = feedSummary.topRepeatedAspect;

  const handleExportCsv = () => {
    const csv = buildTrackerHistoryCsv(filteredEntries);
    triggerFileDownload('absa-tracker-history.csv', csv, 'text/csv;charset=utf-8;');
  };

  const handleExportPdf = () => {
    const filteredSummary = aggregateCollection(
      filteredEntries.map((e) => e.result)
    );
    const pdfBytes = buildTrackerHistoryPdfBytes(filteredEntries, filteredSummary);
    triggerFileDownload('absa-tracker-history.pdf', pdfBytes, 'application/pdf');
  };

  if (entries.length === 0) {
    return (
      <section className="bg-[#dceeff] rounded-[30px] border border-[#000000] p-10 text-center">
        <h2 className="font-display text-lg font-bold text-[#000000]">
          No tracked posts yet
        </h2>
        <p className="mt-2 text-sm font-medium text-[#000000]/80 max-w-md mx-auto">
          Analyze a post or comment thread and save it, or load 30 days of demo data to explore daily sentiment and emotion trends.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={onGoToAnalyze}
            className="rounded-full border border-[#000000] bg-[#000000] px-4 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            Analyze a post
          </button>
          <button
            type="button"
            onClick={onLoadDemoData}
            className="rounded-full border border-[#000000] bg-[#ffffff] px-4 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            Load demo data
          </button>
          <button
            type="button"
            onClick={onRestoreDemo}
            className="rounded-full border border-[#000000] bg-[#e9ccff] px-4 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffffff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            Load sample feed
          </button>
        </div>
      </section>
    );
  }

  const avgScoreFormatted = formatSignedDecimal(feedSummary.avgScore, 2);

  return (
    <div className="space-y-6">
      {/* Top 4-column Summary Strip — Multi-color Slush Sticker Cards */}
      <section
        aria-label="Feed overview metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-[#dceeff] rounded-[24px] border border-[#000000] p-5">
          <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/75">
            Tracked Posts
          </span>
          <span
            data-testid="tracker-total-count"
            className="mt-2 block font-mono-num text-2xl sm:text-3xl font-bold text-[#000000]"
          >
            {formatInteger(feedSummary.total)}
          </span>
        </div>

        <div className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-5">
          <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/75">
            Net Feed Score
          </span>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span
              className={`font-mono-num text-2xl sm:text-3xl font-bold ${sentimentTextColor(
                feedSummary.overallSentiment
              )}`}
            >
              {avgScoreFormatted}
            </span>
            <span className="text-xs font-bold uppercase tracking-[0.032em] text-[#000000]/75">
              {feedSummary.overallSentiment}
            </span>
          </div>
        </div>

        <div className="bg-[#e9ccff] rounded-[24px] border border-[#000000] p-5">
          <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/75">
            Top Aspect
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              data-testid="tracker-top-aspect"
              className={`font-display font-bold text-[#000000] leading-snug ${
                topAspect ? 'text-xl truncate' : 'text-sm sm:text-base'
              }`}
            >
              {topAspect ? topAspect.aspect : 'No repeated aspect yet'}
            </span>
            {topAspect && (
              <span className="text-xs font-bold text-[#000000] font-mono-num shrink-0">
                {formatInteger(topAspect.mentions)}x
              </span>
            )}
          </div>
        </div>

        <div className="bg-[#5c4ade] rounded-[24px] border border-[#000000] p-5 text-[#ffffff]">
          <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#ffffff]/80">
            Dominant Emotion
          </span>
          <span className="mt-2 block font-display text-xl font-bold text-[#ffffff] truncate">
            {feedSummary.dominantEmotion ?? 'Mild / Neutral'}
          </span>
        </div>
      </section>

      {/* Trends Over Time (Line + Stacked Emotions + 7d/30d/All + Demo Controls) */}
      <TrendCharts
        days={trendsData.days}
        range={trendRange}
        onRangeChange={setTrendRange}
        hasDemoData={demoEntriesCount > 0}
        demoCount={demoEntriesCount}
        onLoadDemoData={onLoadDemoData}
        onRemoveDemoData={onRemoveDemoData}
      />

      {/* Two-Column Analytics Row: Aspect Matrix + Emotion Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Feed aspect sentiment matrix"
          className="lg:col-span-7 bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#000000]">
            <h2 className="font-display text-base font-bold text-[#000000]">
              Aspect Sentiment Matrix
            </h2>
            {aspectFilter !== 'All' ? (
              <button
                type="button"
                onClick={() => setAspectFilter('All')}
                className="rounded-full border border-[#000000] bg-[#ffd731] px-3 py-1 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffffff] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
              >
                Show all aspects
              </button>
            ) : (
              <span className="text-xs font-medium text-[#000000]/70">
                Click an aspect to filter
              </span>
            )}
          </div>

          {feedSummary.aspects.length === 0 ? (
            <p className="mt-3 text-sm text-[#000000]/75">
              No product or service aspects detected across the tracked posts yet.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {feedSummary.aspects.map((asp) => {
                const [posW, neuW, mixW, negW] = normalizePercentagesTo100(
                  [asp.positive, asp.neutral, asp.mixed, asp.negative],
                  1
                );
                const selected = aspectFilter === asp.aspect;

                return (
                  <div
                    key={asp.aspect}
                    className={`py-2.5 px-3.5 rounded-[16px] border transition-colors flex items-center justify-between gap-4 ${
                      selected
                        ? 'border-[#000000] bg-[#ffd731]'
                        : 'border-[#000000]/20 bg-[#ffffff] hover:border-[#000000]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setAspectFilter(selected ? 'All' : asp.aspect)
                      }
                      className="text-left min-w-[155px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                    >
                      <span className="block text-sm font-bold text-[#000000]">
                        {asp.aspect}
                      </span>
                      <span className="block text-xs text-[#000000]/75 tabular-nums">
                        {formatInteger(asp.mentions)}{' '}
                        {asp.mentions === 1 ? 'post' : 'posts'} ·{' '}
                        {asp.positive}+ / {asp.neutral}= / {asp.mixed}~ / {asp.negative}-
                      </span>
                    </button>

                    <div className="flex-1 max-w-[200px] hidden sm:block">
                      <div className="h-2.5 rounded-full border border-[#000000] bg-[#e9e9e9] overflow-hidden flex">
                        {posW > 0 && (
                          <div
                            style={{ width: `${posW}%` }}
                            className="bg-[#1D6B42] h-full"
                          />
                        )}
                        {neuW > 0 && (
                          <div
                            style={{ width: `${neuW}%` }}
                            className="bg-slate-400 h-full"
                          />
                        )}
                        {mixW > 0 && (
                          <div
                            style={{ width: `${mixW}%` }}
                            className="bg-[#D99B26] h-full"
                          />
                        )}
                        {negW > 0 && (
                          <div
                            style={{ width: `${negW}%` }}
                            className="bg-[#B43426] h-full"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-bold text-[#000000] tabular-nums">
                        {formatSignedDecimal(asp.avgScore, 2)}
                      </span>
                      <SentimentBadge sentiment={asp.dominantSentiment} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          aria-label="Feed emotion profile"
          className="lg:col-span-5 bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
        >
          <h2 className="font-display text-base font-bold text-[#000000] pb-3 border-b border-[#000000]">
            Average Emotion Profile
          </h2>
          <div className="mt-3.5 space-y-2.5">
            {feedSummary.emotions.map((em) => (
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
      </div>

      {/* Tracked Feed History */}
      <section
        aria-label="Tracked feed history"
        className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
      >
        <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-[#000000]">
          <h2 className="font-display text-base font-bold text-[#000000]">
            Tracked Feed History ({formatInteger(filteredEntries.length)})
          </h2>

          <div className="flex items-center gap-2 flex-wrap">
            {aspectFilter !== 'All' && (
              <button
                type="button"
                onClick={() => setAspectFilter('All')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#000000] bg-[#ffd731] px-3 py-1 text-xs font-bold text-[#000000] hover:bg-[#ffffff] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
              >
                <span>Aspect: {aspectFilter}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            <input
              type="search"
              aria-label="Search tracked posts or aspects"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search text or aspect..."
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3.5 py-1.5 text-xs font-medium text-[#000000] placeholder:text-[#000000]/45 focus:outline-2 focus:outline-offset-1 focus:outline-[#000000]"
            />

            <select
              aria-label="Filter by platform"
              value={platformFilter}
              onChange={(e) =>
                setPlatformFilter(e.target.value as 'All' | SocialPlatform)
              }
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-xs font-bold text-[#000000] focus:outline-2 focus:outline-offset-1 focus:outline-[#000000]"
            >
              <option value="All">All platforms</option>
              {availablePlatforms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by sentiment"
              value={sentimentFilter}
              onChange={(e) =>
                setSentimentFilter(e.target.value as 'All' | SentimentLabel)
              }
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-xs font-bold text-[#000000] focus:outline-2 focus-visible:outline-offset-1 focus:outline-[#000000]"
            >
              <option value="All">All sentiments</option>
              <option value="Positive">Positive</option>
              <option value="Neutral">Neutral</option>
              <option value="Negative">Negative</option>
              <option value="Mixed">Mixed</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#dceeff] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#e9ccff] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Export PDF
            </button>

            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="rounded-full border border-[#000000] bg-[#e9e9e9] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#fb4903] hover:text-[#ffffff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Clear history
            </button>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <p className="mt-4 text-sm text-[#000000]/75">
            No saved entries match the current filters.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#000000]/15">
            {filteredEntries.map((entry) => {
              const formattedDate = formatEnglishDateTime(entry.createdAt);

              return (
                <article
                  key={entry.id}
                  data-testid="tracker-entry"
                  className="py-3.5 first:pt-2 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-[#000000]/70 flex-wrap">
                      <span className="font-bold text-[#000000]">
                        {entry.result.platform}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.result.domain ?? 'General'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formattedDate}</span>
                      {entry.isDemo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-[#5c4ade]">
                            Demo data
                          </span>
                        </>
                      )}
                      {entry.threadTopic && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{entry.threadTopic}</span>
                        </>
                      )}
                    </div>

                    <p className="mt-1 text-sm text-[#000000] leading-relaxed">
                      {entry.result.text}
                    </p>

                    <div className="mt-2 flex items-center gap-3 flex-wrap text-xs text-[#000000]/75">
                      {entry.result.aspects.length > 0 ? (
                        entry.result.aspects.map((asp) => (
                          <span key={asp.aspect} className="inline-flex items-center gap-1">
                            <span className="font-bold text-[#000000]">
                              {asp.aspect}:
                            </span>
                            <span className={`font-bold ${sentimentTextColor(asp.sentiment)}`}>
                              {asp.sentiment}
                            </span>
                          </span>
                        ))
                      ) : (
                        <span>General sentiment</span>
                      )}
                      {entry.result.dominantEmotion && (
                        <span>· Emotion: {entry.result.dominantEmotion}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#000000] font-mono-num">
                        {formatSignedDecimal(entry.result.score, 2)}
                      </span>
                      <SentimentBadge sentiment={entry.result.overallSentiment} />
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onInspectEntry(entry)}
                        className="rounded-full border border-[#000000] bg-[#dceeff] px-3 py-1 font-bold text-[#000000] hover:bg-[#ffd731] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteEntry(entry)}
                        aria-label={`Delete post "${entry.result.text.slice(0, 30)}"`}
                        className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1 font-bold text-[#000000] hover:bg-[#fb4903] hover:text-[#ffffff] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={pendingDeleteEntry !== null}
        title="Delete saved post?"
        description={
          pendingDeleteEntry
            ? `This will permanently remove "${pendingDeleteEntry.result.text.slice(
                0,
                90
              )}${pendingDeleteEntry.result.text.length > 90 ? '...' : ''}" from your Tracker history.`
            : ''
        }
        confirmLabel="Delete post"
        onConfirm={() => {
          if (pendingDeleteEntry) {
            onDeleteEntry(pendingDeleteEntry.id);
          }
          setPendingDeleteEntry(null);
        }}
        onCancel={() => setPendingDeleteEntry(null)}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all tracker history?"
        description={`This will permanently remove all ${formatInteger(
          entries.length
        )} saved posts from this browser's history.`}
        confirmLabel="Clear all history"
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearAll();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
