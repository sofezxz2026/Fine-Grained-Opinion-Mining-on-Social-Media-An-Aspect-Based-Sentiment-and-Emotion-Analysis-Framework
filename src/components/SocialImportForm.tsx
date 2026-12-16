import { Link2, Loader2, Search, Sparkles } from 'lucide-react';
import { DOMAIN_OPTIONS, type AnalysisDomain } from '../utils/lexicon';
import type {
  ImportMode,
  ImportPlatform,
  SocialProviderStatus,
} from '../utils/socialImportTypes';

export const IMPORT_PLATFORMS: Array<{
  id: ImportPlatform;
  label: string;
  urlPlaceholder: string;
  accountPlaceholder: string;
  searchPlaceholder: string;
}> = [
  {
    id: 'YouTube',
    label: 'YouTube',
    urlPlaceholder: 'https://www.youtube.com/watch?v=...',
    accountPlaceholder: '@mkbhd or channel URL',
    searchPlaceholder: 'e.g. iphone 16 camera review',
  },
  {
    id: 'X',
    label: 'X (Twitter)',
    urlPlaceholder: 'https://x.com/username/status/...',
    accountPlaceholder: '@OpenAI or profile URL',
    searchPlaceholder: 'e.g. OpenAI GPT release reactions',
  },
  {
    id: 'Instagram',
    label: 'Instagram',
    urlPlaceholder: 'https://www.instagram.com/p/... or /reel/...',
    accountPlaceholder: '@nasa or profile handle',
    searchPlaceholder: 'e.g. nasa artemis launch',
  },
  {
    id: 'TikTok',
    label: 'TikTok',
    urlPlaceholder: 'https://www.tiktok.com/@username/video/...',
    accountPlaceholder: '@username (requires TikTok OAuth)',
    searchPlaceholder: 'e.g. skincare routine review',
  },
];

export const QUICK_IMPORT_EXAMPLES: Array<{
  label: string;
  mode: ImportMode;
  platform: ImportPlatform;
  domain: AnalysisDomain;
  value: string;
}> = [
  {
    label: 'Instagram Post · NASA Artemis II (Agent-Reach)',
    mode: 'post',
    platform: 'Instagram',
    domain: 'General',
    value: 'https://www.instagram.com/p/DWm0UOZgVVf/',
  },
  {
    label: 'X Post · @jack (Agent-Reach + FxTwitter)',
    mode: 'post',
    platform: 'X',
    domain: 'General',
    value: 'https://x.com/jack/status/20',
  },
  {
    label: 'YouTube Video · MKBHD Phone Review',
    mode: 'post',
    platform: 'YouTube',
    domain: 'Electronics',
    value: 'https://www.youtube.com/watch?v=m4sSThxGQL4',
  },
  {
    label: 'Instagram Profile · @nasa (Agent-Reach Public Pull)',
    mode: 'account',
    platform: 'Instagram',
    domain: 'General',
    value: '@nasa',
  },
];

interface SocialImportFormProps {
  mode: ImportMode;
  platform: ImportPlatform;
  domain: AnalysisDomain;
  inputValue: string;
  loading: boolean;
  errorMsg: string | null;
  errorPlatform: ImportPlatform | null;
  providers: SocialProviderStatus[];
  onModeChange: (mode: ImportMode) => void;
  onPlatformChange: (platform: ImportPlatform) => void;
  onDomainChange: (domain: AnalysisDomain) => void;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onQuickImport: (
    mode: ImportMode,
    platform: ImportPlatform,
    value: string,
    domain: AnalysisDomain
  ) => void;
  onClear: () => void;
  onOpenSetup: (platform?: ImportPlatform) => void;
}

