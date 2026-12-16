import {
  BookOpen,
  MessageSquare,
  PlugZap,
  ScanText,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AboutView } from './components/AboutView';
import { AnalyzeView } from './components/AnalyzeView';
import { CommentsView, type ImportedCommentSeed } from './components/CommentsView';
import { ImportView } from './components/ImportView';
import PixelSnow from './components/PixelSnow';
import {
  SlushFooterShowcaseBand,
  SlushHeroBand,
} from './components/SlushStickers';
import TextLoop from './components/TextLoop';
import { TrackerView } from './components/TrackerView';
import type { AnalysisDomain } from './utils/lexicon';
import type { LimeExplanation } from './utils/limeExplainer';
import type { FullPipelineResponse } from './utils/pipelineTypes';
import {
  analyzeText,
  type SentimentAnalysisResult,
  type SocialPlatform,
} from './utils/sentimentEngine';
import {
  classifyAnalyzeInput,
  type ClassifiedAnalyzeInput,
} from './utils/analyzeBreakdown';
import type {
  ImportMode,
  ImportPlatform,
  ImportedAccountFeed,
  ImportedSocialPost,
  SocialProviderStatus,
  SocialStatusResponse,
} from './utils/socialImportTypes';
import {
  create30DayDemoEntries,
  createSeededTrackerEntries,
  type SavedPostEntry,
} from './utils/threadAnalyzer';

type ActiveTab = 'analyze' | 'comments' | 'import' | 'tracker' | 'about';

const STORAGE_KEY = 'absa_opinion_mining_tracker_v1';
const DEFAULT_TEXT = 'Great screen but the battery life is terrible 😒';

const VIEW_META: Record<ActiveTab, { title: string; subtitle: string }> = {
  analyze: {
    title: 'Post Analysis',
    subtitle:
      'Break down an individual post by aspect polarity, emotions, and word-level attribution across all NLP engines.',
  },
  comments: {
    title: 'Comment Thread Mining',
    subtitle:
      'Evaluate multi-comment discussions line by line to uncover consensus, controversy, and aspect trends.',
  },
  import: {
    title: 'Social API & Account Import',
    subtitle:
      'Pull public posts, channels, or connected OAuth feeds directly from YouTube, X, TikTok, and Instagram.',
  },
  tracker: {
    title: 'Sentiment Tracker & Trends',
    subtitle:
      'Monitor saved posts over time with daily net sentiment charts, aspect matrices, and CSV/PDF reporting.',
  },
  about: {
    title: 'Methodology & Engine Guide',
    subtitle:
      'Explore how lexical rules, negation scopes, contrast clauses, and neural transformers work together.',
  },
};

