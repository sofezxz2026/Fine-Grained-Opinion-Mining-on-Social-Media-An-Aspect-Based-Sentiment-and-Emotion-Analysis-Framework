import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  X,
} from 'lucide-react';
import {
  formatEnglishDateTime,
  formatInteger,
  formatSignedDecimal,
} from '../utils/formatters';
import type { AnalysisDomain } from '../utils/lexicon';
import type { SentimentAnalysisResult, SocialPlatform } from '../utils/sentimentEngine';
import type {
  ImportedAccountFeed,
  ImportedSocialPost,
} from '../utils/socialImportTypes';
import { aggregateCollection } from '../utils/threadAnalyzer';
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

interface ImportedPostBannerProps {
  post: ImportedSocialPost;
  onOpenComments: (
    topic: string,
    platform: SocialPlatform,
    comments: string[]
  ) => void;
  onDismiss: () => void;
}

export function ImportedPostBanner({
  post,
  onOpenComments,
  onDismiss,
}: ImportedPostBannerProps) {
  const [showComments, setShowComments] = useState(false);

  return (
    <aside
      aria-label="Imported social post source"
      data-testid="imported-post-card"
      className="bg-[#dceeff] rounded-[24px] border border-[#000000] p-5 space-y-3"
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="rounded-full border border-[#000000] bg-[#ffffff] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]">
              Imported from {post.platform}
            </span>
            <span className="font-display text-sm font-bold text-[#000000]">
              {post.authorName}
            </span>
            {post.authorHandle && (
              <span className="text-xs font-medium text-[#000000]/75">
                @{post.authorHandle}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2 flex-wrap text-xs text-[#000000]/80">
            <span>Source: {post.sourceApi}</span>
            {post.publishedAt && (
              <span className="font-mono-num">
                · {formatEnglishDateTime(post.publishedAt)}
              </span>
            )}
            {post.metrics?.views !== undefined && (
              <span className="font-mono-num">
                · {formatInteger(post.metrics.views)} views
              </span>
            )}
            {isSafeHttpUrl(post.postUrl) && (
              <a
                href={post.postUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[#000000] underline"
              >
                <span>Source link</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {post.comments && post.comments.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowComments((prev) => !prev)}
                className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#e9e9e9] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
              >
                {showComments
                  ? 'Hide comments'
                  : `View ${post.comments.length} comments`}
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenComments(
                    post.title || `${post.authorName} post`,
                    post.platform,
                    post.comments!
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#000000] bg-[#000000] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                Analyze {post.comments.length} Comments
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss imported post banner"
            className="rounded-full border border-[#000000] bg-[#ffffff] p-1.5 text-[#000000] hover:bg-[#ffd731] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {showComments && post.comments && post.comments.length > 0 && (
        <div className="pt-3 border-t border-[#000000]">
          <h3 className="font-display text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5">
            Top Fetched Comments ({post.comments.length})
          </h3>
          <ul className="divide-y divide-[#000000]/15 max-h-40 overflow-y-auto pr-1 bg-[#ffffff] rounded-[16px] border border-[#000000] px-3">
            {post.comments.slice(0, 6).map((comment, idx) => (
              <li key={idx} className="py-2 text-xs text-[#000000]">
                {comment}
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

interface ImportedAccountSectionProps {
  account: ImportedAccountFeed;
  onInspectPost: (
    text: string,
    platform: SocialPlatform,
    domain: AnalysisDomain
  ) => void;
  onSavePostResult: (result: SentimentAnalysisResult) => void;
  onSaveBulkResults: (topic: string, results: SentimentAnalysisResult[]) => void;
  onDismiss: () => void;
}

export function ImportedAccountSection({
  account,
  onInspectPost,
  onSavePostResult,
  onSaveBulkResults,
  onDismiss,
}: ImportedAccountSectionProps) {
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setSavedNotice(null);
  }, [account]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = window.setTimeout(() => setSavedNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  const accountSummary = useMemo(
    () => aggregateCollection(account.posts.map((p) => p.analysis)),
    [account]
  );

  const isSearchFeed = account.sourceApi.includes('Search');

  return (
    <div className="space-y-5">
      <section
        aria-label="Imported account summary"
        data-testid="imported-account-card"
        className="bg-[#e9ccff] rounded-[24px] border border-[#000000] p-6"
      >
        <div className="flex items-start justify-between gap-3 flex-wrap pb-3 border-b border-[#000000]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="rounded-full border border-[#000000] bg-[#ffffff] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]">
                {account.platform}
              </span>
              <h2 className="font-display text-lg font-bold text-[#000000]">
                {account.accountName}
              </h2>
              {!isSearchFeed && (
                <span className="text-xs font-medium text-[#000000]/75">
                  @{account.accountHandle}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#000000]/80">
              {isSearchFeed ? 'Matched' : 'Imported'} {account.posts.length} posts via {account.sourceApi} · Aspect Domain: {account.domain}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                onSaveBulkResults(
                  isSearchFeed
                    ? account.accountName
                    : `${account.accountName} (@${account.accountHandle})`,
                  account.posts.map((p) => p.analysis)
                );
                setSavedNotice(`Saved ${account.posts.length} posts to Tracker`);
              }}
              className="rounded-full border border-[#000000] bg-[#000000] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Save All ({account.posts.length}) to Tracker
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close imported account feed"
              className="rounded-full border border-[#000000] bg-[#ffffff] p-1.5 text-[#000000] hover:bg-[#ffd731] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {savedNotice && (
          <p className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#55db9c] px-3 py-1 text-xs font-bold text-[#000000]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {savedNotice}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-[16px] border border-[#000000] bg-[#ffffff] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/70">
              Avg Sentiment
            </span>
            <span
              className={`mt-1 block font-mono-num text-sm font-bold ${sentimentTextColor(
                accountSummary.overallSentiment
              )}`}
            >
              {accountSummary.overallSentiment} (
              {formatSignedDecimal(accountSummary.avgScore, 2)})
            </span>
          </div>
          <div className="rounded-[16px] border border-[#000000] bg-[#ffffff] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/70">
              Positive / Neg
            </span>
            <span className="mt-1 block font-mono-num text-sm font-bold text-[#000000]">
              {accountSummary.percentages.positive}% /{' '}
              {accountSummary.percentages.negative}%
            </span>
          </div>
          <div className="rounded-[16px] border border-[#000000] bg-[#ffffff] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/70">
              Top Aspect
            </span>
            <span className="mt-1 block font-display text-sm font-bold text-[#000000] truncate">
              {accountSummary.topRepeatedAspect?.aspect || 'Varied'}
            </span>
          </div>
          <div className="rounded-[16px] border border-[#000000] bg-[#ffffff] p-3">
            <span className="block text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]/70">
              Top Emotion
            </span>
            <span className="mt-1 block font-display text-sm font-bold text-[#000000] truncate">
              {accountSummary.dominantEmotion || 'Neutral'}
            </span>
          </div>
        </div>
      </section>

      <section
        aria-label="Imported account posts"
        className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6"
      >
        <h3 className="font-display text-base font-bold text-[#000000] pb-3 border-b border-[#000000]">
          Imported Posts ({account.posts.length})
        </h3>
        <div className="mt-3 divide-y divide-[#000000]/15">
          {account.posts.map((post) => (
            <article
              key={post.id}
              data-testid="imported-account-post"
              className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap text-xs text-[#000000]/70">
                  {post.publishedAt && (
                    <span className="font-mono-num">
                      {formatEnglishDateTime(post.publishedAt)}
                    </span>
                  )}
                  {post.metrics?.views !== undefined && (
                    <span className="font-mono-num">
                      · {formatInteger(post.metrics.views)} views
                    </span>
                  )}
                  {isSafeHttpUrl(post.postUrl) && (
                    <a
                      href={post.postUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#000000] underline"
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <p className="mt-1 text-sm text-[#000000] leading-relaxed line-clamp-3">
                  {post.text}
                </p>
                <div className="mt-1.5 flex items-center gap-2 flex-wrap text-xs text-[#000000]/75">
                  {post.analysis.aspects.length > 0 ? (
                    post.analysis.aspects.slice(0, 4).map((a) => (
                      <span key={a.aspect}>
                        <strong className="font-bold text-[#000000]">
                          {a.aspect}:
                        </strong>{' '}
                        {a.sentiment}
                      </span>
                    ))
                  ) : (
                    <span>General sentiment</span>
                  )}
                  {post.analysis.dominantEmotion && (
                    <span>· Emotion: {post.analysis.dominantEmotion}</span>
                  )}
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#000000] font-mono-num font-bold">
                    {formatSignedDecimal(post.analysis.score, 2)}
                  </span>
                  <SentimentBadge sentiment={post.analysis.overallSentiment} />
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onInspectPost(post.text, post.platform, post.analysis.domain)
                    }
                    className="rounded-full border border-[#000000] bg-[#dceeff] px-3 py-1 font-bold text-[#000000] hover:bg-[#ffd731] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSavePostResult(post.analysis);
                      setSavedNotice('Post saved to Tracker');
                    }}
                    className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1 font-bold text-[#000000] hover:bg-[#e9e9e9] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
                  >
                    Save
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
