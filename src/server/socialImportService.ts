import crypto from 'crypto';
import type { AnalysisDomain } from '../utils/lexicon.ts';
import { analyzeText } from '../utils/sentimentEngine.ts';
import type {
  ImportPlatform,
  ImportedAccountFeed,
  ImportedSocialPost,
  SocialProviderStatus,
} from '../utils/socialImportTypes.ts';
import {
  AgentReachError,
  agentReachImportInstagramAccount,
  agentReachImportXAccount,
  agentReachReadInstagramPost,
  agentReachSearchPlatform,
  fetchFxTwitterPost,
  getAgentReachSkillStatus,
} from './agentReachService.ts';

const ALLOWED_HOSTS: Record<ImportPlatform, ReadonlySet<string>> = {
  YouTube: new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'music.youtube.com',
  ]),
  X: new Set([
    'x.com',
    'www.x.com',
    'twitter.com',
    'www.twitter.com',
    'mobile.twitter.com',
  ]),
  TikTok: new Set([
    'tiktok.com',
    'www.tiktok.com',
    'm.tiktok.com',
    'vm.tiktok.com',
  ]),
  Instagram: new Set(['instagram.com', 'www.instagram.com', 'instagr.am']),
};

export interface ConnectedOAuthAccount {
  platform: ImportPlatform;
  accessToken: string;
  username: string;
  displayName: string;
  connectedAt: string;
}

interface PendingOAuthState {
  provider: ImportPlatform;
  sessionToken: string;
  codeVerifier?: string;
  redirectUri: string;
  createdAt: number;
}

const sessionVault = new Map<string, Map<ImportPlatform, ConnectedOAuthAccount>>();
const pendingStates = new Map<string, PendingOAuthState>();

const REQUEST_TIMEOUT_MS = 9000;

export class SocialImportError extends Error {
  statusCode: number;
  needsAuth: boolean;
  platform?: ImportPlatform;

  constructor(
    message: string,
    statusCode = 400,
    options?: { needsAuth?: boolean; platform?: ImportPlatform }
  ) {
    super(message);
    this.name = 'SocialImportError';
    this.statusCode = statusCode;
    this.needsAuth = Boolean(options?.needsAuth);
    this.platform = options?.platform;
  }
}

export function getAppBaseUrl(requestHost?: string, protocol = 'http'): string {
  const envAppUrl = process.env.APP_URL?.trim();
  if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
    return envAppUrl.replace(/\/+$/, '');
  }
  if (requestHost) {
    return `${protocol}://${requestHost}`.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getOAuthCallbackUrl(
  provider: ImportPlatform,
  baseUrl: string
): string {
  return `${baseUrl}/api/social/oauth/${provider.toLowerCase()}/callback`;
}

export function detectImportPlatformFromUrl(rawUrl: string): ImportPlatform | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    for (const platform of Object.keys(ALLOWED_HOSTS) as ImportPlatform[]) {
      if (ALLOWED_HOSTS[platform].has(host)) {
        return platform;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function parseAllowedSocialUrl(
  rawUrl: string,
  expectedPlatform?: ImportPlatform
): { url: URL; platform: ImportPlatform } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new SocialImportError('Please enter a social media post URL.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SocialImportError('Enter a valid https:// social media URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SocialImportError('Only https:// social media URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new SocialImportError('URLs containing credentials are not allowed.');
  }

  // Upgrade http -> https on allowlisted public domains
  if (parsed.protocol === 'http:') {
    parsed.protocol = 'https:';
  }

  const host = parsed.hostname.toLowerCase();
  const detected = detectImportPlatformFromUrl(parsed.toString());
  if (!detected) {
    throw new SocialImportError(
      'Supported URL hosts are YouTube (youtube.com, youtu.be), X (x.com, twitter.com), TikTok (tiktok.com), and Instagram (instagram.com).'
    );
  }

  if (expectedPlatform && detected !== expectedPlatform) {
    throw new SocialImportError(
      `This URL belongs to ${detected}, not ${expectedPlatform}. Switch the platform or paste a ${expectedPlatform} URL.`
    );
  }

  if (!ALLOWED_HOSTS[detected].has(host)) {
    throw new SocialImportError(`Unsupported host for ${detected}.`);
  }

  return { url: parsed, platform: detected };
}

export function normalizeSocialHandle(
  platform: ImportPlatform,
  rawInput: string
): { handle: string; channelId?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new SocialImportError('Enter an @username, channel ID, or profile URL.');
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const { url } = parseAllowedSocialUrl(trimmed, platform);
    const segments = url.pathname.split('/').filter(Boolean);
    if (platform === 'YouTube') {
      if (segments[0] === 'channel' && segments[1] && /^UC[A-Za-z0-9_-]{10,40}$/.test(segments[1])) {
        return { handle: segments[1], channelId: segments[1] };
      }
      if (segments[0]?.startsWith('@')) {
        const clean = segments[0].slice(1);
        if (/^[A-Za-z0-9._-]{1,64}$/.test(clean)) {
          return { handle: clean };
        }
      }
      if (segments[0] && /^[A-Za-z0-9._-]{1,64}$/.test(segments[0])) {
        return { handle: segments[0] };
      }
    } else if (segments[0]) {
      const clean = segments[0].replace(/^@/, '');
      if (/^[A-Za-z0-9._-]{1,64}$/.test(clean)) {
        return { handle: clean };
      }
    }
    throw new SocialImportError(`Could not extract a valid ${platform} handle from that URL.`);
  }

  const clean = trimmed.replace(/^@/, '');
  if (platform === 'YouTube' && /^UC[A-Za-z0-9_-]{10,40}$/.test(clean)) {
    return { handle: clean, channelId: clean };
  }
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(clean)) {
    throw new SocialImportError(
      'Handles may only contain letters, numbers, dots, underscores, or hyphens.'
    );
  }
  return { handle: clean };
}

export function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': ' ',
    '&mdash;': '—',
    '&ndash;': '–',
    '&hellip;': '...',
  };
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp|mdash|ndash|hellip);/g, (m) => named[m] ?? m);
}