export function SocialImportForm({
  mode,
  platform,
  domain,
  inputValue,
  loading,
  errorMsg,
  errorPlatform,
  providers,
  onModeChange,
  onPlatformChange,
  onDomainChange,
  onInputChange,
  onSubmit,
  onQuickImport,
  onClear,
  onOpenSetup,
}: SocialImportFormProps) {
  const activePlatformMeta =
    IMPORT_PLATFORMS.find((p) => p.id === platform) ?? IMPORT_PLATFORMS[0];

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  const selectedProvider = providers.find((p) => p.platform === platform);

  const inputLabel =
    mode === 'post'
      ? 'Post or Video URL'
      : mode === 'account'
      ? 'Account @handle or Profile URL'
      : 'Topic or Keyword Query';

  const inputPlaceholder =
    mode === 'post'
      ? activePlatformMeta.urlPlaceholder
      : mode === 'account'
      ? activePlatformMeta.accountPlaceholder
      : activePlatformMeta.searchPlaceholder;

  const helperCopy =
    mode === 'post'
      ? 'Public Instagram (/p/, /reel/), X, YouTube, and TikTok URLs import directly via Agent-Reach — no API key required.'
      : mode === 'account'
      ? 'Pull recent public posts for YouTube channels, X handles, or Instagram creators via Agent-Reach public routing or connected OAuth.'
      : 'Search public posts across Instagram, X (Twitter), YouTube, and TikTok via Agent-Reach and score every match automatically.';

  return (
    <form
      onSubmit={handleFormSubmit}
      id="social-import-form"
      data-testid="social-import-form"
      className="bg-[#e9ccff] rounded-[24px] border border-[#000000] p-6"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-[#000000]">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="font-display text-base font-bold text-[#000000]">
            Import Social Post or Account
          </h2>
          <span
            title="Powered by Agent-Reach (Panniantong/Agent-Reach)"
            className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#55db9c] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Agent-Reach
          </span>
        </div>

        <div
          role="group"
          aria-label="Import source mode"
          className="inline-flex flex-wrap gap-1 sm:gap-0 rounded-[18px] sm:rounded-full border border-[#000000] bg-[#ffffff] p-1 sm:p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => onModeChange('post')}
            className={`rounded-full px-3 py-1 font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#000000] ${
              mode === 'post'
                ? 'bg-[#000000] text-[#ffffff]'
                : 'text-[#000000] hover:bg-[#e9e9e9]'
            }`}
          >
            Post URL
          </button>
          <button
            type="button"
            onClick={() => onModeChange('account')}
            className={`rounded-full px-3 py-1 font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#000000] ${
              mode === 'account'
                ? 'bg-[#000000] text-[#ffffff]'
                : 'text-[#000000] hover:bg-[#e9e9e9]'
            }`}
          >
            Account / Handle
          </button>
          <button
            type="button"
            onClick={() => onModeChange('search')}
            className={`rounded-full px-3 py-1 font-bold uppercase tracking-[0.032em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#000000] ${
              mode === 'search'
                ? 'bg-[#000000] text-[#ffffff]'
                : 'text-[#000000] hover:bg-[#e9e9e9]'
            }`}
          >
            Topic Search
          </button>
        </div>
      </div>

      {/* Platform & Domain */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="import-platform"
            className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
          >
            Platform
          </label>
          <select
            id="import-platform"
            value={platform}
            onChange={(e) => onPlatformChange(e.target.value as ImportPlatform)}
            className="w-full rounded-[16px] border border-[#000000] bg-[#ffffff] px-3 py-2 text-sm font-medium text-[#000000] focus:outline-2 focus:outline-offset-2 focus:outline-[#000000]"
          >
            {IMPORT_PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="import-domain"
            className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000] mb-1.5"
          >
            Aspect Domain
          </label>
          <select
            id="import-domain"
            value={domain}
            onChange={(e) => onDomainChange(e.target.value as AnalysisDomain)}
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

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
          <label
            htmlFor="import-input"
            className="block text-xs font-bold uppercase tracking-[0.032em] text-[#000000]"
          >
            {inputLabel}
          </label>
          {selectedProvider?.connectedAccount ? (
            <span className="rounded-full border border-[#000000] bg-[#55db9c] px-2.5 py-0.5 text-[11px] font-bold text-[#000000]">
              @{selectedProvider.connectedAccount.username} connected
            </span>
          ) : (
            <span className="text-[11px] font-bold text-[#000000]/70">
              {platform === 'TikTok' && mode === 'account'
                ? 'Requires TikTok OAuth'
                : 'Public pull ready (no API key needed)'}
            </span>
          )}
        </div>
        <input
          id="import-input"
          type="text"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder={inputPlaceholder}
          className="w-full rounded-[16px] border border-[#000000] bg-[#ffffff] px-3.5 py-2.5 text-sm text-[#000000] placeholder:text-[#000000]/45 focus:outline-2 focus:outline-offset-2 focus:outline-[#000000]"
        />
        <p className="mt-1.5 text-xs text-[#000000]/80 leading-relaxed">
          {helperCopy}
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          data-testid="import-error"
          className="mt-3 rounded-[16px] border border-[#000000] bg-[#FEE2E2] px-3.5 py-2.5 text-xs leading-relaxed text-[#7F1D1D]"
        >
          <p className="font-semibold">{errorMsg}</p>
          {errorPlatform && (
            <button
              type="button"
              onClick={() => onOpenSetup(errorPlatform)}
              className="mt-1.5 font-bold underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              View {errorPlatform} API / OAuth setup
            </button>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="submit"
            disabled={loading}
            data-testid="import-submit-btn"
            className="inline-flex items-center gap-2 rounded-full border border-[#000000] bg-[#000000] px-4 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] disabled:opacity-75 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : mode === 'search' ? (
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {loading
                ? mode === 'search'
                  ? 'Searching...'
                  : 'Importing...'
                : mode === 'search'
                ? 'Search & Analyze'
                : 'Import & Analyze'}
            </span>
          </button>
          <button
            type="button"
            onClick={onClear}
            className="rounded-full border border-[#000000] bg-[#ffffff] px-3.5 py-2 text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#e9e9e9] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
          >
            Clear
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenSetup(platform)}
          className="rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
        >
          API &amp; OAuth setup
        </button>
      </div>

      <div className="mt-5 pt-4 border-t border-[#000000]">
        <span className="font-display block text-xs font-bold uppercase tracking-[0.032em] text-[#000000]">
          Try Agent-Reach Live Pulls (Instagram · X · YouTube)
        </span>
        <div className="mt-2.5 space-y-2">
          {QUICK_IMPORT_EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              data-testid="quick-import-btn"
              onClick={() => onQuickImport(ex.mode, ex.platform, ex.value, ex.domain)}
              className="w-full text-left py-2 px-3 rounded-[16px] border border-[#000000] bg-[#ffffff] text-xs text-[#000000] hover:bg-[#ffd731] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#000000]"
            >
              <span className="font-bold text-[#000000] block">
                {ex.label}
              </span>
              <span className="text-[11px] font-mono-num text-[#000000]/70 truncate block">
                {ex.value}
              </span>
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
