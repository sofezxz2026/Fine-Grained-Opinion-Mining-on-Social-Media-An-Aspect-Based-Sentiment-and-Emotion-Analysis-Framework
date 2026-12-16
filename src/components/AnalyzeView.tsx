import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import {
  analyzePostClauses,
  classifyAnalyzeInput,
} from '../utils/analyzeBreakdown';
import { formatInteger, formatSignedDecimal } from '../utils/formatters';
import {
  DOMAIN_OPTIONS,
  getAspectTaxonomyForDomain,
  type AnalysisDomain,
  type SentimentLabel,
} from '../utils/lexicon';
import type { LimeExplanation } from '../utils/limeExplainer';
import type {
  BatchPipelineItem,
  BatchPipelineResponse,
  FullPipelineResponse,
} from '../utils/pipelineTypes';
import {
  analyzeText,
  type SentimentAnalysisResult,
  type SocialPlatform,
} from '../utils/sentimentEngine';
import type {
  ImportMode,
  ImportPlatform,
  ImportedAccountFeed,
  ImportedSocialPost,
  SocialProviderStatus,
} from '../utils/socialImportTypes';
import {
  EXAMPLE_POSTS,
  aggregateCollection,
  analyzeCommentThread,
} from '../utils/threadAnalyzer';
import {
  AnalysisBreakdownSections,
  type BreakdownAspectRow,
  type BreakdownItem,
} from './AnalysisBreakdownSections';
import { ImportedPostBanner } from './ImportedSocialPanels';
import { SentimentBadge, sentimentTextColor } from './SentimentBadge';
import { SocialImportForm } from './SocialImportForm';

const PLATFORMS: SocialPlatform[] = [
  'X',
  'Instagram',
  'Reddit',
  'TikTok',
  'YouTube',
  'Threads',
  'Facebook',
];

interface AnalyzeViewProps {
  platform: SocialPlatform;
  domain: AnalysisDomain;
  text: string;
  pipelineData: FullPipelineResponse | null;
  pipelineLoading: boolean;
  pipelineError: string | null;
  limeTarget: LimeExplanation['targetModel'];
  onPlatformChange: (platform: SocialPlatform) => void;
  onDomainChange: (domain: AnalysisDomain) => void;
  onTextChange: (text: string) => void;
  onRunPipeline: (
    overrideText?: string,
    overridePlatform?: SocialPlatform,
    overrideLime?: LimeExplanation['targetModel'],
    overrideDomain?: AnalysisDomain
  ) => void;
  onAnalyzeSubmitInput: (
    rawInput: string,
    platform: SocialPlatform,
    domain: AnalysisDomain
  ) => Promise<void> | void;
  onSavePost: () => void;
  onClear: () => void;
  importMode: ImportMode;
  importPlatform: ImportPlatform;
  importDomain: AnalysisDomain;
  importInputValue: string;
  importLoading: boolean;
  importErrorMsg: string | null;
  importErrorPlatform: ImportPlatform | null;
  providers: SocialProviderStatus[];
  importedPost: ImportedSocialPost | null;
  importedAccount: ImportedAccountFeed | null;
  onImportModeChange: (mode: ImportMode) => void;
  onImportPlatformChange: (platform: ImportPlatform) => void;
  onImportDomainChange: (domain: AnalysisDomain) => void;
  onImportInputChange: (value: string) => void;
  onImportSubmit: () => void;
  onQuickImport: (
    mode: ImportMode,
    platform: ImportPlatform,
    value: string,
    domain: AnalysisDomain
  ) => void;
  onImportClear: () => void;
  onOpenSetup: (platform?: ImportPlatform) => void;
  onDismissImportedPost: () => void;
  onDismissImportedAccount: () => void;
  onInspectImportedAccountPost: (
    text: string,
    platform: SocialPlatform,
    domain: AnalysisDomain,
    sourcePost?: ImportedSocialPost | null
  ) => void;
  onSavePostResult: (result: SentimentAnalysisResult) => void;
  onSaveBulkResults: (topic: string, results: SentimentAnalysisResult[]) => void;
  onOpenComments: (
    topic: string,
    platform: SocialPlatform,
    comments: string[]
  ) => void;
}