export function stripXmlTags(input: string): string {
  return decodeHtmlEntities(
    input
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractTweetTextFromOembedHtml(html: string): string {
  const paragraphMatch = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
  const rawSegment = paragraphMatch ? paragraphMatch[1] : html;
  return stripXmlTags(rawSegment)
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ParsedYouTubeFeedEntry {
  videoId: string;
  title: string;
  description: string;
  publishedAt?: string;
  postUrl: string;
  views?: number;
}

export function parseYouTubeAtomFeed(xml: string): {
  channelTitle: string;
  channelUrl?: string;
  entries: ParsedYouTubeFeedEntry[];
} {
  const channelTitleMatch = xml.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/i);
  const channelTitle = channelTitleMatch ? stripXmlTags(channelTitleMatch[1]) : 'YouTube Channel';
  const channelLinkMatch = xml.match(
    /<author>[\s\S]*?<uri>([\s\S]*?)<\/uri>[\s\S]*?<\/author>/i
  );
  const channelUrl = channelLinkMatch ? stripXmlTags(channelLinkMatch[1]) : undefined;

  const entryBlocks = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
  const entries: ParsedYouTubeFeedEntry[] = [];

  for (const block of entryBlocks.slice(0, 10)) {
    const videoIdMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const descMatch = block.match(/<media:description>([\s\S]*?)<\/media:description>/i);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/i);
    const viewsMatch = block.match(/<media:statistics[^>]+views="(\d+)"/i);
    const linkMatch = block.match(/<link[^>]+href="([^"]+)"/i);

    const videoId = videoIdMatch ? videoIdMatch[1].trim() : '';
    const title = titleMatch ? stripXmlTags(titleMatch[1]) : '';
    const description = descMatch ? stripXmlTags(descMatch[1]) : '';
    if (!videoId || (!title && !description)) continue;

    entries.push({
      videoId,
      title,
      description,
      publishedAt: pubMatch?.[1]?.trim(),
      postUrl: linkMatch?.[1]?.trim() || `https://www.youtube.com/watch?v=${videoId}`,
      views: viewsMatch ? Number.parseInt(viewsMatch[1], 10) : undefined,
    });
  }

  return { channelTitle, channelUrl, entries };
}

export function extractYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0];
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  const vParam = url.searchParams.get('v');
  if (vParam && /^[A-Za-z0-9_-]{6,20}$/.test(vParam)) {
    return vParam;
  }
  const segments = url.pathname.split('/').filter(Boolean);
  if ((segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live') && segments[1]) {
    return /^[A-Za-z0-9_-]{6,20}$/.test(segments[1]) ? segments[1] : null;
  }
  return null;
}

export function extractXTweetId(url: URL): string | null {
  const match = url.pathname.match(/\/status\/(\d{1,25})/);
  return match ? match[1] : null;
}

export function composePostText(title?: string, body?: string): string {
  const cleanTitle = (title ?? '').trim();
  const cleanBody = (body ?? '').trim();
  if (cleanTitle && cleanBody) {
    // Avoid duplicating when description starts with exact title
    if (cleanBody.toLowerCase().startsWith(cleanTitle.toLowerCase())) {
      return cleanBody.slice(0, 1500);
    }
    const separator = /[.!?…]$/.test(cleanTitle) ? ' ' : '. ';
    return `${cleanTitle}${separator}${cleanBody}`.slice(0, 1500);
  }
  return (cleanTitle || cleanBody).slice(0, 1500);
}

async function fetchJson(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { ok: response.ok, status: response.status, data };
}

export function getBearerSessionToken(authHeader?: string): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9._-]{16,128})$/);
  return match ? match[1] : null;
}

function getConnectedAccount(
  sessionToken: string | null,
  platform: ImportPlatform
): ConnectedOAuthAccount | null {
  if (!sessionToken) return null;
  return sessionVault.get(sessionToken)?.get(platform) ?? null;
}

function saveConnectedAccount(
  sessionToken: string,
  account: ConnectedOAuthAccount
): void {
  let map = sessionVault.get(sessionToken);
  if (!map) {
    map = new Map();
    sessionVault.set(sessionToken, map);
  }
  map.set(account.platform, account);
}

export function disconnectOAuthAccount(
  sessionToken: string | null,
  platform: ImportPlatform
): boolean {
  if (!sessionToken) return false;
  return sessionVault.get(sessionToken)?.delete(platform) ?? false;
}

export function getSocialProvidersStatus(
  baseUrl: string,
  sessionToken: string | null
): SocialProviderStatus[] {
  const configs: Array<{
    platform: ImportPlatform;
    oauthConfigured: boolean;
    apiKeyConfigured: boolean;
    publicPostImportSupported: boolean;
    publicAccountImportSupported: boolean;
    envVars: string[];
  }> = [
    {
      platform: 'YouTube',
      oauthConfigured: Boolean(
        process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
      ),
      apiKeyConfigured: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
      publicPostImportSupported: true,
      publicAccountImportSupported: true,
      envVars: ['YOUTUBE_API_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    },
    {
      platform: 'X',
      oauthConfigured: Boolean(
        process.env.X_CLIENT_ID?.trim() && process.env.X_CLIENT_SECRET?.trim()
      ),
      apiKeyConfigured: Boolean(process.env.X_BEARER_TOKEN?.trim()),
      publicPostImportSupported: true,
      publicAccountImportSupported: true,
      envVars: ['X_BEARER_TOKEN', 'X_CLIENT_ID', 'X_CLIENT_SECRET'],
    },
    {
      platform: 'TikTok',
      oauthConfigured: Boolean(
        process.env.TIKTOK_CLIENT_KEY?.trim() && process.env.TIKTOK_CLIENT_SECRET?.trim()
      ),
      apiKeyConfigured: false,
      publicPostImportSupported: true,
      publicAccountImportSupported: false,
      envVars: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
    },
    {
      platform: 'Instagram',
      oauthConfigured: Boolean(
        process.env.INSTAGRAM_APP_ID?.trim() && process.env.INSTAGRAM_APP_SECRET?.trim()
      ),
      apiKeyConfigured: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN?.trim()),
      publicPostImportSupported: true,
      publicAccountImportSupported: true,
      envVars: ['INSTAGRAM_ACCESS_TOKEN', 'INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET'],
    },
  ];

  return configs.map((cfg) => {
    const connected = getConnectedAccount(sessionToken, cfg.platform);
    return {
      ...cfg,
      callbackUrl: getOAuthCallbackUrl(cfg.platform, baseUrl),
      connectedAccount: connected
        ? {
            username: connected.username,
            displayName: connected.displayName,
            connectedAt: connected.connectedAt,
          }
        : undefined,
    };
  });
}

// ---------------------------------------------------------------------------
// OAuth URL Construction & Token Exchange
// ---------------------------------------------------------------------------

function cleanupExpiredStates(): void {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [key, value] of pendingStates.entries()) {
    if (value.createdAt < cutoff) {
      pendingStates.delete(key);
    }
  }
}