function loadInitialEntries(): SavedPostEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeededTrackerEntries();
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            typeof item.createdAt === 'string' &&
            item.result &&
            typeof item.result.text === 'string'
        )
        .map((item) => ({
          ...item,
          result: analyzeText(
            item.result.text,
            item.result.platform || 'X',
            item.result.domain || 'General'
          ),
        }));
    }
  } catch {
    // Fall back to seeded entries if localStorage is unavailable or corrupted
  }
  return createSeededTrackerEntries();
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('analyze');
  const [platform, setPlatform] = useState<SocialPlatform>('X');
  const [domain, setDomain] = useState<AnalysisDomain>('Electronics');
  const [text, setText] = useState<string>(DEFAULT_TEXT);
  const [entries, setEntries] = useState<SavedPostEntry[]>(loadInitialEntries);

  const [limeTarget, setLimeTarget] =
    useState<LimeExplanation['targetModel']>('transformer');
  const [pipelineData, setPipelineData] = useState<FullPipelineResponse | null>(
    null
  );
  const [pipelineLoading, setPipelineLoading] = useState<boolean>(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [socialSessionToken, setSocialSessionToken] = useState<string | null>(null);
  const [importedCommentSeed, setImportedCommentSeed] =
    useState<ImportedCommentSeed | null>(null);
  const requestSeqRef = useRef(0);
  const expectedOauthOriginRef = useRef<string | null>(null);
  const pendingScrollIdRef = useRef<string | null>(null);

  // Social import state (shared between Analyze page form and API & Accounts tab)
  const [importMode, setImportMode] = useState<ImportMode>('post');
  const [importPlatform, setImportPlatform] = useState<ImportPlatform>('YouTube');
  const [importDomain, setImportDomain] = useState<AnalysisDomain>('Electronics');
  const [importInputValue, setImportInputValue] = useState<string>(
    'https://www.youtube.com/watch?v=m4sSThxGQL4'
  );
  const [importLoading, setImportLoading] = useState(false);
  const [importErrorMsg, setImportErrorMsg] = useState<string | null>(null);
  const [importErrorPlatform, setImportErrorPlatform] =
    useState<ImportPlatform | null>(null);
  const [importedPost, setImportedPost] = useState<ImportedSocialPost | null>(null);
  const [importedAccount, setImportedAccount] =
    useState<ImportedAccountFeed | null>(null);
  const [providers, setProviders] = useState<SocialProviderStatus[]>([]);
  const [expandedSetup, setExpandedSetup] = useState<ImportPlatform | null>(null);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);

  const fetchProvidersStatus = useCallback(
    async (tokenOverride?: string | null) => {
      const activeToken =
        tokenOverride !== undefined ? tokenOverride : socialSessionToken;
      try {
        const headers: Record<string, string> = {};
        if (activeToken) {
          headers.Authorization = `Bearer ${activeToken}`;
        }
        const res = await fetch('/api/social/status', { headers });
        if (!res.ok) return;
        const json = (await res.json()) as SocialStatusResponse;
        setProviders(json.providers || []);
      } catch {
        // Ignore transient status fetch issues
      }
    },
    [socialSessionToken]
  );

  useEffect(() => {
    void fetchProvidersStatus();
  }, [fetchProvidersStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const expectedOauthOrigin = expectedOauthOriginRef.current;
      const isTrustedOrigin =
        origin === window.location.origin ||
        (expectedOauthOrigin !== null && origin === expectedOauthOrigin);
      if (!isTrustedOrigin) {
        return;
      }
      if (event.data?.type === 'SOCIAL_OAUTH_SUCCESS') {
        const nextToken =
          typeof event.data.sessionToken === 'string'
            ? event.data.sessionToken
            : null;
        setSocialSessionToken(nextToken);
        setOauthNotice(
          `Connected ${event.data.provider} account (${event.data.account?.displayName || 'ready'}).`
        );
        setImportErrorMsg(null);
        void fetchProvidersStatus(nextToken);
      } else if (event.data?.type === 'SOCIAL_OAUTH_ERROR') {
        setOauthNotice(
          typeof event.data.error === 'string'
            ? event.data.error
            : 'Social account connection did not complete.'
        );
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [fetchProvidersStatus]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore quota errors
    }
  }, [entries]);

  const liveResult = useMemo<SentimentAnalysisResult | null>(() => {
    if (!text.trim()) return null;
    return analyzeText(text, platform, domain);
  }, [text, platform, domain]);

  const runPipeline = useCallback(
    async (
      overrideText?: string,
      overridePlatform?: SocialPlatform,
      overrideLimeTarget?: LimeExplanation['targetModel'],
      overrideDomain?: AnalysisDomain
    ) => {
      const targetText = (overrideText ?? text).trim();
      const targetPlatform = overridePlatform ?? platform;
      const targetLime = overrideLimeTarget ?? limeTarget;
      const targetDomain = overrideDomain ?? domain;

      if (!targetText) {
        setPipelineData(null);
        setPipelineError(null);
        return;
      }

      const seq = ++requestSeqRef.current;
      setPipelineLoading(true);
      setPipelineError(null);

      try {
        const res = await fetch('/api/pipeline/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: targetText,
            platform: targetPlatform,
            domain: targetDomain,
            limeTarget: targetLime,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || 'Pipeline execution failed.');
        }
        if (seq === requestSeqRef.current) {
          setPipelineData(json as FullPipelineResponse);
        }
      } catch (err) {
        if (seq === requestSeqRef.current) {
          setPipelineError(
            err instanceof Error ? err.message : 'Unable to reach NLP pipeline.'
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setPipelineLoading(false);
        }
      }
    },
    [text, platform, limeTarget, domain]
  );



  const handleSavePostResult = (resultToSave: SentimentAnalysisResult) => {
    const newEntry: SavedPostEntry = {
      id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      source: 'post',
      result: resultToSave,
    };
    setEntries((prev) => [newEntry, ...prev]);
  };

  const handleSavePost = () => {
    if (!liveResult) return;
    handleSavePostResult(liveResult);
  };

  const handleSaveThreadComments = (
    topic: string,
    results: SentimentAnalysisResult[]
  ) => {
    const now = Date.now();
    const newEntries: SavedPostEntry[] = results.map((res, idx) => ({
      id: `thread-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date(now - idx * 1000).toISOString(),
      source: 'thread',
      threadTopic: topic,
      result: res,
    }));
    setEntries((prev) => [...newEntries, ...prev]);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    setEntries([]);
  };

  const handleRestoreDemo = () => {
    setEntries(createSeededTrackerEntries());
  };

  const handleLoadDemoData = () => {
    const demoItems = create30DayDemoEntries();
    setEntries((prev) => {
      const realOnly = prev.filter((e) => !e.isDemo);
      return [...realOnly, ...demoItems].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
  };

  const handleRemoveDemoData = () => {
    setEntries((prev) => prev.filter((e) => !e.isDemo));
  };

  const handleInspectPost = (
    postText: string,
    postPlatform: SocialPlatform,
    postDomain: AnalysisDomain = 'General',
    sourcePost?: ImportedSocialPost | null
  ) => {
    setPlatform(postPlatform);
    setDomain(postDomain);
    setText(postText);
    setImportedAccount(null);
    setImportedPost(sourcePost ?? null);
    setActiveTab('analyze');
    void runPipeline(postText, postPlatform, limeTarget, postDomain);
  };

  const runImport = useCallback(
    async (
      targetMode: ImportMode,
      targetPlatform: ImportPlatform,
      targetValue: string,
      targetDomain: AnalysisDomain
    ) => {
      setImportLoading(true);
      setImportErrorMsg(null);
      setImportErrorPlatform(null);

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (socialSessionToken) {
          headers.Authorization = `Bearer ${socialSessionToken}`;
        }

        if (targetMode === 'post') {
          const res = await fetch('/api/social/import/post', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              url: targetValue,
              platform: targetPlatform,
              domain: targetDomain,
            }),
          });
          const json = await res.json();
          if (!res.ok) {
            setImportErrorPlatform(
              (json?.platform as ImportPlatform) || targetPlatform
            );
            throw new Error(json?.error || 'Could not import post from URL.');
          }
          const post = json.post as ImportedSocialPost;
          setImportedPost(post);
          setImportedAccount(null);
          setPlatform(post.platform);
          setDomain(targetDomain);
          setText(post.text);
          void runPipeline(post.text, post.platform, limeTarget, targetDomain);
        } else if (targetMode === 'search') {
          const res = await fetch('/api/social/import/search', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              platform: targetPlatform,
              query: targetValue,
              domain: targetDomain,
            }),
          });
          const json = await res.json();
          if (!res.ok) {
            setImportErrorPlatform(
              (json?.platform as ImportPlatform) || targetPlatform
            );
            throw new Error(json?.error || 'Could not search social posts.');
          }
          setImportedAccount(json as ImportedAccountFeed);
          setImportedPost(null);
        } else {
          const res = await fetch('/api/social/import/account', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              platform: targetPlatform,
              account: targetValue,
              domain: targetDomain,
            }),
          });
          const json = await res.json();
          if (!res.ok) {
            setImportErrorPlatform(
              (json?.platform as ImportPlatform) || targetPlatform
            );
            throw new Error(json?.error || 'Could not import account posts.');
          }
          setImportedAccount(json as ImportedAccountFeed);
          setImportedPost(null);
        }
      } catch (err) {
        setImportErrorMsg(
          err instanceof Error ? err.message : 'Social media import failed.'
        );
      } finally {
        setImportLoading(false);
      }
    },
    [limeTarget, runPipeline, socialSessionToken]
  );

  const handleAnalyzeSmartInput = useCallback(
    async (
      rawInput: string,
      targetPlatform: SocialPlatform,
      targetDomain: AnalysisDomain
    ) => {
      const classified: ClassifiedAnalyzeInput = classifyAnalyzeInput(rawInput);
      if (classified.kind === 'empty') return;

      if (classified.kind === 'single-url') {
        const lower = classified.url.toLowerCase();
        let detected: ImportPlatform = 'YouTube';
        if (lower.includes('x.com') || lower.includes('twitter.com')) {
          detected = 'X';
        } else if (lower.includes('instagram.com') || lower.includes('instagr.am')) {
          detected = 'Instagram';
        } else if (lower.includes('tiktok.com')) {
          detected = 'TikTok';
        }
        setImportMode('post');
        setImportPlatform(detected);
        setImportDomain(targetDomain);
        setImportInputValue(classified.url);
        await runImport('post', detected, classified.url, targetDomain);
        return;
      }

      if (classified.kind === 'multi-entries' && classified.hasUrls) {
        setImportLoading(true);
        setImportErrorMsg(null);
        setImportErrorPlatform(null);
        setPipelineError(null);

        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (socialSessionToken) {
            headers.Authorization = `Bearer ${socialSessionToken}`;
          }

          const settled = await Promise.all(
            classified.entries.slice(0, 12).map(async (entry, idx) => {
              if (entry.kind === 'text') {
                const post: ImportedSocialPost = {
                  id: `manual-${Date.now()}-${idx}`,
                  platform:
                    targetPlatform === 'YouTube' ||
                    targetPlatform === 'X' ||
                    targetPlatform === 'TikTok' ||
                    targetPlatform === 'Instagram'
                      ? targetPlatform
                      : 'X',
                  authorName: `${targetPlatform} Post`,
                  postUrl: '',
                  text: entry.value,
                  sourceApi: 'Direct Post / Tweet Input',
                  analysis: analyzeText(entry.value, targetPlatform, targetDomain),
                };
                return { ok: true as const, post };
              }

              try {
                const res = await fetch('/api/social/import/post', {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    url: entry.value,
                    domain: targetDomain,
                  }),
                });
                const json = await res.json();
                if (!res.ok || !json?.post) {
                  return {
                    ok: false as const,
                    error: json?.error || `Could not import ${entry.value}`,
                  };
                }
                return { ok: true as const, post: json.post as ImportedSocialPost };
              } catch {
                return {
                  ok: false as const,
                  error: `Failed to reach server for ${entry.value}`,
                };
              }
            })
          );

          const importedPosts = settled
            .filter((item): item is { ok: true; post: ImportedSocialPost } => item.ok)
            .map((item) => item.post);
          const failures = settled.filter(
            (item): item is { ok: false; error: string } => !item.ok
          );

          if (importedPosts.length === 0) {
            setPipelineError(
              failures[0]?.error || 'Could not import any of the provided URLs.'
            );
            return;
          }

          if (failures.length > 0) {
            setPipelineError(
              `Imported ${importedPosts.length} item(s); ${failures.length} URL(s) could not be fetched (${failures[0].error}).`
            );
          }

          const feedPlatform = importedPosts[0].platform;
          setImportedPost(null);
          setImportedAccount({
            platform: feedPlatform,
            domain: targetDomain,
            accountName: 'Analyzed URLs & Posts',
            accountHandle: 'batch-analyze',
            sourceApi: 'Analyze URL & Post Batch',
            posts: importedPosts,
          });
        } finally {
          setImportLoading(false);
        }
        return;
      }

      setImportedAccount(null);
      if (importedPost && rawInput.trim() !== importedPost.text.trim()) {
        setImportedPost(null);
      }
      await runPipeline(rawInput, targetPlatform, limeTarget, targetDomain);
    },
    [importedPost, limeTarget, runImport, runPipeline, socialSessionToken]
  );

  const handleImportSubmit = () => {
    const trimmed = importInputValue.trim();
    const selectedProvider = providers.find((p) => p.platform === importPlatform);
    const hasConnectedOAuth = Boolean(selectedProvider?.connectedAccount);
    if (!trimmed && !(importMode === 'account' && hasConnectedOAuth)) {
      setImportErrorMsg(
        importMode === 'post'
          ? 'Paste a public social post URL to import.'
          : importMode === 'search'
          ? 'Enter a topic or keyword to search across social posts.'
          : 'Enter a social handle, channel URL, or connect your account in API & Accounts.'
      );
      return;
    }
    void runImport(importMode, importPlatform, trimmed, importDomain);
  };

  const handleImportInputChange = (val: string) => {
    setImportInputValue(val);
    setImportErrorMsg(null);
    if (importMode === 'post') {
      const lower = val.toLowerCase();
      if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
        setImportPlatform('YouTube');
      } else if (lower.includes('x.com') || lower.includes('twitter.com')) {
        setImportPlatform('X');
      } else if (lower.includes('tiktok.com')) {
        setImportPlatform('TikTok');
      } else if (lower.includes('instagram.com')) {
        setImportPlatform('Instagram');
      }
    }
  };

  const handleConnectOAuth = async (targetProvider: ImportPlatform) => {
    setOauthNotice(null);
    try {
      const headers: Record<string, string> = {};
      if (socialSessionToken) {
        headers.Authorization = `Bearer ${socialSessionToken}`;
      }
      const res = await fetch(
        `/api/social/oauth/${targetProvider.toLowerCase()}/url`,
        { headers }
      );
      const json = await res.json();
      if (!res.ok || !json?.url) {
        setExpandedSetup(targetProvider);
        setOauthNotice(
          json?.error ||
            `Add ${targetProvider} OAuth credentials to enable one-click account connection.`
        );
        return;
      }

      if (typeof json.callbackUrl === 'string') {
        try {
          expectedOauthOriginRef.current = new URL(json.callbackUrl).origin;
        } catch {
          expectedOauthOriginRef.current = window.location.origin;
        }
      }

      const popup = window.open(
        json.url as string,
        `oauth_${targetProvider.toLowerCase()}`,
        'width=600,height=720'
      );
      if (!popup) {
        setOauthNotice(
          'Browser popup was blocked. Please allow popups for this site and click Connect again.'
        );
      }
    } catch {
      setOauthNotice('Failed to start OAuth authorization flow.');
    }
  };

  const handleDisconnectOAuth = async (targetProvider: ImportPlatform) => {
    if (!socialSessionToken) return;
    try {
      await fetch(
        `/api/social/oauth/${targetProvider.toLowerCase()}/disconnect`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${socialSessionToken}` },
        }
      );
      setOauthNotice(`Disconnected ${targetProvider} account.`);
      void fetchProvidersStatus();
    } catch {
      // Ignore
    }
  };

  const handleImportConnectedAccount = (targetProvider: ImportPlatform) => {
    setImportMode('account');
    setImportPlatform(targetProvider);
    setImportInputValue('');
    setActiveTab('analyze');
    void runImport('account', targetProvider, '', importDomain);
  };

  const navItems = [
    { id: 'analyze' as const, label: 'Analyze', icon: ScanText },
    { id: 'comments' as const, label: 'Comments', icon: MessageSquare },
    { id: 'import' as const, label: 'API & Accounts', icon: PlugZap },
    { id: 'tracker' as const, label: `Tracker (${entries.length})`, icon: TrendingUp },
    { id: 'about' as const, label: 'About', icon: BookOpen },
  ];

  const activeMeta = VIEW_META[activeTab];

  useEffect(() => {
    if (activeTab !== 'analyze' || !pendingScrollIdRef.current) return;
    const targetId = pendingScrollIdRef.current;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          pendingScrollIdRef.current = null;
        }
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [activeTab]);

  const scrollToWorkspaceSection = (elementId: string) => {
    pendingScrollIdRef.current = elementId;
    if (activeTab === 'analyze') {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        pendingScrollIdRef.current = null;
      }
      return;
    }
    setActiveTab('analyze');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#ffffff] text-[#000000]">
      {/* Unified Blue Top Showcase Band (Header · Mobile Nav · Hero) with PixelSnow Backdrop */}
      <div className="relative overflow-hidden bg-gradient-to-b from-[#0d4bb3] via-[#1564db] to-[#2c83f7] border-b border-[#000000]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
        >
          <PixelSnow
            color="#ffffff"
            variant="snowflake"
            density={0.55}
            speed={1}
            wind={0.22}
            flakeSize={1}
            pixelSize={3}
            glow={0.85}
            twinkle={0.4}
            mouseInteraction={true}
            opacity={0.92}
          />
        </div>

        {/* Slush 3-Zone Top Navigation Bar (Logo Left · Pill Nav Center · Filled CTA Right) */}
        <header className="relative z-10 bg-transparent border-b border-[#000000]/25 px-4 sm:px-6 lg:px-8 py-2 sm:py-2.5">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2.5 sm:gap-4 lg:gap-6">
            <div className="flex items-center flex-1 min-w-0">
              <h1 className="font-display w-full min-w-0 text-[#ffffff]">
                <span className="sr-only">Aspect-Based Sentiment and Emotion tracker</span>
                <TextLoop
                  text="Aspect-Based Sentiment and Emotion tracker"
                  shape="wave"
                  speed={62}
                  direction="forward"
                  separator="✦"
                  curviness={5}
                  tilt={0}
                  fontSize={36}
                  fontWeight={800}
                  letterSpacing={1.5}
                  uppercase={false}
                  ribbon={false}
                  color="#ffffff"
                  edgeFade={0}
                  cross={false}
                  draggable
                  scrollBoost={0}
                  outline={false}
                  pauseOnHover
                  viewHeight={96}
                  preserveAspectRatio="xMidYMid slice"
                  className="text-loop--header"
                />
              </h1>
            </div>

          <nav
            aria-label="Analysis views"
            className="hidden lg:flex items-center gap-1 shrink-0"
          >
            {navItems.map((tab) => {
              const active = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full border border-[#000000] px-3 py-2 text-[12px] font-bold uppercase tracking-[0.032em] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000] ${
                    active
                      ? 'bg-[#000000] text-[#ffffff]'
                      : 'bg-[#ffffff] text-[#000000] hover:bg-[#ffd731]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            {activeTab === 'analyze' ? (
              <button
                type="button"
                onClick={() => setActiveTab('import')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#000000] bg-[#000000] px-3 sm:px-3.5 py-2 text-[11px] sm:text-[12px] font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
              >
                <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">API &amp; OAuth Setup</span>
                <span className="sm:hidden">OAuth</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('analyze')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#000000] bg-[#000000] px-3 sm:px-3.5 py-2 text-[11px] sm:text-[12px] font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#5c4ade] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
              >
                <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Analyze Post</span>
                <span className="sm:hidden">Analyze</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Pill Navigation Bar */}
      <nav
        aria-label="Mobile analysis views"
        className="relative z-10 lg:hidden bg-transparent border-b border-[#000000]/25 px-3 sm:px-4 py-2"
      >
        <div className="flex items-center flex-wrap gap-1.5">
          {navItems.map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full border border-[#000000] px-3 py-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.032em] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000] ${
                  active
                    ? 'bg-[#000000] text-[#ffffff]'
                    : 'bg-[#ffffff] text-[#000000] hover:bg-[#ffd731]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Band 1: Blue Hero Showcase with 3D Electric Blue Ribbon, PixelSnow & 2D Stickers */}
      <SlushHeroBand
        activeTab={activeTab}
        onJumpToAnalyze={() => scrollToWorkspaceSection('analyze-text')}
        onJumpToImport={() => scrollToWorkspaceSection('social-import-form')}
      />
      </div>

      {/* Band 2: Full-Bleed Paper White (#ffffff) Workspace */}
      <div className="flex-1 w-full bg-[#ffffff]">
        <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col">
          {/* Contextual View Title Bar */}
          <div className="pb-4 mb-6 border-b border-[#000000] flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.032em] text-[#000000]/70">
                <span>Workspace</span>
                <span aria-hidden="true">/</span>
                <span className="text-[#000000]">{activeMeta.title}</span>
              </div>
              <p className="mt-1 text-[15px] leading-[1.39] text-[#000000]/80 max-w-2xl">
                {activeMeta.subtitle}
              </p>
            </div>
          </div>

          <div key={activeTab} className="flex-1 panel-enter">
            {activeTab === 'analyze' && (
              <AnalyzeView
                platform={platform}
                domain={domain}
                text={text}
                pipelineData={pipelineData}
                pipelineLoading={pipelineLoading}
                pipelineError={pipelineError}
                limeTarget={limeTarget}
                onPlatformChange={setPlatform}
                onDomainChange={setDomain}
                onTextChange={(nextText) => {
                  setText(nextText);
                  if (importedPost && nextText.trim() !== importedPost.text.trim()) {
                    setImportedPost(null);
                  }
                }}
                onRunPipeline={(t, p, l, d) => {
                  setImportedAccount(null);
                  void runPipeline(t, p, l, d);
                }}
                onAnalyzeSubmitInput={(rawInput, p, d) =>
                  handleAnalyzeSmartInput(rawInput, p, d)
                }
                onSavePost={handleSavePost}
                onClear={() => {
                  setText('');
                  setPipelineData(null);
                  setPipelineError(null);
                  setImportedPost(null);
                  setImportedAccount(null);
                }}
                importMode={importMode}
                importPlatform={importPlatform}
                importDomain={importDomain}
                importInputValue={importInputValue}
                importLoading={importLoading}
                importErrorMsg={importErrorMsg}
                importErrorPlatform={importErrorPlatform}
                providers={providers}
                importedPost={importedPost}
                importedAccount={importedAccount}
                onImportModeChange={(nextMode) => {
                  setImportMode(nextMode);
                  setImportErrorMsg(null);
                  if (
                    nextMode === 'post' &&
                    (importInputValue.startsWith('@') || !importInputValue.startsWith('http'))
                  ) {
                    setImportInputValue('');
                  } else if (
                    nextMode !== 'post' &&
                    importInputValue.startsWith('http')
                  ) {
                    setImportInputValue('');
                  }
                }}
                onImportPlatformChange={(nextPlatform) => {
                  setImportPlatform(nextPlatform);
                  setImportErrorMsg(null);
                }}
                onImportDomainChange={setImportDomain}
                onImportInputChange={handleImportInputChange}
                onImportSubmit={handleImportSubmit}
                onQuickImport={(exMode, exPlatform, exValue, exDomain) => {
                  setImportMode(exMode);
                  setImportPlatform(exPlatform);
                  setImportDomain(exDomain);
                  setImportInputValue(exValue);
                  void runImport(exMode, exPlatform, exValue, exDomain);
                }}
                onImportClear={() => {
                  setImportInputValue('');
                  setImportErrorMsg(null);
                }}
                onOpenSetup={(targetPlatform) => {
                  if (targetPlatform) setExpandedSetup(targetPlatform);
                  setActiveTab('import');
                }}
                onDismissImportedPost={() => setImportedPost(null)}
                onDismissImportedAccount={() => setImportedAccount(null)}
                onInspectImportedAccountPost={(t, p, d, sourcePost) =>
                  handleInspectPost(t, p, d, sourcePost)
                }
                onSavePostResult={handleSavePostResult}
                onSaveBulkResults={handleSaveThreadComments}
                onOpenComments={(topic, targetPlatform, comments) => {
                  setImportedCommentSeed({
                    id: Date.now(),
                    topic,
                    platform: targetPlatform,
                    comments,
                  });
                  setActiveTab('comments');
                }}
              />
            )}

            {activeTab === 'comments' && (
              <CommentsView
                externalSeed={importedCommentSeed}
                onSaveThreadComments={handleSaveThreadComments}
                onInspectPost={(t, p) => handleInspectPost(t, p, 'General')}
              />
            )}

            {activeTab === 'import' && (
              <ImportView
                providers={providers}
                expandedSetup={expandedSetup}
                oauthNotice={oauthNotice}
                onExpandedSetupChange={setExpandedSetup}
                onConnectOAuth={handleConnectOAuth}
                onDisconnectOAuth={handleDisconnectOAuth}
                onImportConnectedAccount={handleImportConnectedAccount}
                onGoToAnalyzeImport={() => setActiveTab('analyze')}
              />
            )}

            {activeTab === 'tracker' && (
              <TrackerView
                entries={entries}
                onDeleteEntry={handleDeleteEntry}
                onClearAll={handleClearAll}
                onRestoreDemo={handleRestoreDemo}
                onLoadDemoData={handleLoadDemoData}
                onRemoveDemoData={handleRemoveDemoData}
                onInspectEntry={(entry) =>
                  handleInspectPost(
                    entry.result.text,
                    entry.result.platform,
                    entry.result.domain ?? 'General'
                  )
                }
                onGoToAnalyze={() => setActiveTab('analyze')}
              />
            )}

            {activeTab === 'about' && <AboutView />}
          </div>
        </main>
      </div>

      {/* Band 3: Concrete Gray (#cccccc) Showcase Footer Band */}
      <SlushFooterShowcaseBand
        entriesCount={entries.length}
        onOpenTracker={() => setActiveTab('tracker')}
        onOpenAbout={() => setActiveTab('about')}
      />
    </div>
  );
}