export function AnalyzeView({
  platform,
  domain,
  text,
  pipelineData,
  pipelineLoading,
  pipelineError,
  limeTarget,
  onPlatformChange,
  onDomainChange,
  onTextChange,
  onRunPipeline,
  onAnalyzeSubmitInput,
  onSavePost,
  onClear,
  importMode,
  importPlatform,
  importDomain,
  importInputValue,
  importLoading,
  importErrorMsg,
  importErrorPlatform,
  providers,
  importedPost,
  importedAccount,
  onImportModeChange,
  onImportPlatformChange,
  onImportDomainChange,
  onImportInputChange,
  onImportSubmit,
  onQuickImport,
  onImportClear,
  onOpenSetup,
  onDismissImportedPost,
  onDismissImportedAccount,
  onInspectImportedAccountPost,
  onSavePostResult,
  onSaveBulkResults,
  onOpenComments,
}: AnalyzeViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [bulkSavedNotice, setBulkSavedNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [sentimentFilter, setSentimentFilter] = useState<'All' | SentimentLabel>('All');
  const [aspectFilter, setAspectFilter] = useState<string>('All');
  const [postSubView, setPostSubView] = useState<'post' | 'comments'>('post');

  const [batchItems, setBatchItems] = useState<BatchPipelineItem[] | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const batchSeqRef = useRef(0);

  const runBatchPipeline = useCallback(
    async (
      items: string[],
      targetPlatform: SocialPlatform,
      targetDomain: AnalysisDomain
    ) => {
      const seq = ++batchSeqRef.current;
      const clean = items.map((s) => s.trim()).filter(Boolean).slice(0, 50);
      if (clean.length === 0) {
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
          body: JSON.stringify({
            comments: clean,
            platform: targetPlatform,
            domain: targetDomain,
          }),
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
    },
    []
  );

  // Reset sub-filters & run batch scoring when an account/URL feed is imported
  useEffect(() => {
    setSentimentFilter('All');
    setAspectFilter('All');
    if (importedAccount && importedAccount.posts.length > 0) {
      void runBatchPipeline(
        importedAccount.posts.map((p) => p.text),
        importedAccount.platform,
        importedAccount.domain
      );
    }
  }, [importedAccount, runBatchPipeline]);

  // Reset post sub-view & run batch scoring on imported post clauses
  useEffect(() => {
    setSentimentFilter('All');
    setAspectFilter('All');
    setPostSubView('post');
    if (importedPost) {
      const clauses = analyzePostClauses(importedPost.text, importedPost.platform, domain);
      if (clauses.length > 1) {
        void runBatchPipeline(
          clauses.map((c) => c.text),
          importedPost.platform,
          domain
        );
      }
    }
  }, [importedPost, domain, runBatchPipeline]);

  useEffect(() => {
    if (!bulkSavedNotice) return;
    const timer = window.setTimeout(() => setBulkSavedNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [bulkSavedNotice]);

  const handleAnalyzeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setValidationError(
        'Enter a post, tweet, or social URL (or select an example) before analyzing.'
      );
      return;
    }
    setValidationError(null);
    setSavedNotice(false);
    setSentimentFilter('All');
    setAspectFilter('All');

    const classified = classifyAnalyzeInput(text);
    void onAnalyzeSubmitInput(text, platform, domain);

    if (classified.kind === 'single-post') {
      const clauses = analyzePostClauses(text, platform, domain);
      if (clauses.length > 1) {
        void runBatchPipeline(
          clauses.map((c) => c.text),
          platform,
          domain
        );
      } else {
        setBatchItems(null);
      }
    } else if (classified.kind === 'multi-entries' && !classified.hasUrls) {
      void runBatchPipeline(
        classified.entries.map((entry) => entry.value),
        platform,
        domain
      );
    }
  };

  const handleSaveClick = () => {
    if (!text.trim()) {
      setValidationError('Enter a post or select an example before saving.');
      return;
    }
    setValidationError(null);
    onSavePost();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSelectExample = (
    exText: string,
    exPlatform: SocialPlatform,
    exDomain: AnalysisDomain
  ) => {
    setValidationError(null);
    setSavedNotice(false);
    setSentimentFilter('All');
    setAspectFilter('All');
    onPlatformChange(exPlatform);
    onDomainChange(exDomain);
    onTextChange(exText);
    onRunPipeline(exText, exPlatform, limeTarget, exDomain);

    const clauses = analyzePostClauses(exText, exPlatform, exDomain);
    if (clauses.length > 1) {
      void runBatchPipeline(
        clauses.map((c) => c.text),
        exPlatform,
        exDomain
      );
    } else {
      setBatchItems(null);
    }
  };

  const handleClearClick = () => {
    batchSeqRef.current += 1;
    setValidationError(null);
    setSavedNotice(false);
    setBulkSavedNotice(null);
    setSentimentFilter('All');
    setAspectFilter('All');
    setBatchItems(null);
    setBatchLoading(false);
    setBatchError(null);
    onClear();
  };

  const domainAspectsPreview = getAspectTaxonomyForDomain(domain)
    .slice(0, 6)
    .map((a) => a.aspect)
    .join(', ');

  const matchingPipeline =
    pipelineData &&
    pipelineData.text === text.trim() &&
    pipelineData.absa.domain === domain
      ? pipelineData
      : null;

  // Build lookup map for batch scores (Transformer / VADER / TextBlob)
  const batchLookup = useMemo(() => {
    const map = new Map<string, BatchPipelineItem>();
    if (batchItems) {
      for (const item of batchItems) {
        map.set(item.text, item);
      }
    }
    if (matchingPipeline && !map.has(matchingPipeline.text)) {
      map.set(matchingPipeline.text, {
        text: matchingPipeline.text,
        absa: matchingPipeline.absa,
        nltk: matchingPipeline.nltk,
        textblob: matchingPipeline.textblob,
        transformer: matchingPipeline.transformer
          ? {
              sentiment: matchingPipeline.transformer.sentiment,
              score: matchingPipeline.transformer.score,
              confidence: matchingPipeline.transformer.confidence,
              topEmotion:
                matchingPipeline.transformer.topGoEmotions[0]?.label ?? null,
            }
          : null,
      });
    }
    return map;
  }, [batchItems, matchingPipeline]);

  // Determine active right-hand analysis dataset:
  // 1) Imported account / search / multi-URL batch
  // 2) Imported single post's fetched comments (if toggled)
  // 3) Multi-line manual posts/tweets (when >= 2 lines and not a single imported post)
  // 4) Single post / tweet / imported post URL
  const trimmedText = text.trim();
  const classifiedInput = useMemo(
    () => classifyAnalyzeInput(text),
    [text]
  );
  const isMultiTextMode =
    !importedAccount &&
    !importedPost &&
    classifiedInput.kind === 'multi-entries';

  const accountSummary = useMemo(
    () =>
      importedAccount
        ? aggregateCollection(importedAccount.posts.map((p) => p.analysis))
        : null,
    [importedAccount]
  );

  const importedCommentsResults = useMemo(() => {
    if (!importedPost?.comments || importedPost.comments.length === 0) return [];
    return importedPost.comments.map((comment) =>
      analyzeText(comment, importedPost.platform, domain)
    );
  }, [importedPost, domain]);

  const importedCommentsSummary = useMemo(
    () =>
      importedCommentsResults.length > 0
        ? aggregateCollection(importedCommentsResults)
        : null,
    [importedCommentsResults]
  );

  const multiLineResults = useMemo(() => {
    if (!isMultiTextMode) return [];
    return analyzeCommentThread(text, platform).map((r) =>
      analyzeText(r.text, platform, domain)
    );
  }, [isMultiTextMode, text, platform, domain]);

  const multiLineSummary = useMemo(
    () =>
      multiLineResults.length > 0
        ? aggregateCollection(multiLineResults)
        : null,
    [multiLineResults]
  );

  const singlePostResult = useMemo(
    () => (trimmedText ? analyzeText(trimmedText, platform, domain) : null),
    [trimmedText, platform, domain]
  );

  const singlePostClauses = useMemo(
    () => (trimmedText ? analyzePostClauses(trimmedText, platform, domain) : []),
    [trimmedText, platform, domain]
  );

  const handleToggleCommentsSubView = (nextView: 'post' | 'comments') => {
    setPostSubView(nextView);
    setSentimentFilter('All');
    setAspectFilter('All');
    if (
      nextView === 'comments' &&
      importedPost?.comments &&
      importedPost.comments.length > 0
    ) {
      void runBatchPipeline(importedPost.comments, importedPost.platform, domain);
    } else if (nextView === 'post' && importedPost) {
      const clauses = analyzePostClauses(
        importedPost.text,
        importedPost.platform,
        domain
      );
      if (clauses.length > 1) {
        void runBatchPipeline(
          clauses.map((c) => c.text),
          importedPost.platform,
          domain
        );
      }
    }
  };

  const examplesAndTips = (
    <>
      {/* 5 Clickable Example Texts */}
      <section
        aria-label="Try an example"
        className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
      >
        <h2 className="font-display text-base font-bold text-[#000000] pb-3 border-b border-[#000000]">
          Try an Example
        </h2>
        <div className="mt-3 space-y-2">
          {EXAMPLE_POSTS.map((example) => {
            const isSelected = text.trim() === example.text.trim();
            return (
              <button
                key={example.text}
                type="button"
                data-testid="example-post-btn"
                onClick={() =>
                  handleSelectExample(example.text, example.platform, example.domain)
                }
                className={`w-full text-left py-2.5 px-3.5 rounded-[16px] border text-[13px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#000000] ${
                  isSelected
                    ? 'border-[#000000] bg-[#ffd731] text-[#000000] font-bold'
                    : 'border-[#000000]/20 bg-[#ffffff] text-[#000000] hover:border-[#000000] hover:bg-[#dceeff]'
                }`}
              >
                <span className="block truncate">{example.label}</span>
                <span className="mt-0.5 block text-[11px] font-medium text-[#000000]/70">
                  {example.domain} · {example.platform}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Short Analysis Tips Card — Sky Wash Sticker Surface */}
      <section
        aria-label="Analysis tips"
        className="bg-[#dceeff] rounded-[24px] border border-[#000000] p-6"
      >
        <h2 className="font-display text-base font-bold text-[#000000] pb-2.5 border-b border-[#000000]">
          Quick Tips
        </h2>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#000000] list-disc pl-4">
          <li>
            Paste any <strong className="font-bold">post, tweet, or social URL</strong> (X, Instagram, YouTube, TikTok) — even multiple URLs or tweets one per line — to break down sentiment, emotions, and aspects.
          </li>
          <li>
            Pick the matching <strong className="font-bold">Domain</strong> so industry-specific aspects (like wait time or texture) are extracted accurately.
          </li>
          <li>
            Click any card in <strong className="font-bold">Aspects</strong> to filter the clause or post breakdown below, or switch to <strong className="font-bold">Tracker</strong> to chart trends and export CSV/PDF reports.
          </li>
        </ul>
      </section>
    </>
  );

  // Build props for the 4 right-column sections depending on active mode
  let rightSectionsNode: React.ReactNode = null;

  if (importedAccount && accountSummary) {
    const isSearchFeed = importedAccount.sourceApi.includes('Search');
    const isBatchAnalyze = importedAccount.sourceApi === 'Analyze URL & Post Batch';
    const aspectRows: BreakdownAspectRow[] = accountSummary.aspects.map((asp) => ({
      aspect: asp.aspect,
      subtitle: `${asp.mentions} ${asp.mentions === 1 ? 'mention' : 'mentions'} · ${asp.positive}+ / ${asp.negative}-`,
      score: asp.avgScore,
      sentiment: asp.dominantSentiment,
    }));
    const breakdownItems: BreakdownItem[] = importedAccount.posts.map((post) => ({
      id: post.id,
      itemTestId: 'imported-account-post',
      analysis: post.analysis,
      platformBadge: post.platform,
      authorLabel: post.authorHandle
        ? `@${post.authorHandle}`
        : post.authorName,
      publishedAt: post.publishedAt,
      views: post.metrics?.views,
      postUrl: post.postUrl,
    }));

    rightSectionsNode = (
      <AnalysisBreakdownSections
        summaryTitle={
          isBatchAnalyze
            ? 'Analyzed URLs & Posts Summary'
            : isSearchFeed
              ? 'Search Sentiment Summary'
              : 'Account Sentiment Summary'
        }
        summaryAriaLabel="Imported account summary"
        summaryTestId="imported-account-card"
        summaryMeta={
          <div className="flex items-center gap-2 flex-wrap text-xs text-[#000000]/80">
            <span className="rounded-full border border-[#000000] bg-[#e9ccff] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]">
              {importedAccount.platform}
            </span>
            <span className="font-bold text-[#000000]">
              {importedAccount.accountName}
            </span>
            {!isSearchFeed && !isBatchAnalyze && (
              <span>@{importedAccount.accountHandle}</span>
            )}
            <span>
              · via {importedAccount.sourceApi} · Domain: {importedAccount.domain}
            </span>
          </div>
        }
        overallSentiment={accountSummary.overallSentiment}
        scoreLabel={`avg score ${formatSignedDecimal(accountSummary.avgScore, 2)} · ${accountSummary.total} ${accountSummary.total === 1 ? 'post' : 'posts'}`}
        dominantEmotion={accountSummary.dominantEmotion}
        percentages={accountSummary.percentages}
        counts={accountSummary.counts}
        headerActions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                onSaveBulkResults(
                  isSearchFeed || isBatchAnalyze
                    ? importedAccount.accountName
                    : `${importedAccount.accountName} (@${importedAccount.accountHandle})`,
                  importedAccount.posts.map((p) => p.analysis)
                );
                setBulkSavedNotice(
                  `Saved ${importedAccount.posts.length} posts to Tracker`
                );
              }}
              className="rounded-full border border-[#000000] bg-[#000000] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Save All ({importedAccount.posts.length})
            </button>
            <button
              type="button"
              onClick={onDismissImportedAccount}
              aria-label="Close imported account feed"
              className="rounded-full border border-[#000000] bg-[#ffffff] p-1.5 text-[#000000] hover:bg-[#ffd731] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        }
        headerNotice={
          bulkSavedNotice ? (
            <p className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#55db9c] px-3 py-1 text-xs font-bold text-[#000000]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {bulkSavedNotice}
            </p>
          ) : null
        }
        emotionsTitle="Emotions Across Posts"
        emotionsAriaLabel="Emotions across posts"
        emotionsTestId="thread-emotions-panel"
        emotions={accountSummary.emotions}
        aspectsTitle="Aspects Across Posts"
        aspectsAriaLabel="Aspects across posts"
        aspects={aspectRows}
        emptyAspectsMessage="No domain-specific aspects detected across these imported posts."
        aspectFilter={aspectFilter}
        onAspectFilterChange={setAspectFilter}
        breakdownTitle="Post & Tweet Breakdown"
        breakdownAriaLabel="Individual posts and tweets"
        items={breakdownItems}
        sentimentFilter={sentimentFilter}
        onSentimentFilterChange={setSentimentFilter}
        batchLookup={batchLookup}
        batchLoading={batchLoading}
        batchError={batchError}
        batchLimitNote={
          importedAccount.posts.length > 50
            ? 'Showing Transformer & NLTK batch pipeline scores for the first 50 posts.'
            : null
        }
        emptyItemsMessage="No posts match the active filter."
        onInspectItem={(item) => {
          const matched = importedAccount.posts.find((p) => p.id === item.id);
          onInspectImportedAccountPost(
            item.analysis.text,
            item.analysis.platform,
            item.analysis.domain,
            matched ?? null
          );
        }}
        inspectButtonLabel="Inspect"
        onSaveItem={(item) => {
          onSavePostResult(item.analysis);
          setBulkSavedNotice('Post saved to Tracker');
        }}
        saveButtonLabel="Save"
      />
    );
  } else if (
    importedPost &&
    postSubView === 'comments' &&
    importedCommentsSummary &&
    importedPost.comments
  ) {
    const aspectRows: BreakdownAspectRow[] = importedCommentsSummary.aspects.map(
      (asp) => ({
        aspect: asp.aspect,
        subtitle: `${asp.mentions} ${asp.mentions === 1 ? 'mention' : 'mentions'} · ${asp.positive}+ / ${asp.negative}-`,
        score: asp.avgScore,
        sentiment: asp.dominantSentiment,
      })
    );
    const breakdownItems: BreakdownItem[] = importedCommentsResults.map(
      (res, idx) => ({
        id: `ig-cmt-${idx}-${res.text.slice(0, 16)}`,
        analysis: res,
      })
    );

    rightSectionsNode = (
      <AnalysisBreakdownSections
        summaryTitle="Fetched Comments Sentiment Summary"
        summaryAriaLabel="Fetched comments sentiment summary"
        overallSentiment={importedCommentsSummary.overallSentiment}
        scoreLabel={`avg score ${formatSignedDecimal(importedCommentsSummary.avgScore, 2)} · ${importedCommentsSummary.total} comments`}
        dominantEmotion={importedCommentsSummary.dominantEmotion}
        percentages={importedCommentsSummary.percentages}
        counts={importedCommentsSummary.counts}
        headerActions={
          <div className="flex items-center gap-1 rounded-full border border-[#000000] bg-[#e9e9e9] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleToggleCommentsSubView('post')}
              className="rounded-full px-2.5 py-1 font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffffff] cursor-pointer"
            >
              Post
            </button>
            <button
              type="button"
              onClick={() => handleToggleCommentsSubView('comments')}
              className="rounded-full px-2.5 py-1 font-bold uppercase tracking-[0.032em] bg-[#000000] text-[#ffffff] cursor-pointer"
            >
              Comments ({importedPost.comments.length})
            </button>
          </div>
        }
        emotionsTitle="Emotions Across Comments"
        emotionsTestId="thread-emotions-panel"
        emotions={importedCommentsSummary.emotions}
        aspectsTitle="Aspects Across Comments"
        aspects={aspectRows}
        emptyAspectsMessage="No recurring product or service aspects detected in these comments."
        aspectFilter={aspectFilter}
        onAspectFilterChange={setAspectFilter}
        breakdownTitle="Comment Breakdown"
        items={breakdownItems}
        sentimentFilter={sentimentFilter}
        onSentimentFilterChange={setSentimentFilter}
        batchLookup={batchLookup}
        batchLoading={batchLoading}
        batchError={batchError}
        emptyItemsMessage="No comments match the active filter."
        onInspectItem={(item) =>
          onInspectImportedAccountPost(
            item.analysis.text,
            item.analysis.platform,
            domain,
            null
          )
        }
        inspectButtonLabel="Inspect"
        onSaveItem={(item) => {
          onSavePostResult(item.analysis);
          setBulkSavedNotice('Comment saved to Tracker');
        }}
        saveButtonLabel="Save"
      />
    );
  } else if (isMultiTextMode && multiLineSummary) {
    const aspectRows: BreakdownAspectRow[] = multiLineSummary.aspects.map(
      (asp) => ({
        aspect: asp.aspect,
        subtitle: `${asp.mentions} ${asp.mentions === 1 ? 'mention' : 'mentions'} · ${asp.positive}+ / ${asp.negative}-`,
        score: asp.avgScore,
        sentiment: asp.dominantSentiment,
      })
    );
    const breakdownItems: BreakdownItem[] = multiLineResults.map((res, idx) => ({
      id: `line-${idx}-${res.text.slice(0, 16)}`,
      analysis: res,
      platformBadge: res.platform,
    }));

    rightSectionsNode = (
      <AnalysisBreakdownSections
        summaryTitle="Posts & Tweets Sentiment Summary"
        summaryAriaLabel="Posts and tweets sentiment summary"
        overallSentiment={multiLineSummary.overallSentiment}
        scoreLabel={`avg score ${formatSignedDecimal(multiLineSummary.avgScore, 2)} · ${multiLineSummary.total} posts`}
        dominantEmotion={multiLineSummary.dominantEmotion}
        percentages={multiLineSummary.percentages}
        counts={multiLineSummary.counts}
        headerActions={
          <button
            type="button"
            onClick={() => {
              onSaveBulkResults(`${platform} Posts`, multiLineResults);
              setBulkSavedNotice(`Saved ${multiLineResults.length} posts to Tracker`);
            }}
            className="rounded-full border border-[#000000] bg-[#000000] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] cursor-pointer"
          >
            Save All ({multiLineResults.length})
          </button>
        }
        headerNotice={
          bulkSavedNotice ? (
            <p className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#55db9c] px-3 py-1 text-xs font-bold text-[#000000]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {bulkSavedNotice}
            </p>
          ) : null
        }
        emotionsTitle="Emotions Across Posts"
        emotionsTestId="thread-emotions-panel"
        emotions={multiLineSummary.emotions}
        aspectsTitle="Aspects Across Posts"
        aspects={aspectRows}
        emptyAspectsMessage="No domain-specific aspects detected across these posts."
        aspectFilter={aspectFilter}
        onAspectFilterChange={setAspectFilter}
        breakdownTitle="Post & Tweet Breakdown"
        items={breakdownItems}
        sentimentFilter={sentimentFilter}
        onSentimentFilterChange={setSentimentFilter}
        batchLookup={batchLookup}
        batchLoading={batchLoading}
        batchError={batchError}
        emptyItemsMessage="No posts match the active filter."
        onInspectItem={(item) =>
          onInspectImportedAccountPost(
            item.analysis.text,
            item.analysis.platform,
            domain,
            null
          )
        }
        inspectButtonLabel="Inspect"
        onSaveItem={(item) => {
          onSavePostResult(item.analysis);
          setBulkSavedNotice('Post saved to Tracker');
        }}
        saveButtonLabel="Save"
      />
    );
  } else if (singlePostResult) {
    const aspectRows: BreakdownAspectRow[] = singlePostResult.aspects.map((a) => ({
      aspect: a.aspect,
      subtitle:
        a.evidence.length > 0
          ? `Mention: "${a.mention}" · Cues: ${a.evidence.join(', ')}`
          : `Mention: "${a.mention}"`,
      score: a.score,
      sentiment: a.sentiment,
    }));

    const breakdownItems: BreakdownItem[] = singlePostClauses.map((res, idx) => ({
      id: `clause-${idx}-${res.text.slice(0, 16)}`,
      analysis: res,
      badgeNote: singlePostClauses.length > 1 ? `Clause ${idx + 1}` : undefined,
      postUrl:
        singlePostClauses.length === 1 && importedPost?.postUrl
          ? importedPost.postUrl
          : undefined,
    }));

    rightSectionsNode = (
      <AnalysisBreakdownSections
        summaryTitle={
          importedPost
            ? `${importedPost.platform} Post Sentiment Summary`
            : 'Post Sentiment Summary'
        }
        summaryAriaLabel="Post sentiment summary"
        overallSentiment={singlePostResult.overallSentiment}
        scoreLabel={`score ${formatSignedDecimal(singlePostResult.score, 2)} · ${singlePostResult.confidence}% confidence`}
        dominantEmotion={singlePostResult.dominantEmotion}
        percentages={singlePostResult.breakdown}
        headerActions={
          importedPost?.comments && importedPost.comments.length > 0 ? (
            <div className="flex items-center gap-1 rounded-full border border-[#000000] bg-[#e9e9e9] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleToggleCommentsSubView('post')}
                className="rounded-full px-2.5 py-1 font-bold uppercase tracking-[0.032em] bg-[#000000] text-[#ffffff] cursor-pointer"
              >
                Post
              </button>
              <button
                type="button"
                onClick={() => handleToggleCommentsSubView('comments')}
                className="rounded-full px-2.5 py-1 font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffffff] cursor-pointer"
              >
                Comments ({importedPost.comments.length})
              </button>
            </div>
          ) : undefined
        }
        headerNotice={
          matchingPipeline ? (
            <div
              role="status"
              data-testid="pipeline-summary-strip"
              className="rounded-[16px] border border-[#000000] bg-[#dceeff] px-3.5 py-2 flex items-center justify-between gap-2.5 flex-wrap text-xs font-mono-num text-[#000000]"
            >
              {matchingPipeline.transformer && (
                <span>
                  Transformer:{' '}
                  <strong className={sentimentTextColor(matchingPipeline.transformer.sentiment)}>
                    {matchingPipeline.transformer.sentiment}
                  </strong>{' '}
                  ({formatSignedDecimal(matchingPipeline.transformer.score, 2)})
                </span>
              )}
              <span>
                VADER: {formatSignedDecimal(matchingPipeline.nltk.vader.compound, 2)}
              </span>
              <span>
                TextBlob: {formatSignedDecimal(matchingPipeline.textblob.polarity, 2)}
              </span>
            </div>
          ) : null
        }
        emotionsTitle="Emotions in Post"
        emotionsAriaLabel="Emotions in post"
        emotionsTestId="thread-emotions-panel"
        emotions={singlePostResult.emotions}
        aspectsTitle="Aspects in Post"
        aspectsAriaLabel="Aspects in post"
        aspects={aspectRows}
        emptyAspectsMessage={`No ${domain.toLowerCase()} aspects detected in this post — try switching Domain or adding specific product/service nouns.`}
        aspectFilter={aspectFilter}
        onAspectFilterChange={setAspectFilter}
        breakdownTitle={
          singlePostClauses.length > 1
            ? 'Post & Clause Breakdown'
            : 'Post Breakdown'
        }
        breakdownAriaLabel="Post and clause breakdown"
        items={breakdownItems}
        sentimentFilter={sentimentFilter}
        onSentimentFilterChange={setSentimentFilter}
        batchLookup={batchLookup}
        batchLoading={batchLoading}
        batchError={batchError}
        emptyItemsMessage="No clauses match the active filter."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Post / URL Input + Social Import + Examples & Tips */}
      <div className="lg:col-span-5 space-y-5">
        <form
          onSubmit={handleAnalyzeSubmit}
          className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
        >
          <div className="pb-3 border-b border-[#000000] flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#000000]">
              Post to Analyze
            </h2>
            <span className="text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/70">
              Live ABSA
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="analyze-platform"
                className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
              >
                Platform
              </label>
              <select
                id="analyze-platform"
                value={platform}
                onChange={(e) => onPlatformChange(e.target.value as SocialPlatform)}
                className="w-full rounded-[16px] border border-[#000000] bg-[#ffffff] px-3 py-2 text-sm font-medium text-[#000000] focus:outline-2 focus:outline-offset-2 focus:outline-[#000000]"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="analyze-domain"
                className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
              >
                Domain
              </label>
              <select
                id="analyze-domain"
                value={domain}
                onChange={(e) => {
                  const nextDomain = e.target.value as AnalysisDomain;
                  onDomainChange(nextDomain);
                  if (text.trim() && matchingPipeline) {
                    onRunPipeline(text, platform, limeTarget, nextDomain);
                  }
                }}
                className="w-full rounded-[16px] border border-[#000000] bg-[#ffffff] px-3 py-2 text-sm font-medium text-[#000000] focus:outline-2 focus:outline-offset-2 focus:outline-[#000000]"
              >
                {DOMAIN_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="mt-2 text-xs text-[#000000]/75 leading-relaxed">
            Platform is used only as a label and a Tracker filter — it does not change the score. Domain aspects ({domain}): {domainAspectsPreview}.
          </p>

          <div className="mt-4">
            <label
              htmlFor="analyze-text"
              className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
            >
              Text or Social URLs
            </label>
            <textarea
              id="analyze-text"
              rows={5}
              value={text}
              onChange={(e) => {
                setValidationError(null);
                onTextChange(e.target.value);
              }}
              placeholder="Paste a post, tweet, social URL (X, Instagram, YouTube, TikTok), or multiple URLs/tweets one per line..."
              className="w-full rounded-[20px] border border-[#000000] bg-[#ffffff] px-3.5 py-2.5 text-sm leading-relaxed text-[#000000] placeholder:text-[#000000]/45 focus:outline-2 focus:outline-offset-2 focus:outline-[#000000] resize-y"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#000000]/70">
              <span>Supports text, emojis, and direct X / Instagram / YouTube / TikTok URLs.</span>
              <span className="font-mono-num shrink-0 font-semibold text-[#000000]">
                {formatInteger(text.length)} characters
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

          {pipelineError && (
            <p
              role="alert"
              className="mt-2.5 rounded-[16px] border border-[#000000] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#7F1D1D]"
            >
              {pipelineError}
            </p>
          )}

          <div className="mt-4 flex items-center gap-2.5 flex-wrap">
            <button
              type="submit"
              disabled={pipelineLoading || importLoading}
              className="inline-flex items-center gap-2 rounded-full border border-[#000000] bg-[#000000] px-4 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] disabled:opacity-75 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              {(pipelineLoading || importLoading) && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {importLoading
                  ? 'Importing...'
                  : pipelineLoading
                    ? 'Analyzing...'
                    : 'Analyze'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSaveClick}
              className="rounded-full border border-[#000000] bg-[#ffffff] px-3.5 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#dceeff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Save to tracker
            </button>
            <button
              type="button"
              onClick={handleClearClick}
              className="rounded-full border border-[#000000] bg-[#e9e9e9] px-3.5 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffffff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Clear
            </button>
            {savedNotice && (
              <span
                role="status"
                className="rounded-full border border-[#000000] bg-[#55db9c] px-3 py-1 text-xs font-bold text-[#000000] ml-1"
              >
                Saved to Tracker
              </span>
            )}
          </div>

          {matchingPipeline && (
            <div
              role="status"
              data-testid="pipeline-inline-summary"
              className="mt-4 rounded-[16px] border border-[#000000] bg-[#dceeff] px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs"
            >
              <div className="flex items-center gap-2 flex-wrap">
                <SentimentBadge sentiment={matchingPipeline.absa.overallSentiment} />
                <span className="font-bold text-[#000000]">
                  {matchingPipeline.absa.overallSentimentLabel}
                </span>
                <span className="font-mono-num text-[#000000]/80">
                  ({formatSignedDecimal(matchingPipeline.absa.score, 2)})
                </span>
              </div>
              <div className="flex items-center gap-2.5 flex-wrap font-mono-num text-[#000000]/80">
                {matchingPipeline.transformer && (
                  <span>Transformer: {matchingPipeline.transformer.sentiment}</span>
                )}
                <span>· VADER: {formatSignedDecimal(matchingPipeline.nltk.vader.compound, 2)}</span>
                <span>· TextBlob: {formatSignedDecimal(matchingPipeline.textblob.polarity, 2)}</span>
              </div>
            </div>
          )}
        </form>

        <SocialImportForm
          mode={importMode}
          platform={importPlatform}
          domain={importDomain}
          inputValue={importInputValue}
          loading={importLoading}
          errorMsg={importErrorMsg}
          errorPlatform={importErrorPlatform}
          providers={providers}
          onModeChange={onImportModeChange}
          onPlatformChange={onImportPlatformChange}
          onDomainChange={onImportDomainChange}
          onInputChange={onImportInputChange}
          onSubmit={onImportSubmit}
          onQuickImport={onQuickImport}
          onClear={onImportClear}
          onOpenSetup={onOpenSetup}
        />

        {examplesAndTips}
      </div>

      {/* Right Column: 4-Section Sentiment, Emotions, Aspects & Breakdown */}
      <div className="lg:col-span-7 space-y-5">
        {importedPost && !importedAccount && (
          <ImportedPostBanner
            post={importedPost}
            onOpenComments={onOpenComments}
            onDismiss={onDismissImportedPost}
          />
        )}

        {rightSectionsNode ?? (
          <div className="bg-[#dceeff] rounded-[30px] border border-[#000000] p-8 text-center">
            <p className="text-base font-bold text-[#000000]">
              No URL, post, or tweet analyzed yet.
            </p>
            <p className="mt-1.5 text-xs font-medium text-[#000000]/75">
              Enter a post, paste X / Instagram / YouTube / TikTok URLs on the left, or pick an example to inspect sentiment, emotions, and aspects.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