export function createOAuthAuthorizationUrl(
  provider: ImportPlatform,
  baseUrl: string,
  existingSessionToken: string | null
): { url: string; callbackUrl: string } {
  cleanupExpiredStates();
  const sessionToken = existingSessionToken || crypto.randomBytes(24).toString('hex');
  const state = crypto.randomBytes(24).toString('hex');
  const callbackUrl = getOAuthCallbackUrl(provider, baseUrl);

  if (provider === 'YouTube') {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new SocialImportError(
        'YouTube account OAuth requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment Secrets.',
        400,
        { needsAuth: true, platform: 'YouTube' }
      );
    }
    pendingStates.set(state, { provider, sessionToken, redirectUri: callbackUrl, createdAt: Date.now() });
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/youtube.readonly',
      access_type: 'online',
      prompt: 'consent',
      state,
    });
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`, callbackUrl };
  }

  if (provider === 'X') {
    const clientId = process.env.X_CLIENT_ID?.trim();
    const clientSecret = process.env.X_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new SocialImportError(
        'X account OAuth requires X_CLIENT_ID and X_CLIENT_SECRET in environment Secrets.',
        400,
        { needsAuth: true, platform: 'X' }
      );
    }
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    pendingStates.set(state, {
      provider,
      sessionToken,
      codeVerifier,
      redirectUri: callbackUrl,
      createdAt: Date.now(),
    });
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: callbackUrl,
      scope: 'tweet.read users.read',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return { url: `https://twitter.com/i/oauth2/authorize?${params}`, callbackUrl };
  }

  if (provider === 'TikTok') {
    const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
    if (!clientKey || !clientSecret) {
      throw new SocialImportError(
        'TikTok account OAuth requires TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in environment Secrets.',
        400,
        { needsAuth: true, platform: 'TikTok' }
      );
    }
    pendingStates.set(state, { provider, sessionToken, redirectUri: callbackUrl, createdAt: Date.now() });
    const params = new URLSearchParams({
      client_key: clientKey,
      response_type: 'code',
      scope: 'user.info.basic,video.list',
      redirect_uri: callbackUrl,
      state,
    });
    return { url: `https://www.tiktok.com/v2/auth/authorize/?${params}`, callbackUrl };
  }

  // Instagram
  const appId = process.env.INSTAGRAM_APP_ID?.trim();
  const appSecret = process.env.INSTAGRAM_APP_SECRET?.trim();
  if (!appId || !appSecret) {
    throw new SocialImportError(
      'Instagram OAuth requires INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET in environment Secrets.',
      400,
      { needsAuth: true, platform: 'Instagram' }
    );
  }
  pendingStates.set(state, { provider, sessionToken, redirectUri: callbackUrl, createdAt: Date.now() });
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'instagram_business_basic,instagram_business_manage_comments',
    state,
  });
  return { url: `https://www.instagram.com/oauth/authorize?${params}`, callbackUrl };
}

export async function completeOAuthCallback(
  provider: ImportPlatform,
  code: string,
  state: string
): Promise<{
  sessionToken: string;
  redirectOrigin: string;
  account: Omit<ConnectedOAuthAccount, 'accessToken'>;
}> {
  const pending = pendingStates.get(state);
  if (!pending || pending.provider !== provider) {
    throw new SocialImportError('OAuth session state expired or invalid. Please try connecting again.');
  }
  pendingStates.delete(state);
  const redirectOrigin = new URL(pending.redirectUri).origin;

  if (provider === 'YouTube') {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new SocialImportError('YouTube OAuth credentials are not configured on the server.', 500);
    }
    const tokenRes = await fetchJson('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: pending.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenObj = tokenRes.data as { access_token?: string; error_description?: string } | null;
    if (!tokenRes.ok || !tokenObj?.access_token) {
      throw new SocialImportError(tokenObj?.error_description || 'Google OAuth token exchange failed.');
    }

    const meRes = await fetchJson(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
      { headers: { Authorization: `Bearer ${tokenObj.access_token}` } }
    );
    const ch = (meRes.data as { items?: Array<{ id?: string; snippet?: { title?: string; customUrl?: string } }> })?.items?.[0];
    const connected: ConnectedOAuthAccount = {
      platform: 'YouTube',
      accessToken: tokenObj.access_token,
      username: ch?.snippet?.customUrl?.replace(/^@/, '') || ch?.id || 'youtube_user',
      displayName: ch?.snippet?.title || 'Connected YouTube Channel',
      connectedAt: new Date().toISOString(),
    };
    saveConnectedAccount(pending.sessionToken, connected);
    const { accessToken: _hidden, ...publicInfo } = connected;
    return { sessionToken: pending.sessionToken, redirectOrigin, account: publicInfo };
  }

  if (provider === 'X') {
    const clientId = process.env.X_CLIENT_ID?.trim();
    const clientSecret = process.env.X_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new SocialImportError('X OAuth credentials are not configured on the server.', 500);
    }
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await fetchJson('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: pending.redirectUri,
        code_verifier: pending.codeVerifier || '',
      }),
    });
    const tokenObj = tokenRes.data as { access_token?: string; error_description?: string } | null;
    if (!tokenRes.ok || !tokenObj?.access_token) {
      throw new SocialImportError(tokenObj?.error_description || 'X OAuth token exchange failed.');
    }

    const meRes = await fetchJson('https://api.twitter.com/2/users/me', {
      headers: { Authorization: `Bearer ${tokenObj.access_token}` },
    });
    const user = (meRes.data as { data?: { username?: string; name?: string } })?.data;
    const connected: ConnectedOAuthAccount = {
      platform: 'X',
      accessToken: tokenObj.access_token,
      username: user?.username || 'x_user',
      displayName: user?.name || user?.username || 'Connected X Account',
      connectedAt: new Date().toISOString(),
    };
    saveConnectedAccount(pending.sessionToken, connected);
    const { accessToken: _hidden, ...publicInfo } = connected;
    return { sessionToken: pending.sessionToken, redirectOrigin, account: publicInfo };
  }

  if (provider === 'TikTok') {
    const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
    if (!clientKey || !clientSecret) {
      throw new SocialImportError('TikTok OAuth credentials are not configured on the server.', 500);
    }
    const tokenRes = await fetchJson('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: pending.redirectUri,
      }),
    });
    const tokenObj = tokenRes.data as { access_token?: string; error_description?: string } | null;
    if (!tokenRes.ok || !tokenObj?.access_token) {
      throw new SocialImportError(tokenObj?.error_description || 'TikTok OAuth token exchange failed.');
    }

    const meRes = await fetchJson(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username',
      { headers: { Authorization: `Bearer ${tokenObj.access_token}` } }
    );
    const user = (meRes.data as { data?: { user?: { username?: string; display_name?: string } } })?.data?.user;
    const connected: ConnectedOAuthAccount = {
      platform: 'TikTok',
      accessToken: tokenObj.access_token,
      username: user?.username || 'tiktok_user',
      displayName: user?.display_name || 'Connected TikTok Account',
      connectedAt: new Date().toISOString(),
    };
    saveConnectedAccount(pending.sessionToken, connected);
    const { accessToken: _hidden, ...publicInfo } = connected;
    return { sessionToken: pending.sessionToken, redirectOrigin, account: publicInfo };
  }

  // Instagram
  const appId = process.env.INSTAGRAM_APP_ID?.trim();
  const appSecret = process.env.INSTAGRAM_APP_SECRET?.trim();
  if (!appId || !appSecret) {
    throw new SocialImportError('Instagram OAuth credentials are not configured on the server.', 500);
  }
  const tokenRes = await fetchJson('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      grant_type: 'authorization_code',
      redirect_uri: pending.redirectUri,
      code,
    }),
  });
  const tokenObj = tokenRes.data as { access_token?: string; error_message?: string } | null;
  if (!tokenRes.ok || !tokenObj?.access_token) {
    throw new SocialImportError(tokenObj?.error_message || 'Instagram OAuth token exchange failed.');
  }
  const meRes = await fetchJson(
    'https://graph.instagram.com/me?fields=id,username,name',
    { headers: { Authorization: `Bearer ${tokenObj.access_token}` } }
  );
  const igUser = meRes.data as { username?: string; name?: string } | null;
  const connected: ConnectedOAuthAccount = {
    platform: 'Instagram',
    accessToken: tokenObj.access_token,
    username: igUser?.username || 'instagram_user',
    displayName: igUser?.name || igUser?.username || 'Connected Instagram Account',
    connectedAt: new Date().toISOString(),
  };
  saveConnectedAccount(pending.sessionToken, connected);
  const { accessToken: _hidden, ...publicInfo } = connected;
  return { sessionToken: pending.sessionToken, redirectOrigin, account: publicInfo };
}

