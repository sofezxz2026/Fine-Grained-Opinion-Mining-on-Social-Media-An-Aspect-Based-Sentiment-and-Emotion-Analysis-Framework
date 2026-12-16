import { useEffect, useMemo, useRef, useState } from 'react';
import { formatInteger, formatSignedDecimal } from '../utils/formatters';
import type { SentimentLabel } from '../utils/lexicon';
import type { BatchPipelineItem, BatchPipelineResponse } from '../utils/pipelineTypes';
import type { SentimentAnalysisResult, SocialPlatform } from '../utils/sentimentEngine';
import {
  THREAD_PRESETS,
  aggregateCollection,
  analyzeCommentThread,
} from '../utils/threadAnalyzer';
import {
  AnalysisBreakdownSections,
  type BreakdownAspectRow,
  type BreakdownItem,
} from './AnalysisBreakdownSections';

const PLATFORMS: SocialPlatform[] = [
  'Reddit',
  'X',
  'Instagram',
  'TikTok',
  'YouTube',
  'Threads',
  'Facebook',
];

export interface ImportedCommentSeed {
  id: number;
  topic: string;
  platform: SocialPlatform;
  comments: string[];
}

interface CommentsViewProps {
  externalSeed?: ImportedCommentSeed | null;
  onSaveThreadComments: (
    topic: string,
    results: SentimentAnalysisResult[]
  ) => void;
  onInspectPost: (text: string, platform: SocialPlatform) => void;
}

