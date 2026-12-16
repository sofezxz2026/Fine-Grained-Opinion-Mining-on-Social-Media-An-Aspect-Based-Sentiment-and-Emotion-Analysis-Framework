import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { DOMAIN_OPTIONS, type AnalysisDomain } from './src/utils/lexicon.ts';
import { explainWithLime, type LimeExplanation } from './src/utils/limeExplainer.ts';
import { analyzeWithNltk } from './src/utils/nltkAnalyzer.ts';
import { analyzeText, type SocialPlatform } from './src/utils/sentimentEngine.ts';
import { analyzeWithTextBlob } from './src/utils/textblobAnalyzer.ts';
import type {
  BatchPipelineResponse,
  FullPipelineResponse,
} from './src/utils/pipelineTypes.ts';
import {
  analyzeTransformerBatchSummary,
  analyzeWithTransformer,
  getTransformerHealth,
  predictTransformerBatchScores,
  warmUpTransformers,
} from './src/server/transformerService.ts';
import {
  SocialImportError,
  completeOAuthCallback,
  createOAuthAuthorizationUrl,
  disconnectOAuthAccount,
  getAgentReachSkillStatus,
  getAppBaseUrl,
  getBearerSessionToken,
  getSocialProvidersStatus,
  importSingleSocialPost,
  importSocialAccountFeed,
  searchSocialPostsWithAgentReach,
} from './src/server/socialImportService.ts';
import type { ImportPlatform } from './src/utils/socialImportTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_PLATFORMS = new Set<SocialPlatform>([
  'X',
  'Instagram',
  'Reddit',
  'TikTok',
  'YouTube',
  'Threads',
  'Facebook',
]);

const VALID_DOMAINS = new Set<AnalysisDomain>(DOMAIN_OPTIONS);

const VALID_LIME_TARGETS = new Set<LimeExplanation['targetModel']>([
  'transformer',
  'nltk',
  'textblob',
  'absa',
]);

const IMPORT_PLATFORM_MAP: Record<string, ImportPlatform> = {
  youtube: 'YouTube',
  x: 'X',
  twitter: 'X',
  tiktok: 'TikTok',
  instagram: 'Instagram',
};

function parseImportPlatformParam(raw: unknown): ImportPlatform | null {
  if (typeof raw !== 'string') return null;
  return IMPORT_PLATFORM_MAP[raw.trim().toLowerCase()] ?? null;
}

function safeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '256kb' }));

  // Start warming up HuggingFace ONNX models in background on boot
  warmUpTransformers();

  app.get('/api/pipeline/health', (_req, res) => {
    res.json({
      ok: true,
      engines: {
        nltk: 'vader-sentiment + natural BrillPOSTagger',
        textblob: 'PatternAnalyzer (polarity & subjectivity)',
        lime: 'LimeTextExplainer (cosine kernel + weighted ridge regression)',
        transformer: getTransformerHealth(),
      },
    });
  });

  app.post('/api/pipeline/analyze', async (req, res) => {
    const tStart = Date.now();
    try {
      const body = req.body as Record<string, unknown> | undefined;
      const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
      const rawPlatform =
        typeof body?.platform === 'string' && VALID_PLATFORMS.has(body.platform as SocialPlatform)
          ? (body.platform as SocialPlatform)
          : 'X';
      const rawDomain =
        typeof body?.domain === 'string' && VALID_DOMAINS.has(body.domain as AnalysisDomain)
          ? (body.domain as AnalysisDomain)
          : 'General';
      const rawLimeTarget =
        typeof body?.limeTarget === 'string' &&
        VALID_LIME_TARGETS.has(body.limeTarget as LimeExplanation['targetModel'])
          ? (body.limeTarget as LimeExplanation['targetModel'])
          : 'transformer';

      if (!rawText) {
        res.status(400).json({ error: 'Text input is required.' });
        return;
      }
      if (rawText.length > 5000) {
        res.status(400).json({ error: 'Text exceeds 5,000 character limit.' });
        return;
      }

      // 1. Rule-based ABSA
      const absa = analyzeText(rawText, rawPlatform, rawDomain);

      // 2. NLTK VADER + POS tagging
      const tNltk = Date.now();
      const nltk = analyzeWithNltk(rawText);
      const nltkMs = Date.now() - tNltk;

      // 3. TextBlob PatternAnalyzer
      const tTb = Date.now();
      const textblob = analyzeWithTextBlob(rawText);
      const textblobMs = Date.now() - tTb;

      // 4. Transformer (RoBERTa Sentiment + GoEmotions + Neural ABSA)
      const tTrans = Date.now();
      let transformer = null;
      let transformerError: string | undefined;
      try {
        transformer = await analyzeWithTransformer(rawText, absa.aspects);
      } catch (err) {
        transformerError =
          err instanceof Error ? err.message : 'Transformer inference unavailable';
      }
      const transformerMs = Date.now() - tTrans;

      // 5. LIME Explanation over chosen target model (falls back to NLTK if transformer unavailable)
      const effectiveLimeTarget: LimeExplanation['targetModel'] =
        rawLimeTarget === 'transformer' && !transformer ? 'nltk' : rawLimeTarget;

      const tLime = Date.now();
      const lime = await explainWithLime(
        rawText,
        effectiveLimeTarget,
        async (samples) => {
          if (effectiveLimeTarget === 'transformer') {
            return predictTransformerBatchScores(samples);
          }
          if (effectiveLimeTarget === 'nltk') {
            return samples.map((s) => analyzeWithNltk(s).vader.compound);
          }
          if (effectiveLimeTarget === 'textblob') {
            return samples.map((s) => analyzeWithTextBlob(s).polarity);
          }
          return samples.map((s) => analyzeText(s, rawPlatform, rawDomain).score);
        },
        { numSamples: effectiveLimeTarget === 'transformer' ? 48 : 80 }
      );
      const limeMs = Date.now() - tLime;

      const response: FullPipelineResponse = {
        text: rawText,
        platform: rawPlatform,
        absa,
        nltk,
        textblob,
        transformer,
        transformerError,
        lime,
        timingsMs: {
          nltk: nltkMs,
          textblob: textblobMs,
          transformer: transformerMs,
          lime: limeMs,
          total: Date.now() - tStart,
        },
      };

      res.json(response);
    } catch {
      res.status(500).json({ error: 'Pipeline execution failed.' });
    }
  });

  app.post('/api/pipeline/batch', async (req, res) => {
    const tStart = Date.now();
    try {
      const body = req.body as Record<string, unknown> | undefined;
      const rawComments = Array.isArray(body?.comments) ? body.comments : [];
      const comments = rawComments
        .filter((c): c is string => typeof c === 'string')
        .map((c) => c.trim())
        .filter((c) => c.length > 0 && c.length <= 2000)
        .slice(0, 50);

      const rawPlatform =
        typeof body?.platform === 'string' && VALID_PLATFORMS.has(body.platform as SocialPlatform)
          ? (body.platform as SocialPlatform)
          : 'Reddit';
      const rawDomain =
        typeof body?.domain === 'string' && VALID_DOMAINS.has(body.domain as AnalysisDomain)
          ? (body.domain as AnalysisDomain)
          : 'General';

      if (comments.length === 0) {
        res.status(400).json({ error: 'Provide at least one non-empty comment.' });
        return;
      }

      let transformerSummaries: Awaited<ReturnType<typeof analyzeTransformerBatchSummary>> | null =
        null;
      try {
        transformerSummaries = await analyzeTransformerBatchSummary(comments);
      } catch {
        transformerSummaries = null;
      }

      const items = comments.map((commentText, idx) => ({
        text: commentText,
        absa: analyzeText(commentText, rawPlatform, rawDomain),
        nltk: analyzeWithNltk(commentText),
        textblob: analyzeWithTextBlob(commentText),
        transformer: transformerSummaries ? transformerSummaries[idx] ?? null : null,
      }));

      const payload: BatchPipelineResponse = {
        platform: rawPlatform,
        items,
        durationMs: Date.now() - tStart,
      };
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Batch pipeline execution failed.' });
    }
  });

  // -------------------------------------------------------------------------
  // Social Media Post & Account Import APIs (YouTube, X, TikTok, Instagram)
  // -------------------------------------------------------------------------

  app.get('/api/social/status', (req, res) => {
    const baseUrl = getAppBaseUrl(req.get('host'), req.protocol);
    const sessionToken = getBearerSessionToken(req.get('authorization'));
    res.json({
      providers: getSocialProvidersStatus(baseUrl, sessionToken),
    });
  });

  app.get('/api/social/oauth/:provider/url', (req, res) => {
    const provider = parseImportPlatformParam(req.params.provider);
    if (!provider) {
      res.status(400).json({ error: 'Unsupported social provider.' });
      return;
    }
    try {
      const baseUrl = getAppBaseUrl(req.get('host'), req.protocol);
      const sessionToken = getBearerSessionToken(req.get('authorization'));
      const data = createOAuthAuthorizationUrl(provider, baseUrl, sessionToken);
      res.json(data);
    } catch (err) {
      if (err instanceof SocialImportError) {
        res.status(err.statusCode).json({
          error: err.message,
          needsAuth: err.needsAuth,
          platform: err.platform,
        });
        return;
      }
      res.status(500).json({ error: 'Failed to prepare OAuth authorization URL.' });
    }
  });

  app.get(
    ['/api/social/oauth/:provider/callback', '/api/social/oauth/:provider/callback/'],
    async (req, res) => {
      const provider = parseImportPlatformParam(req.params.provider);
      if (!provider) {
        res.status(400).send('Unsupported OAuth provider.');
        return;
      }

      const fallbackOrigin = new URL(
        getAppBaseUrl(req.get('host'), req.protocol)
      ).origin;
      const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';

      if (oauthError || !code || !state) {
        const errPayload = safeJsonForHtmlScript({
          type: 'SOCIAL_OAUTH_ERROR',
          provider,
          error: oauthError || 'Authorization was cancelled or missing code.',
        });
        const targetOriginJson = safeJsonForHtmlScript(fallbackOrigin);
        res.status(400).send(
          `<!doctype html><html><body><script>if(window.opener){window.opener.postMessage(${errPayload},${targetOriginJson});window.close();}</script><p>Authentication cancelled. You can close this window.</p></body></html>`
        );
        return;
      }

      try {
        const result = await completeOAuthCallback(provider, code, state);
        const okPayload = safeJsonForHtmlScript({
          type: 'SOCIAL_OAUTH_SUCCESS',
          provider,
          sessionToken: result.sessionToken,
          account: result.account,
        });
        const targetOriginJson = safeJsonForHtmlScript(
          result.redirectOrigin || fallbackOrigin
        );
        res.send(
          `<!doctype html><html><body><script>if(window.opener){window.opener.postMessage(${okPayload},${targetOriginJson});window.close();}else{window.location.href='/';}</script><p>Account connected successfully. This window should close automatically.</p></body></html>`
        );
      } catch (err) {
        const msg =
          err instanceof SocialImportError
            ? err.message
            : 'OAuth token exchange failed.';
        const failPayload = safeJsonForHtmlScript({
          type: 'SOCIAL_OAUTH_ERROR',
          provider,
          error: msg,
        });
        const targetOriginJson = safeJsonForHtmlScript(fallbackOrigin);
        res.status(400).send(
          `<!doctype html><html><body><script>if(window.opener){window.opener.postMessage(${failPayload},${targetOriginJson});window.close();}</script><p>Authentication could not be completed. You can close this window.</p></body></html>`
        );
      }
    }
  );

  app.post('/api/social/oauth/:provider/disconnect', (req, res) => {
    const provider = parseImportPlatformParam(req.params.provider);
    if (!provider) {
      res.status(400).json({ error: 'Unsupported social provider.' });
      return;
    }
    const sessionToken = getBearerSessionToken(req.get('authorization'));
    if (!sessionToken) {
      res.status(401).json({ error: 'No active account session.' });
      return;
    }
    disconnectOAuthAccount(sessionToken, provider);
    res.json({ ok: true, provider });
  });

  app.post('/api/social/import/post', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
      const expectedPlatform = parseImportPlatformParam(body?.platform) ?? undefined;
      const domain =
        typeof body?.domain === 'string' && VALID_DOMAINS.has(body.domain as AnalysisDomain)
          ? (body.domain as AnalysisDomain)
          : 'General';
      const sessionToken = getBearerSessionToken(req.get('authorization'));

      const post = await importSingleSocialPost(
        rawUrl,
        domain,
        expectedPlatform,
        sessionToken
      );
      res.json({ post });
    } catch (err) {
      if (err instanceof SocialImportError) {
        res.status(err.statusCode).json({
          error: err.message,
          needsAuth: err.needsAuth,
          platform: err.platform,
        });
        return;
      }
      res.status(500).json({ error: 'Could not import that social media post.' });
    }
  });

  app.post('/api/social/import/account', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      const platform = parseImportPlatformParam(body?.platform);
      if (!platform) {
        res.status(400).json({
          error: 'Select a supported platform: YouTube, X, TikTok, or Instagram.',
        });
        return;
      }
      const account = typeof body?.account === 'string' ? body.account.trim() : '';
      const domain =
        typeof body?.domain === 'string' && VALID_DOMAINS.has(body.domain as AnalysisDomain)
          ? (body.domain as AnalysisDomain)
          : 'General';
      const sessionToken = getBearerSessionToken(req.get('authorization'));

      const feed = await importSocialAccountFeed(
        platform,
        account,
        domain,
        sessionToken
      );
      res.json(feed);
    } catch (err) {
      if (err instanceof SocialImportError) {
        res.status(err.statusCode).json({
          error: err.message,
          needsAuth: err.needsAuth,
          platform: err.platform,
        });
        return;
      }
      res.status(500).json({ error: 'Could not import posts for that account.' });
    }
  });

  app.post('/api/social/import/search', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      const platform = parseImportPlatformParam(body?.platform);
      if (!platform) {
        res.status(400).json({
          error: 'Select a supported platform: YouTube, X, TikTok, or Instagram.',
        });
        return;
      }
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      if (!query) {
        res.status(400).json({ error: 'Enter a topic or keyword to search.' });
        return;
      }
      const domain =
        typeof body?.domain === 'string' && VALID_DOMAINS.has(body.domain as AnalysisDomain)
          ? (body.domain as AnalysisDomain)
          : 'General';

      const feed = await searchSocialPostsWithAgentReach(platform, query, domain);
      res.json(feed);
    } catch (err) {
      if (err instanceof SocialImportError) {
        res.status(err.statusCode).json({
          error: err.message,
          needsAuth: err.needsAuth,
          platform: err.platform,
        });
        return;
      }
      res.status(500).json({ error: 'Could not search social posts via Agent-Reach.' });
    }
  });

  app.get('/api/social/agent-reach/status', (_req, res) => {
    res.json(getAgentReachSkillStatus());
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ABSA NLP Pipeline server listening on http://localhost:${PORT}`);
  });
}

startServer();