// ---------------------------------------------------------------------------
// Single Post Import
// ---------------------------------------------------------------------------

export async function importSingleSocialPost(
  rawUrl: string,
  domain: AnalysisDomain,
  expectedPlatform?: ImportPlatform,
  sessionToken: string | null = null
): Promise<ImportedSocialPost> {
  const { url, platform } = parseAllowedSocialUrl(rawUrl, expectedPlatform);

  if (platform === 'YouTube') {
    return importYouTubePost(url, domain, sessionToken);
  }
  if (platform === 'X') {
    return importXPost(url, domain, sessionToken);
  }
  if (platform === 'TikTok') {
    return importTikTokPost(url, domain, sessionToken);
  }
  return importInstagramPost(url, domain, sessionToken);
}

async function resolveYouTubeChannelIdFromUrl(channelUrl: string): Promise<string | null> {
  try {
    const { url: parsed } = parseAllowedSocialUrl(channelUrl, 'YouTube');
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'channel' && parts[1] && /^UC[A-Za-z0-9_-]{10,40}$/.test(parts[1])) {
      return parts[1];
    }
    const resp = await fetch(parsed.toString(), {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ABSATracker/1.0)' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!resp.ok) return null;
    const html = await resp.text();
    const canonicalMatch = html.match(
      /<link[^>]+rel="canonical"[^>]+href="https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{10,40})"/
    );
    if (canonicalMatch) return canonicalMatch[1];
    const externalMatch = html.match(/"externalId":"(UC[A-Za-z0-9_-]{10,40})"/);
    if (externalMatch) return externalMatch[1];
    const fallbackMatch = html.match(/"channelId":"(UC[A-Za-z0-9_-]{10,40})"/);
    return fallbackMatch ? fallbackMatch[1] : null;
  } catch {
    return null;
  }
}