export function CommentsView({
  externalSeed,
  onSaveThreadComments,
  onInspectPost,
}: CommentsViewProps) {
  const initialPreset = THREAD_PRESETS[0];
  const [platform, setPlatform] = useState<SocialPlatform>(
    externalSeed?.platform ?? initialPreset.platform
  );
  const [topic, setTopic] = useState<string>(
    externalSeed?.topic ?? initialPreset.title
  );
  const [rawThread, setRawThread] = useState<string>(
    (externalSeed?.comments ?? initialPreset.comments).join('\n')
  );
  const [submittedThread, setSubmittedThread] = useState<{
    topic: string;
    platform: SocialPlatform;
    results: SentimentAnalysisResult[];
  }>(() => {
    const startComments = externalSeed?.comments ?? initialPreset.comments;
    const startPlatform = externalSeed?.platform ?? initialPreset.platform;
    const startTopic = externalSeed?.topic ?? initialPreset.title;
    return {
      topic: startTopic,
      platform: startPlatform,
      results: analyzeCommentThread(startComments.join('\n'), startPlatform),
    };
  });

  const [sentimentFilter, setSentimentFilter] = useState<'All' | SentimentLabel>('All');
  const [aspectFilter, setAspectFilter] = useState<string>('All');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [batchItems, setBatchItems] = useState<BatchPipelineItem[] | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const batchSeqRef = useRef(0);

  const runBatchPipeline = async (
    comments: string[],
    targetPlatform: SocialPlatform
  ) => {
    const seq = ++batchSeqRef.current;
    if (comments.length === 0) {
      setBatchItems(null);
      setBatchError(null);
      setBatchLoading(false);
      return;
    }
    setBatchLoading(true);
    setBatchError(null);
    try {
      const res = await fetch('/api/pipeline/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comments, platform: targetPlatform }),
      });
      if (!res.ok) throw new Error('Batch pipeline failed');
      const data = (await res.json()) as BatchPipelineResponse;
      if (seq === batchSeqRef.current) {
        setBatchItems(data.items);
      }
    } catch {
      if (seq === batchSeqRef.current) {
        setBatchItems(null);
        setBatchError('Transformer & NLTK batch scores are temporarily unavailable.');
      }
    } finally {
      if (seq === batchSeqRef.current) {
        setBatchLoading(false);
      }
    }
  };

  useEffect(() => {
    if (externalSeed) {
      setPlatform(externalSeed.platform);
      setTopic(externalSeed.topic);
      const joined = externalSeed.comments.join('\n');
      setRawThread(joined);
      setSentimentFilter('All');
      setAspectFilter('All');
      setSubmittedThread({
        topic: externalSeed.topic,
        platform: externalSeed.platform,
        results: analyzeCommentThread(joined, externalSeed.platform),
      });
      void runBatchPipeline(externalSeed.comments, externalSeed.platform);
    } else {
      void runBatchPipeline(initialPreset.comments, initialPreset.platform);
    }
  }, [externalSeed?.id]);

  const batchLookup = useMemo(() => {
    const map = new Map<string, BatchPipelineItem>();
    if (batchItems) {
      for (const item of batchItems) {
        map.set(item.text, item);
      }
    }
    return map;
  }, [batchItems]);

  const summary = useMemo(
    () => aggregateCollection(submittedThread.results),
    [submittedThread.results]
  );

  const aspectRows = useMemo<BreakdownAspectRow[]>(
    () =>
      summary.aspects.map((asp) => ({
        aspect: asp.aspect,
        subtitle: `${asp.mentions} ${asp.mentions === 1 ? 'mention' : 'mentions'} · ${asp.positive}+ / ${asp.negative}-`,
        score: asp.avgScore,
        sentiment: asp.dominantSentiment,
      })),
    [summary.aspects]
  );

  const breakdownItems = useMemo<BreakdownItem[]>(
    () =>
      submittedThread.results.map((item, idx) => ({
        id: `${idx}-${item.text.slice(0, 18)}`,
        analysis: item,
      })),
    [submittedThread.results]
  );

  const handleAnalyzeThread = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = rawThread
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setValidationError('Enter at least one comment line to analyze the thread.');
      return;
    }
    setValidationError(null);
    setSavedNotice(false);
    setSentimentFilter('All');
    setAspectFilter('All');
    setSubmittedThread({
      topic: topic.trim() || 'Untitled Comment Thread',
      platform,
      results: analyzeCommentThread(rawThread, platform),
    });
    void runBatchPipeline(lines, platform);
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = THREAD_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setValidationError(null);
    setSavedNotice(false);
    setPlatform(preset.platform);
    setTopic(preset.title);
    const joined = preset.comments.join('\n');
    setRawThread(joined);
    setSentimentFilter('All');
    setAspectFilter('All');
    setSubmittedThread({
      topic: preset.title,
      platform: preset.platform,
      results: analyzeCommentThread(joined, preset.platform),
    });
    void runBatchPipeline(preset.comments, preset.platform);
  };

  const handleClear = () => {
    batchSeqRef.current += 1;
    setRawThread('');
    setTopic('');
    setValidationError(null);
    setSavedNotice(false);
    setBatchItems(null);
    setBatchLoading(false);
    setBatchError(null);
    setSubmittedThread({
      topic: '',
      platform,
      results: [],
    });
  };

  const handleSaveAll = () => {
    if (submittedThread.results.length === 0) {
      setValidationError('Analyze a thread before saving to Tracker.');
      return;
    }
    onSaveThreadComments(submittedThread.topic, submittedThread.results);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  const scoreLabel = formatSignedDecimal(summary.avgScore, 2);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Thread Input + Presets */}
      <div className="lg:col-span-5 space-y-5">
        <form
          onSubmit={handleAnalyzeThread}
          className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
        >
          <h2 className="font-display text-base font-bold text-[#000000] pb-3 border-b border-[#000000]">
            Comment Thread to Analyze
          </h2>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label
                htmlFor="thread-platform"
                className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
              >
                Platform
              </label>
              <select
                id="thread-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="w-full rounded-[16px] border border-[#000000] bg-[#ffffff] px-3 py-2 text-sm font-medium text-[#000000] focus:outline-2 focus:outline-offset-2 focus:outline-[#000000]"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-8">
              <label
                htmlFor="thread-topic"
                className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
              >
                Thread topic
              </label>
              <input
                id="thread-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Phone launch reactions"
                className="w-full rounded-[16px] border border-[#000000] bg-[#ffffff] px-3 py-2 text-sm text-[#000000] placeholder:text-[#000000]/45 focus:outline-2 focus:outline-offset-2 focus:outline-[#000000]"
              />
            </div>
            <p className="sm:col-span-12 -mt-0.5 text-xs text-[#000000]/75">
              Platform is used only as a label and a Tracker filter — it does not change the score.
            </p>
          </div>

          <div className="mt-4">
            <label
              htmlFor="thread-comments"
              className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
            >
              Comments (one per line)
            </label>
            <textarea
              id="thread-comments"
              rows={8}
              value={rawThread}
              onChange={(e) => {
                setValidationError(null);
                setRawThread(e.target.value);
              }}
              placeholder="Paste social media comments, one comment per line..."
              className="w-full rounded-[20px] border border-[#000000] bg-[#ffffff] px-3.5 py-2.5 text-sm leading-relaxed text-[#000000] placeholder:text-[#000000]/45 focus:outline-2 focus:outline-offset-2 focus:outline-[#000000] resize-y"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs text-[#000000]/70">
              <span>English text only. Emojis are included per line.</span>
              <span className="font-mono-num font-bold text-[#000000]">
                {formatInteger(
                  rawThread
                    .split(/\r?\n/)
                    .filter((l) => l.trim().length > 0).length
                )}{' '}
                lines
              </span>
            </div>
          </div>

          {validationError && (
            <p
              role="alert"
              className="mt-2.5 rounded-[16px] border border-[#000000] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#7F1D1D]"
            >
              {validationError}
            </p>
          )}

          <div className="mt-4 flex items-center gap-2.5 flex-wrap">
            <button
              type="submit"
              className="rounded-full border border-[#000000] bg-[#000000] px-4 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Analyze thread
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3.5 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#dceeff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Save to tracker
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="rounded-full border border-[#000000] bg-[#e9e9e9] px-3.5 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffffff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Clear
            </button>
            {savedNotice && (
              <span
                role="status"
                className="rounded-full border border-[#000000] bg-[#55db9c] px-3 py-1 text-xs font-bold text-[#000000]"
              >
                Thread saved to Tracker
              </span>
            )}
          </div>
        </form>

        {/* Thread Presets — Lavender Pastel Surface */}
        <section
          aria-label="Sample comment threads"
          className="bg-[#e9ccff] rounded-[24px] border border-[#000000] p-6"
        >
          <h2 className="font-display text-base font-bold text-[#000000] pb-3 border-b border-[#000000]">
            Try a Sample Thread
          </h2>
          <div className="mt-3 space-y-2">
            {THREAD_PRESETS.map((preset) => {
              const active = submittedThread.topic === preset.title;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPreset(preset.id)}
                  className={`w-full flex items-center justify-between gap-3 py-2.5 px-3.5 rounded-[16px] border border-[#000000] text-left text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#000000] ${
                    active
                      ? 'bg-[#ffd731] text-[#000000] font-bold'
                      : 'bg-[#ffffff] text-[#000000] hover:bg-[#dceeff]'
                  }`}
                >
                  <span className="truncate">{preset.title}</span>
                  <span className="text-xs font-bold text-[#000000]/75 whitespace-nowrap shrink-0 font-mono-num">
                    {preset.platform} · {preset.comments.length} comments
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right Column: Thread Summary + Aspect Rollup + Individual Comments */}
      <div className="lg:col-span-7 space-y-5">
        {submittedThread.results.length === 0 ? (
          <div className="bg-[#dceeff] rounded-[30px] border border-[#000000] p-8 text-center">
            <p className="text-base font-bold text-[#000000]">
              No comments analyzed yet.
            </p>
            <p className="mt-1.5 text-xs font-medium text-[#000000]/75">
              Paste comments on the left or pick a sample thread to aggregate aspect-level opinions and emotions.
            </p>
          </div>
        ) : (
          <AnalysisBreakdownSections
            summaryTitle="Thread Sentiment Summary"
            summaryAriaLabel="Thread sentiment summary"
            overallSentiment={summary.overallSentiment}
            scoreLabel={`avg score ${scoreLabel} · ${summary.total} comments`}
            dominantEmotion={summary.dominantEmotion}
            percentages={summary.percentages}
            counts={summary.counts}
            emotionsTitle="Emotions Across Thread"
            emotionsAriaLabel="Emotions across thread"
            emotionsTestId="thread-emotions-panel"
            emotions={summary.emotions}
            aspectsTitle="Aspects Across Thread"
            aspectsAriaLabel="Aspects across thread"
            aspects={aspectRows}
            emptyAspectsMessage="No recurring product or service aspects detected in this thread."
            aspectFilter={aspectFilter}
            onAspectFilterChange={setAspectFilter}
            breakdownTitle="Comment Breakdown"
            breakdownAriaLabel="Individual comments"
            items={breakdownItems}
            sentimentFilter={sentimentFilter}
            onSentimentFilterChange={setSentimentFilter}
            batchLookup={batchLookup}
            batchLoading={batchLoading}
            batchError={batchError}
            batchLimitNote={
              submittedThread.results.length > 50
                ? 'Showing Transformer & NLTK batch pipeline scores for the first 50 comments.'
                : null
            }
            emptyItemsMessage="No comments match the active filter."
            onInspectItem={(item) =>
              onInspectPost(item.analysis.text, item.analysis.platform)
            }
            inspectButtonLabel="Inspect in Analyze"
          />
        )}
      </div>
    </div>
  );
}