async function importYouTubePost(
  url: URL,
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedSocialPost> {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    throw new SocialImportError(
      'Enter a valid YouTube video or Shorts URL (for example https://www.youtube.com/watch?v=... or https://youtu.be/...).'
    );
  }

  const connected = getConnectedAccount(sessionToken, 'YouTube');
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  if (connected || apiKey) {
    const headers: Record<string, string> = {};
    const authParam = connected ? '' : `&key=${encodeURIComponent(apiKey!)}`;
    if (connected) {
      headers.Authorization = `Bearer ${connected.accessToken}`;
    }

    const videoRes = await fetchJson(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(videoId)}${authParam}`,
      { headers }
    );
    const item = (
      videoRes.data as {
        items?: Array<{
          id?: string;
          snippet?: {
            title?: string;
            description?: string;
            channelTitle?: string;
            channelId?: string;
            publishedAt?: string;
          };
          statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
        }>;
      }
    )?.items?.[0];

    if (item?.snippet) {
      let comments: string[] | undefined;
      try {
        const commRes = await fetchJson(
          `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(videoId)}&maxResults=20&order=relevance${authParam}`,
          { headers }
        );
        const commItems = (
          commRes.data as {
            items?: Array<{
              snippet?: { topLevelComment?: { snippet?: { textOriginal?: string } } };
            }>;
          }
        )?.items;
        if (commItems && commItems.length > 0) {
          comments = commItems
            .map((c) => c.snippet?.topLevelComment?.snippet?.textOriginal?.trim() || '')
            .filter(Boolean)
            .slice(0, 20);
        }
      } catch {
        // Comments may be disabled on the video
      }

      const fullText = composePostText(item.snippet.title, item.snippet.description);
      return {
        id: videoId,
        platform: 'YouTube',
        authorName: item.snippet.channelTitle || 'YouTube Creator',
        authorUrl: item.snippet.channelId
          ? `https://www.youtube.com/channel/${item.snippet.channelId}`
          : undefined,
        postUrl: `https://www.youtube.com/watch?v=${videoId}`,
        title: item.snippet.title,
        text: fullText,
        publishedAt: item.snippet.publishedAt,
        metrics: {
          views: item.statistics?.viewCount ? Number(item.statistics.viewCount) : undefined,
          likes: item.statistics?.likeCount ? Number(item.statistics.likeCount) : undefined,
          comments: item.statistics?.commentCount ? Number(item.statistics.commentCount) : undefined,
        },
        comments,
        sourceApi: connected ? 'YouTube Data API v3 (OAuth)' : 'YouTube Data API v3',
        analysis: analyzeText(fullText, 'YouTube', domain),
      };
    }
  }

  // Fallback: Public YouTube oEmbed + public channel Atom description lookup
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const oembedRes = await fetchJson(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`
  );
  const oembed = oembedRes.data as {
    title?: string;
    author_name?: string;
    author_url?: string;
  } | null;

  if (!oembedRes.ok || !oembed?.title) {
    throw new SocialImportError(
      'Could not load that YouTube video. Verify the video is public and the URL is valid.',
      404
    );
  }

  let description = '';
  let publishedAt: string | undefined;
  let views: number | undefined;
  if (oembed.author_url) {
    const channelId = await resolveYouTubeChannelIdFromUrl(oembed.author_url);
    if (channelId) {
      try {
        const xmlResp = await fetch(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
          { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
        );
        if (xmlResp.ok) {
          const parsedFeed = parseYouTubeAtomFeed(await xmlResp.text());
          const matched = parsedFeed.entries.find((e) => e.videoId === videoId);
          if (matched) {
            description = matched.description;
            publishedAt = matched.publishedAt;
            views = matched.views;
          }
        }
      } catch {
        // Optional enrichment
      }
    }
  }

  const fullText = composePostText(oembed.title, description);
  const handleMatch = oembed.author_url?.match(/\/@([A-Za-z0-9._-]+)/);

  return {
    id: videoId,
    platform: 'YouTube',
    authorName: oembed.author_name || 'YouTube Creator',
    authorHandle: handleMatch?.[1],
    authorUrl: oembed.author_url,
    postUrl: canonicalUrl,
    title: oembed.title,
    text: fullText,
    publishedAt,
    metrics: views !== undefined ? { views } : undefined,
    sourceApi: 'YouTube Public oEmbed',
    analysis: analyzeText(fullText, 'YouTube', domain),
  };
}

async function importXPost(
  url: URL,
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedSocialPost> {
  const tweetId = extractXTweetId(url);
  if (!tweetId) {
    throw new SocialImportError(
      'Enter a valid X/Twitter post URL containing /status/<id> (for example https://x.com/username/status/123456).'
    );
  }

  const connected = getConnectedAccount(sessionToken, 'X');
  const bearer = connected?.accessToken || process.env.X_BEARER_TOKEN?.trim();

  if (bearer) {
    const res = await fetchJson(
      `https://api.twitter.com/2/tweets/${encodeURIComponent(tweetId)}?tweet.fields=created_at,public_metrics,text&expansions=author_id&user.fields=name,username`,
      { headers: { Authorization: `Bearer ${bearer}` } }
    );
    const payload = res.data as {
      data?: {
        id: string;
        text: string;
        created_at?: string;
        public_metrics?: { like_count?: number; reply_count?: number };
      };
      includes?: { users?: Array<{ name?: string; username?: string }> };
    } | null;

    if (res.ok && payload?.data?.text) {
      const user = payload.includes?.users?.[0];
      const text = payload.data.text.trim();
      return {
        id: payload.data.id,
        platform: 'X',
        authorName: user?.name || 'X User',
        authorHandle: user?.username,
        authorUrl: user?.username ? `https://x.com/${user.username}` : undefined,
        postUrl: url.toString(),
        text,
        publishedAt: payload.data.created_at,
        metrics: {
          likes: payload.data.public_metrics?.like_count,
          comments: payload.data.public_metrics?.reply_count,
        },
        sourceApi: connected ? 'X API v2 (OAuth)' : 'X API v2',
        analysis: analyzeText(text, 'X', domain),
      };
    }
  }

  // Fallback 1 (Agent-Reach): Public FxTwitter JSON with rich metrics & timestamps
  const urlHandle = url.pathname.split('/').filter(Boolean)[0] || 'i';
  const fxTweet = await fetchFxTwitterPost(urlHandle, tweetId);
  if (fxTweet) {
    return {
      id: fxTweet.id,
      platform: 'X',
      authorName: fxTweet.authorName,
      authorHandle: fxTweet.authorHandle,
      authorUrl: fxTweet.authorUrl,
      postUrl: fxTweet.postUrl,
      text: fxTweet.text,
      publishedAt: fxTweet.publishedAt,
      metrics: {
        likes: fxTweet.likes,
        comments: fxTweet.replies,
        views: fxTweet.views,
      },
      sourceApi: 'Agent-Reach (FxTwitter Public)',
      analysis: analyzeText(fxTweet.text, 'X', domain),
    };
  }

  // Fallback 2: Official public X Publish oEmbed API
  const oembedRes = await fetchJson(
    `https://publish.twitter.com/oembed?url=${encodeURIComponent(url.toString())}&omit_script=true`
  );
  const oembed = oembedRes.data as {
    author_name?: string;
    author_url?: string;
    html?: string;
    url?: string;
  } | null;

  if (!oembedRes.ok || !oembed?.html) {
    throw new SocialImportError(
      'Could not load that X post. Make sure the post is public and the status URL is valid.',
      404
    );
  }

  const text = extractTweetTextFromOembedHtml(oembed.html);
  if (!text) {
    throw new SocialImportError('No text content was found inside that X post.');
  }
  const handleMatch = oembed.author_url?.match(/\/([A-Za-z0-9_]+)$/);

  return {
    id: tweetId,
    platform: 'X',
    authorName: oembed.author_name || 'X User',
    authorHandle: handleMatch?.[1],
    authorUrl: oembed.author_url,
    postUrl: oembed.url || url.toString(),
    text,
    sourceApi: 'X Public oEmbed',
    analysis: analyzeText(text, 'X', domain),
  };
}

export function resolveTikTokRedirectTarget(baseUrl: URL, location: string): URL {
  const resolvedHref = new URL(location, baseUrl).toString();
  return parseAllowedSocialUrl(resolvedHref, 'TikTok').url;
}

async function resolveTikTokUrlSafely(url: URL): Promise<URL> {
  if (url.hostname.toLowerCase() !== 'vm.tiktok.com') return url;
  const headResp = await fetch(url.toString(), {
    method: 'HEAD',
    redirect: 'manual',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const location = headResp.headers.get('location');
  if (!location) return url;
  return resolveTikTokRedirectTarget(url, location);
}

async function importTikTokPost(
  rawUrl: URL,
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedSocialPost> {
  const url = await resolveTikTokUrlSafely(rawUrl);
  const videoIdMatch = url.pathname.match(/\/video\/(\d+)/);
  const videoId = videoIdMatch?.[1];
  const connected = getConnectedAccount(sessionToken, 'TikTok');

  if (connected && videoId) {
    const res = await fetchJson(
      'https://open.tiktokapis.com/v2/video/query/?fields=id,title,video_description,create_time,like_count,comment_count,view_count,share_url',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${connected.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ filters: { video_ids: [videoId] } }),
      }
    );
    const vid = (
      res.data as {
        data?: {
          videos?: Array<{
            id: string;
            title?: string;
            video_description?: string;
            create_time?: number;
            like_count?: number;
            comment_count?: number;
            view_count?: number;
            share_url?: string;
          }>;
        };
      }
    )?.data?.videos?.[0];
    if (vid) {
      const fullText = composePostText(vid.title, vid.video_description);
      if (fullText) {
        return {
          id: vid.id,
          platform: 'TikTok',
          authorName: connected.displayName,
          authorHandle: connected.username,
          postUrl: vid.share_url || url.toString(),
          text: fullText,
          publishedAt: vid.create_time
            ? new Date(vid.create_time * 1000).toISOString()
            : undefined,
          metrics: {
            likes: vid.like_count,
            comments: vid.comment_count,
            views: vid.view_count,
          },
          sourceApi: 'TikTok Display API v2 (OAuth)',
          analysis: analyzeText(fullText, 'TikTok', domain),
        };
      }
    }
  }

  // Fallback: Official TikTok oEmbed API
  const oembedRes = await fetchJson(
    `https://www.tiktok.com/oembed?url=${encodeURIComponent(url.toString())}`
  );
  const oembed = oembedRes.data as {
    title?: string;
    author_name?: string;
    author_unique_id?: string;
    author_url?: string;
    embed_product_id?: string;
  } | null;

  if (!oembedRes.ok || !oembed?.embed_product_id) {
    throw new SocialImportError(
      'Could not load that TikTok video. Make sure the post is public and uses a full TikTok video URL.',
      404
    );
  }

  const caption = (oembed.title || '').trim();
  if (!caption) {
    throw new SocialImportError(
      'TikTok verified this video, but its public oEmbed endpoint did not expose a text caption for this clip. Connect your TikTok account via OAuth (or paste the caption directly into Analyze).',
      422,
      { needsAuth: true, platform: 'TikTok' }
    );
  }

  return {
    id: oembed.embed_product_id,
    platform: 'TikTok',
    authorName: oembed.author_name || 'TikTok Creator',
    authorHandle: oembed.author_unique_id,
    authorUrl: oembed.author_url,
    postUrl: url.toString(),
    text: caption,
    sourceApi: 'TikTok Public oEmbed',
    analysis: analyzeText(caption, 'TikTok', domain),
  };
}

async function importInstagramPost(
  url: URL,
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedSocialPost> {
  const connected = getConnectedAccount(sessionToken, 'Instagram');
  const accessToken = connected?.accessToken || process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  const cleanTargetPath = url.pathname.replace(/\/+$/, '');

  // 1. Try connected Instagram Graph API first if configured
  if (accessToken) {
    const mediaRes = await fetchJson(
      'https://graph.instagram.com/me/media?fields=id,caption,media_type,permalink,timestamp,like_count,comments_count&limit=25',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const mediaList = (
      mediaRes.data as {
        data?: Array<{
          id: string;
          caption?: string;
          permalink?: string;
          timestamp?: string;
          like_count?: number;
          comments_count?: number;
        }>;
      }
    )?.data;

    const matched = mediaList?.find((m) => {
      if (!m.permalink) return false;
      try {
        return new URL(m.permalink).pathname.replace(/\/+$/, '') === cleanTargetPath;
      } catch {
        return false;
      }
    });

    if (matched) {
      const caption = (matched.caption || '').trim();
      if (!caption) {
        throw new SocialImportError('That Instagram post has no caption text to analyze.');
      }

      let comments: string[] | undefined;
      try {
        const cRes = await fetchJson(
          `https://graph.instagram.com/${encodeURIComponent(matched.id)}/comments?fields=text&limit=20`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        const cItems = (cRes.data as { data?: Array<{ text?: string }> })?.data;
        if (cItems?.length) {
          comments = cItems.map((c) => c.text?.trim() || '').filter(Boolean);
        }
      } catch {
        // Optional comments read
      }

      return {
        id: matched.id,
        platform: 'Instagram',
        authorName: connected?.displayName || 'Instagram Account',
        authorHandle: connected?.username,
        postUrl: matched.permalink || url.toString(),
        text: caption,
        publishedAt: matched.timestamp,
        metrics: {
          likes: matched.like_count,
          comments: matched.comments_count,
        },
        comments,
        sourceApi: 'Instagram Graph API',
        analysis: analyzeText(caption, 'Instagram', domain),
      };
    }
  }

  // 2. Fallback to Meta oEmbed Read if app token is configured
  const appId = process.env.INSTAGRAM_APP_ID?.trim();
  const appSecret = process.env.INSTAGRAM_APP_SECRET?.trim();
  if (appId && appSecret) {
    const oembedToken = `${appId}|${appSecret}`;
    const oembedRes = await fetchJson(
      `https://graph.facebook.com/v20.0/instagram_oembed?url=${encodeURIComponent(url.toString())}&access_token=${encodeURIComponent(oembedToken)}`
    );
    const oembed = oembedRes.data as {
      author_name?: string;
      title?: string;
    } | null;
    if (oembedRes.ok && oembed?.title) {
      return {
        id: cleanTargetPath,
        platform: 'Instagram',
        authorName: oembed.author_name || 'Instagram Creator',
        postUrl: url.toString(),
        text: oembed.title.trim(),
        sourceApi: 'Meta Instagram oEmbed',
        analysis: analyzeText(oembed.title.trim(), 'Instagram', domain),
      };
    }
  }

  // 3. Agent-Reach zero-key public post extraction (Jina Reader + Exa Index)
  const reachPost = await agentReachReadInstagramPost(url, domain);
  if (reachPost) {
    return reachPost;
  }

  throw new SocialImportError(
    'Could not read a public caption for that Instagram post. Verify it is a public /p/ or /reel/ URL, or connect your Instagram account via OAuth / INSTAGRAM_ACCESS_TOKEN.',
    404,
    { needsAuth: true, platform: 'Instagram' }
  );
}

// ---------------------------------------------------------------------------
// Account / Channel Feed & Search Import
// ---------------------------------------------------------------------------

export async function importSocialAccountFeed(
  platform: ImportPlatform,
  rawAccountInput: string,
  domain: AnalysisDomain,
  sessionToken: string | null = null
): Promise<ImportedAccountFeed> {
  if (platform === 'YouTube') {
    return importYouTubeAccountFeed(rawAccountInput, domain, sessionToken);
  }
  if (platform === 'X') {
    return importXAccountFeed(rawAccountInput, domain, sessionToken);
  }
  if (platform === 'TikTok') {
    return importTikTokAccountFeed(domain, sessionToken);
  }
  return importInstagramAccountFeed(rawAccountInput, domain, sessionToken);
}

export async function searchSocialPostsWithAgentReach(
  platform: ImportPlatform,
  query: string,
  domain: AnalysisDomain
): Promise<ImportedAccountFeed> {
  try {
    return await agentReachSearchPlatform(platform, query, domain);
  } catch (err) {
    if (err instanceof AgentReachError) {
      throw new SocialImportError(
        err.message,
        err.code === 'BAD_INPUT' ? 400 : err.code === 'RATE_LIMITED' ? 429 : 404,
        { platform }
      );
    }
    throw err;
  }
}

export { getAgentReachSkillStatus };

async function importYouTubeAccountFeed(
  rawInput: string,
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedAccountFeed> {
  const connected = getConnectedAccount(sessionToken, 'YouTube');
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  // If user didn't specify a handle and has OAuth connected, fetch their own channel
  if (!rawInput.trim() && connected) {
    const chRes = await fetchJson(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails&mine=true',
      { headers: { Authorization: `Bearer ${connected.accessToken}` } }
    );
    const ch = (
      chRes.data as {
        items?: Array<{
          id?: string;
          snippet?: { title?: string; customUrl?: string };
          contentDetails?: { relatedPlaylists?: { uploads?: string } };
        }>;
      }
    )?.items?.[0];
    const uploadsId = ch?.contentDetails?.relatedPlaylists?.uploads;
    if (!ch || !uploadsId) {
      throw new SocialImportError('No YouTube channel uploads found for the connected account.', 404);
    }

    const plRes = await fetchJson(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(uploadsId)}&maxResults=10`,
      { headers: { Authorization: `Bearer ${connected.accessToken}` } }
    );
    const plItems = (
      plRes.data as {
        items?: Array<{
          snippet?: {
            title?: string;
            description?: string;
            publishedAt?: string;
            resourceId?: { videoId?: string };
          };
        }>;
      }
    )?.items ?? [];

    const posts: ImportedSocialPost[] = plItems
      .map((p) => {
        const videoId = p.snippet?.resourceId?.videoId || '';
        const text = composePostText(p.snippet?.title, p.snippet?.description);
        if (!videoId || !text) return null;
        return {
          id: videoId,
          platform: 'YouTube' as const,
          authorName: ch.snippet?.title || connected.displayName,
          authorHandle: ch.snippet?.customUrl?.replace(/^@/, '') || connected.username,
          postUrl: `https://www.youtube.com/watch?v=${videoId}`,
          title: p.snippet?.title,
          text,
          publishedAt: p.snippet?.publishedAt,
          sourceApi: 'YouTube Data API v3 (OAuth)',
          analysis: analyzeText(text, 'YouTube', domain),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return {
      platform: 'YouTube',
      domain,
      accountName: ch.snippet?.title || connected.displayName,
      accountHandle: ch.snippet?.customUrl?.replace(/^@/, '') || connected.username,
      accountUrl: ch.id ? `https://www.youtube.com/channel/${ch.id}` : undefined,
      sourceApi: 'YouTube Data API v3 (OAuth)',
      posts,
    };
  }

  const { handle, channelId: directChannelId } = normalizeSocialHandle('YouTube', rawInput);

  // Use YouTube Data API v3 if key is configured
  if (apiKey && !directChannelId) {
    const chRes = await fetchJson(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails&forHandle=${encodeURIComponent(handle)}&key=${encodeURIComponent(apiKey)}`
    );
    const ch = (
      chRes.data as {
        items?: Array<{
          id?: string;
          snippet?: { title?: string; customUrl?: string };
          contentDetails?: { relatedPlaylists?: { uploads?: string } };
        }>;
      }
    )?.items?.[0];
    const uploadsId = ch?.contentDetails?.relatedPlaylists?.uploads;
    if (ch && uploadsId) {
      const plRes = await fetchJson(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(uploadsId)}&maxResults=10&key=${encodeURIComponent(apiKey)}`
      );
      const plItems = (
        plRes.data as {
          items?: Array<{
            snippet?: {
              title?: string;
              description?: string;
              publishedAt?: string;
              resourceId?: { videoId?: string };
            };
          }>;
        }
      )?.items ?? [];
      const posts: ImportedSocialPost[] = plItems
        .map((p) => {
          const videoId = p.snippet?.resourceId?.videoId || '';
          const text = composePostText(p.snippet?.title, p.snippet?.description);
          if (!videoId || !text) return null;
          return {
            id: videoId,
            platform: 'YouTube' as const,
            authorName: ch.snippet?.title || handle,
            authorHandle: ch.snippet?.customUrl?.replace(/^@/, '') || handle,
            postUrl: `https://www.youtube.com/watch?v=${videoId}`,
            title: p.snippet?.title,
            text,
            publishedAt: p.snippet?.publishedAt,
            sourceApi: 'YouTube Data API v3',
            analysis: analyzeText(text, 'YouTube', domain),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return {
        platform: 'YouTube',
        domain,
        accountName: ch.snippet?.title || handle,
        accountHandle: handle,
        accountUrl: ch.id ? `https://www.youtube.com/channel/${ch.id}` : undefined,
        sourceApi: 'YouTube Data API v3',
        posts,
      };
    }
  }

  // Public YouTube channel resolution -> official Atom XML feed (works with zero API keys!)
  const resolvedChannelId =
    directChannelId ||
    (await resolveYouTubeChannelIdFromUrl(`https://www.youtube.com/@${encodeURIComponent(handle)}`));

  if (!resolvedChannelId) {
    throw new SocialImportError(
      `Could not find a public YouTube channel for "@${handle}". Try the full @handle or channel URL.`,
      404
    );
  }

  const xmlResp = await fetch(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(resolvedChannelId)}`,
    { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
  );
  if (!xmlResp.ok) {
    throw new SocialImportError('Failed to fetch YouTube channel feed.', 502);
  }

  const feed = parseYouTubeAtomFeed(await xmlResp.text());
  if (feed.entries.length === 0) {
    throw new SocialImportError(`No public videos found for "${feed.channelTitle}".`, 404);
  }

  const posts: ImportedSocialPost[] = feed.entries.map((entry) => {
    const text = composePostText(entry.title, entry.description);
    return {
      id: entry.videoId,
      platform: 'YouTube',
      authorName: feed.channelTitle,
      authorHandle: handle,
      authorUrl: feed.channelUrl,
      postUrl: entry.postUrl,
      title: entry.title,
      text,
      publishedAt: entry.publishedAt,
      metrics: entry.views !== undefined ? { views: entry.views } : undefined,
      sourceApi: 'YouTube Channel Feed',
      analysis: analyzeText(text, 'YouTube', domain),
    };
  });

  return {
    platform: 'YouTube',
    domain,
    accountName: feed.channelTitle,
    accountHandle: handle,
    accountUrl: feed.channelUrl || `https://www.youtube.com/channel/${resolvedChannelId}`,
    sourceApi: 'YouTube Channel Feed',
    posts,
  };
}

async function importXAccountFeed(
  rawInput: string,
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedAccountFeed> {
  const connected = getConnectedAccount(sessionToken, 'X');
  const bearer = connected?.accessToken || process.env.X_BEARER_TOKEN?.trim();

  if (!bearer) {
    if (!rawInput.trim()) {
      throw new SocialImportError(
        'Enter an X @handle (for example @OpenAI) or connect your X account via OAuth.',
        400,
        { needsAuth: true, platform: 'X' }
      );
    }
    const { handle } = normalizeSocialHandle('X', rawInput);
    try {
      return await agentReachImportXAccount(handle, domain);
    } catch (err) {
      if (err instanceof AgentReachError) {
        throw new SocialImportError(err.message, 404, { needsAuth: true, platform: 'X' });
      }
      throw err;
    }
  }

  let userId: string | undefined;
  let username: string;
  let displayName: string;

  if (!rawInput.trim() && connected) {
    const meRes = await fetchJson('https://api.twitter.com/2/users/me', {
      headers: { Authorization: `Bearer ${bearer}` },
    });
    const me = (meRes.data as { data?: { id?: string; username?: string; name?: string } })?.data;
    if (!meRes.ok || !me?.id) {
      throw new SocialImportError('Could not load connected X profile.', 502);
    }
    userId = me.id;
    username = me.username || connected.username;
    displayName = me.name || connected.displayName;
  } else {
    const { handle } = normalizeSocialHandle('X', rawInput);
    const userRes = await fetchJson(
      `https://api.twitter.com/2/users/by/username/${encodeURIComponent(handle)}`,
      { headers: { Authorization: `Bearer ${bearer}` } }
    );
    const u = (userRes.data as { data?: { id?: string; username?: string; name?: string } })?.data;
    if (!userRes.ok || !u?.id) {
      throw new SocialImportError(`Could not find X user "@${handle}".`, 404);
    }
    userId = u.id;
    username = u.username || handle;
    displayName = u.name || handle;
  }

  const tweetsRes = await fetchJson(
    `https://api.twitter.com/2/users/${encodeURIComponent(userId)}/tweets?max_results=10&tweet.fields=created_at,public_metrics,text`,
    { headers: { Authorization: `Bearer ${bearer}` } }
  );
  const tweets = (
    tweetsRes.data as {
      data?: Array<{
        id: string;
        text: string;
        created_at?: string;
        public_metrics?: { like_count?: number; reply_count?: number };
      }>;
    }
  )?.data;

  if (!tweetsRes.ok || !tweets || tweets.length === 0) {
    throw new SocialImportError(`No recent posts returned for "@${username}".`, 404);
  }

  const posts: ImportedSocialPost[] = tweets.map((t) => ({
    id: t.id,
    platform: 'X',
    authorName: displayName,
    authorHandle: username,
    authorUrl: `https://x.com/${username}`,
    postUrl: `https://x.com/${username}/status/${t.id}`,
    text: t.text.trim(),
    publishedAt: t.created_at,
    metrics: {
      likes: t.public_metrics?.like_count,
      comments: t.public_metrics?.reply_count,
    },
    sourceApi: connected ? 'X API v2 (OAuth)' : 'X API v2',
    analysis: analyzeText(t.text.trim(), 'X', domain),
  }));

  return {
    platform: 'X',
    domain,
    accountName: displayName,
    accountHandle: username,
    accountUrl: `https://x.com/${username}`,
    sourceApi: connected ? 'X API v2 (OAuth)' : 'X API v2',
    posts,
  };
}

async function importTikTokAccountFeed(
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedAccountFeed> {
  const connected = getConnectedAccount(sessionToken, 'TikTok');
  if (!connected) {
    throw new SocialImportError(
      'Importing a TikTok account feed requires connecting a TikTok account via Login Kit OAuth (TIKTOK_CLIENT_KEY & TIKTOK_CLIENT_SECRET). Single public TikTok video URLs can be imported directly.',
      401,
      { needsAuth: true, platform: 'TikTok' }
    );
  }

  const listRes = await fetchJson(
    'https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,create_time,like_count,comment_count,view_count,share_url',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${connected.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ max_count: 10 }),
    }
  );
  const videos = (
    listRes.data as {
      data?: {
        videos?: Array<{
          id: string;
          title?: string;
          video_description?: string;
          create_time?: number;
          like_count?: number;
          comment_count?: number;
          view_count?: number;
          share_url?: string;
        }>;
      };
    }
  )?.data?.videos;

  if (!listRes.ok || !videos || videos.length === 0) {
    throw new SocialImportError('No captioned videos found on the connected TikTok account.', 404);
  }

  const posts: ImportedSocialPost[] = videos
    .map((v) => {
      const text = composePostText(v.title, v.video_description);
      if (!text) return null;
      return {
        id: v.id,
        platform: 'TikTok' as const,
        authorName: connected.displayName,
        authorHandle: connected.username,
        postUrl: v.share_url || `https://www.tiktok.com/@${connected.username}/video/${v.id}`,
        text,
        publishedAt: v.create_time ? new Date(v.create_time * 1000).toISOString() : undefined,
        metrics: {
          likes: v.like_count,
          comments: v.comment_count,
          views: v.view_count,
        },
        sourceApi: 'TikTok Display API v2 (OAuth)',
        analysis: analyzeText(text, 'TikTok', domain),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    platform: 'TikTok',
    domain,
    accountName: connected.displayName,
    accountHandle: connected.username,
    sourceApi: 'TikTok Display API v2 (OAuth)',
    posts,
  };
}

async function importInstagramAccountFeed(
  rawInput: string,
  domain: AnalysisDomain,
  sessionToken: string | null
): Promise<ImportedAccountFeed> {
  const connected = getConnectedAccount(sessionToken, 'Instagram');
  const accessToken = connected?.accessToken || process.env.INSTAGRAM_ACCESS_TOKEN?.trim();

  if (!accessToken) {
    if (!rawInput.trim()) {
      throw new SocialImportError(
        'Enter a public Instagram @handle (for example @nasa) or connect your Instagram account via OAuth.',
        400,
        { needsAuth: true, platform: 'Instagram' }
      );
    }
    const { handle } = normalizeSocialHandle('Instagram', rawInput);
    try {
      return await agentReachImportInstagramAccount(handle, domain);
    } catch (err) {
      if (err instanceof AgentReachError) {
        throw new SocialImportError(err.message, 404, {
          needsAuth: true,
          platform: 'Instagram',
        });
      }
      throw err;
    }
  }

  const meRes = await fetchJson(
    'https://graph.instagram.com/me?fields=id,username,name',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const igUser = meRes.data as { id?: string; username?: string; name?: string } | null;

  const mediaRes = await fetchJson(
    'https://graph.instagram.com/me/media?fields=id,caption,permalink,timestamp,like_count,comments_count&limit=10',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const mediaList = (
    mediaRes.data as {
      data?: Array<{
        id: string;
        caption?: string;
        permalink?: string;
        timestamp?: string;
        like_count?: number;
        comments_count?: number;
      }>;
    }
  )?.data;

  if (!mediaRes.ok || !mediaList) {
    throw new SocialImportError('Could not load Instagram media feed.', 502);
  }

  const username = igUser?.username || connected?.username || 'instagram_user';
  const displayName = igUser?.name || igUser?.username || connected?.displayName || 'Instagram Account';

  const posts: ImportedSocialPost[] = mediaList
    .filter((m) => Boolean(m.caption && m.caption.trim()))
    .map((m) => {
      const text = m.caption!.trim();
      return {
        id: m.id,
        platform: 'Instagram',
        authorName: displayName,
        authorHandle: username,
        authorUrl: `https://www.instagram.com/${username}/`,
        postUrl: m.permalink || `https://www.instagram.com/${username}/`,
        text,
        publishedAt: m.timestamp,
        metrics: {
          likes: m.like_count,
          comments: m.comments_count,
        },
        sourceApi: 'Instagram Graph API',
        analysis: analyzeText(text, 'Instagram', domain),
      };
    });

  if (posts.length === 0) {
    throw new SocialImportError('No captioned posts were found on this Instagram account.', 404);
  }

  return {
    platform: 'Instagram',
    domain,
    accountName: displayName,
    accountHandle: username,
    accountUrl: `https://www.instagram.com/${username}/`,
    sourceApi: 'Instagram Graph API',
    posts,
  };
}
