import type { AnalysisDomain } from '../utils/lexicon.ts';
import { analyzeText } from '../utils/sentimentEngine.ts';
import type {
  ImportPlatform,
  ImportedAccountFeed,
  ImportedSocialPost,
} from '../utils/socialImportTypes.ts';

const AGENT_REACH_TIMEOUT_MS = 10000;
const MAX_WEB_BODY_BYTES = 2 * 1024 * 1024; // 2 MB cap matching Agent-Reach WebChannel
const EXA_MCP_ENDPOINT = 'https://mcp.exa.ai/mcp';
const JINA_READER_BASE = 'https://r.jina.ai/';
const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const AGENT_REACH_SKILL_META = {
  name: 'agent-reach',
  version: '1.6.2',
  repository: 'https://github.com/Panniantong/Agent-Reach',
  description:
    'Zero-API-key multi-backend social & public web extraction (Exa MCP, Jina Reader, FxTwitter, YouTube search/Atom/WebVTT, and Instagram public lookup).',
} as const;

export interface ExaSearchItem {
  title: string | null;
  url: string | null;
  author: string | null;
  publishedAt: string | null;
  text: string;
  raw?: Record<string, string>;
}

export interface JinaParsedPage {
  url: string;
  title: string | null;
  publishedAt: string | null;
  text: string;
}

export interface YouTubeSearchHit {
  videoId: string;
  title: string;
  author: string;
  channelUrl?: string;
  snippet: string;
  publishedTimeText?: string;
  views?: number;
}

export interface AgentReachChannelStatus {
  platform: ImportPlatform | 'Web';
  channel: string;
  ready: boolean;
  backends: string[];
  capabilities: string[];
  notes: string;
}

export class AgentReachError extends Error {
  code:
    | 'NOT_FOUND'
    | 'NEED_LOGIN'
    | 'UPSTREAM_BROKEN'
    | 'RATE_LIMITED'
    | 'BAD_INPUT';

  constructor(
    code: AgentReachError['code'],
    message: string
  ) {
    super(message);
    this.name = 'AgentReachError';
    this.code = code;
  }
}

const LOGIN_WALL_TITLE_RE =
  /^(?:log\s*in|sign\s*in|join\s+(?:now|linkedin)|just\s+a\s+moment|prove\s+your\s+humanity|access\s+denied|security\s+verification|page\s+not\s+found|something\s+went\s+wrong|error)(?:\s*[-|·•:].*)?$/i;

const LOGIN_ONLY_BODY_RE =
  /^(?:(?:please\s+)?(?:log\s*in|sign\s*in)(?:\s+to\s+continue)?[.!?\s]*|log\s+into\s+instagram[\s\S]{0,180}forgot\s+password\??[\s\S]{0,120})+$/i;

const ANTIBOT_PATTERNS = [
  /security\s*verification/i,
  /prove\s+your\s+humanity/i,
  /captcha/i,
  /just\s+a\s+moment\.\.\./i,
  /cf-browser-verification/i,
  /enable\s+javascript\s+and\s+cookies\s+to\s+continue/i,
];

/**
 * Ported from Agent-Reach `public_web.py` + `web.py` readability guard:
 * rejects empty shells, login redirects (e.g. "Login • Instagram"), and bot challenge pages.
 */
export function isReadablePublicWebContent(title: string | null, text: string): boolean {
  const cleanText = text.trim();
  const cleanTitle = (title ?? '').trim();
  if (!cleanText) return false;
  if (cleanText.length < 40 && cleanTitle && cleanText.toLowerCase() === cleanTitle.toLowerCase()) {
    return false;
  }
  if (cleanTitle && LOGIN_WALL_TITLE_RE.test(cleanTitle)) {
    return false;
  }
  if (LOGIN_ONLY_BODY_RE.test(cleanText)) {
    return false;
  }
  if (
    cleanText.includes('Log into Instagram') &&
    cleanText.includes('accounts/login') &&
    cleanText.length < 900
  ) {
    return false;
  }
  if (
    cleanText.includes('accounts/login/?next=') &&
    !cleanText.includes('on Instagram:') &&
    cleanText.length < 1500
  ) {
    return false;
  }
  for (const pat of ANTIBOT_PATTERNS) {
    if (pat.test(cleanText.slice(0, 800))) {
      return false;
    }
  }
  return true;
}

/**
 * Parses Exa's `Title: / URL: / Published: / Author: / Highlights: / Text:` text blocks.
 * Ported directly from `agent_reach/channels/web.py` `_parse_exa_text`.
 */
export function parseExaTextBlocks(rawText: string): ExaSearchItem[] {
  const headerRe = /^(Title|URL|Published|Author):\s*(.*)$/;
  const items: ExaSearchItem[] = [];
  const blocks = (`\n${rawText.trim()}`).split(/\n(?=Title:\s)/);

  for (const rawBlock of blocks) {
    const block = rawBlock.trim();
    if (!block.startsWith('Title:')) continue;

    const fields: Record<string, string> = {};
    const body: string[] = [];
    const lines = block.split(/\r?\n/);
    let i = 0;

    while (i < lines.length) {
      const m = lines[i].match(headerRe);
      if (!m) break;
      fields[m[1].toLowerCase()] = m[2].trim();
      i++;
    }

    for (; i < lines.length; i++) {
      const trimmedLine = lines[i].trim();
      if (trimmedLine === 'Highlights:' || trimmedLine === 'Text:') continue;
      body.push(lines[i]);
    }

    const na = (v?: string): string | null =>
      !v || v === 'N/A' ? null : v;

    items.push({
      title: na(fields.title),
      url: na(fields.url),
      author: na(fields.author),
      publishedAt: na(fields.published),
      text: body.join('\n').trim(),
      raw: fields,
    });
  }

  return items;
}

/**
 * Parses Exa MCP SSE (`event: message\ndata: {...}`) or JSON response payloads.
 */
export function parseExaMcpPayload(rawResponse: string): ExaSearchItem[] {
  const dataLines = rawResponse
    .split(/\r?\n/)
    .filter((ln) => ln.startsWith('data:'))
    .map((ln) => ln.slice(5).trim())
    .filter(Boolean);

  const candidateJson = dataLines.length > 0 ? dataLines[dataLines.length - 1] : rawResponse.trim();
  if (!candidateJson) return [];

  const msg = JSON.parse(candidateJson) as {
    error?: { message?: string };
    result?: {
      isError?: boolean;
      content?: Array<{ type?: string; text?: string }>;
    };
  };

  if (msg.error) {
    throw new AgentReachError('UPSTREAM_BROKEN', msg.error.message || 'Exa MCP error');
  }

  const text = (msg.result?.content ?? [])
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text!)
    .join('\n');

  if (msg.result?.isError) {
    throw new AgentReachError('UPSTREAM_BROKEN', text || 'Exa MCP returned an error');
  }

  return parseExaTextBlocks(text);
}

/**
 * Parses Jina Reader plain text/markdown output (`Title:`, `Published Time:`, `Markdown Content:`).
 * Handles both multi-line headers and inline-concatenated `text/plain` headers.
 */
export function parseJinaReaderResponse(url: string, body: string): JinaParsedPage {
  const normalized = body.replace(
    /([^\r\n])((?:URL Source|Final URL|Published Time|Markdown Content):)/g,
    '$1\n$2'
  );
  const titleMatch = normalized.match(/^Title:\s*(.*)$/m);
  const publishedMatch = normalized.match(/^Published Time:\s*(.*)$/m);
  const finalUrlMatch = normalized.match(/^(?:Final URL|URL Source):\s*(.*)$/m);
  const contentIdx = normalized.indexOf('Markdown Content:');
  const content =
    contentIdx !== -1
      ? normalized.slice(contentIdx + 'Markdown Content:'.length)
      : normalized;

  return {
    url: finalUrlMatch?.[1]?.trim() || url,
    title: titleMatch?.[1]?.trim() || null,
    publishedAt: publishedMatch?.[1]?.trim() || null,
    text: content.trim(),
  };
}

/**
 * Ported from `agent_reach/channels/youtube.py` `vtt_to_text`:
 * converts WebVTT subtitles into clean deduplicated transcript text.
 */
export function vttToText(vtt: string): string {
  const vttTimeRe = /^\d{2}:\d{2}(?::\d{2})?\.\d{3}\s+-->\s+/;
  const tagRe = /<[^>]+>/g;
  const out: string[] = [];
  let inCue = false;
  let blockStart = true;
  let metadata = false;

  for (const line of vtt.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) {
      inCue = false;
      blockStart = true;
      metadata = false;
      continue;
    }
    if (blockStart) {
      blockStart = false;
      metadata = s === 'NOTE' || s === 'STYLE' || s === 'REGION' || s.startsWith('NOTE ') || s.startsWith('NOTE\t');
    }
    if (metadata) continue;
    if (vttTimeRe.test(s)) {
      inCue = true;
      continue;
    }
    if (!inCue) continue;

    const clean = s
      .replace(tagRe, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();

    if (clean && (out.length === 0 || out[out.length - 1] !== clean)) {
      out.push(clean);
    }
  }
  return out.join('\n');
}

/**
 * Extracts Instagram post metadata & caption from Jina Reader output.
 * Handles formats like: `Title: NASA on Instagram: "The time has come..."`
 */
export function extractInstagramPostFromJina(
  postUrl: string,
  parsed: JinaParsedPage
): {
  authorName: string;
  authorHandle?: string;
  caption: string;
  publishedAt?: string;
} | null {
  if (!isReadablePublicWebContent(parsed.title, parsed.text) && !parsed.title?.includes('on Instagram:')) {
    return null;
  }

  let authorName = 'Instagram Creator';
  let caption = '';

  if (parsed.title) {
    const quotedMatch = parsed.title.match(
      /^(.+?)\s+on\s+Instagram:\s*[""\u201c]([\s\S]+)[""\u201d]$/i
    );
    if (quotedMatch) {
      authorName = quotedMatch[1].trim();
      caption = quotedMatch[2].replace(/\u00a0/g, ' ').trim();
    } else {
      const plainAuthor = parsed.title.match(/^(.+?)\s+on\s+Instagram/i);
      if (plainAuthor) {
        authorName = plainAuthor[1].trim();
      }
    }
  }

  // Fallback to cleaned Markdown body only if Title lacked the quoted caption
  if (!caption) {
    const strippedBody = parsed.text
      .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\* \* \*/g, ' ');

    const bodyLines = strippedBody
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length > 0 &&
          !l.startsWith('Log in') &&
          !l.startsWith('Sign up') &&
          !/^https?:\/\/www\.instagram\.com\/accounts\//.test(l)
      );

    if (bodyLines.length > 0) {
      caption = bodyLines.join(' ').replace(/\s+/g, ' ').trim();
    }
  }

  if (!caption || caption.length < 4) return null;

  // Check for explicit @handle mention or fallback slug from author name
  const handleFromUrl = postUrl.match(/instagram\.com\/([A-Za-z0-9._]+)\/(?:p|reel|tv)\//i)?.[1];
  const handleFromAuthor =
    !handleFromUrl && /^[A-Za-z0-9._]{2,30}$/.test(authorName)
      ? authorName.toLowerCase()
      : handleFromUrl;

  return {
    authorName,
    authorHandle: handleFromAuthor,
    caption: caption.slice(0, 1500),
    publishedAt: parsed.publishedAt ?? undefined,
  };
}

/**
 * Extracts clean Instagram post caption + author handle from an Exa search result block.
 */
export function extractInstagramPostFromExaItem(item: ExaSearchItem): {
  id: string;
  postUrl: string;
  authorName: string;
  authorHandle?: string;
  caption: string;
  publishedAt?: string;
} | null {
  if (!item.url) return null;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(item.url);
  } catch {
    return null;
  }
  const host = parsedUrl.hostname.toLowerCase();
  if (!host.endsWith('instagram.com') && host !== 'instagr.am') return null;

  const codeMatch = parsedUrl.pathname.match(/\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/);
  if (!codeMatch) return null;
  const code = codeMatch[1];

  const lines = item.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Exa highlights on Instagram often start with: Instagram / <handle> / <handle> / • Follow / --- / <age like 36w> / <caption...>
  let authorHandle: string | undefined;
  let startIdx = 0;
  while (startIdx < lines.length && startIdx < 8) {
    const ln = lines[startIdx];
    if (/^instagram$/i.test(ln)) {
      startIdx++;
      continue;
    }
    if (
      /^[•·\-–—]+$/.test(ln) ||
      /^(?:[•·]\s*)?follow$/i.test(ln) ||
      /^\d+[smhdwy]$/i.test(ln) ||
      /^likes?$/i.test(ln) ||
      /^comments?$/i.test(ln)
    ) {
      startIdx++;
      continue;
    }
    if (!authorHandle && /^[A-Za-z0-9._]{2,30}$/.test(ln)) {
      authorHandle = ln.toLowerCase();
      startIdx++;
      continue;
    }
    if (authorHandle && ln.toLowerCase() === authorHandle) {
      startIdx++;
      continue;
    }
    break;
  }

  let caption = lines
    .slice(startIdx)
    .join(' ')
    .replace(/^(?:[•·]\s*follow\b\s*)+/i, '')
    .replace(/^(?:[-–—]{2,}\s*)+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!caption && item.title) {
    const quoted = item.title.match(/on\s+Instagram:\s*[""\u201c]([\s\S]+)[""\u201d]$/i);
    if (quoted) caption = quoted[1].trim();
  }
  if (!caption || !isReadablePublicWebContent(item.title, caption)) {
    return null;
  }

  const authorFromTitle = item.title?.match(/^(.+?)\s+on\s+Instagram/i)?.[1]?.trim();
  const authorName = authorFromTitle || authorHandle || 'Instagram Creator';

  return {
    id: code,
    postUrl: `https://www.instagram.com/p/${code}/`,
    authorName,
    authorHandle,
    caption: caption.slice(0, 1500),
    publishedAt: item.publishedAt ?? undefined,
  };
}

/**
 * Extracts public YouTube video results from YouTube's search HTML (`ytInitialData`).
 */
export function parseYouTubeSearchHtml(html: string, limit = 8): YouTubeSearchHit[] {
  const marker = 'var ytInitialData = ';
  const idx = html.indexOf(marker);
  if (idx === -1) return [];
  const start = idx + marker.length;
  const end = html.indexOf(';</script>', start);
  if (end === -1) return [];

  try {
    const data = JSON.parse(html.slice(start, end)) as {
      contents?: {
        twoColumnSearchResultsRenderer?: {
          primaryContents?: {
            sectionListRenderer?: {
              contents?: Array<{
                itemSectionRenderer?: {
                  contents?: Array<{
                    videoRenderer?: {
                      videoId?: string;
                      title?: { runs?: Array<{ text?: string }> };
                      ownerText?: {
                        runs?: Array<{
                          text?: string;
                          navigationEndpoint?: {
                            browseEndpoint?: { canonicalBaseUrl?: string };
                          };
                        }>;
                      };
                      publishedTimeText?: { simpleText?: string };
                      viewCountText?: { simpleText?: string };
                      detailedMetadataSnippets?: Array<{
                        snippetText?: { runs?: Array<{ text?: string }> };
                      }>;
                    };
                  }>;
                };
              }>;
            };
          };
        };
      };
    };

    const sections =
      data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents ?? [];
    const hits: YouTubeSearchHit[] = [];

    for (const sec of sections) {
      for (const item of sec.itemSectionRenderer?.contents ?? []) {
        const vr = item.videoRenderer;
        if (!vr?.videoId) continue;
        const title = (vr.title?.runs ?? []).map((r) => r.text ?? '').join('').trim();
        if (!title) continue;
        const author = vr.ownerText?.runs?.[0]?.text?.trim() || 'YouTube Creator';
        const canonicalPath =
          vr.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl;
        const snippet = (vr.detailedMetadataSnippets?.[0]?.snippetText?.runs ?? [])
          .map((r) => r.text ?? '')
          .join('')
          .trim();

        const viewRaw = vr.viewCountText?.simpleText?.replace(/[^\d]/g, '');
        const views = viewRaw ? Number.parseInt(viewRaw, 10) : undefined;

        hits.push({
          videoId: vr.videoId,
          title,
          author,
          channelUrl: canonicalPath ? `https://www.youtube.com${canonicalPath}` : undefined,
          snippet,
          publishedTimeText: vr.publishedTimeText?.simpleText,
          views: Number.isFinite(views) ? views : undefined,
        });

        if (hits.length >= limit) return hits;
      }
    }
    return hits;
  } catch {
    return [];
  }
}

export async function searchExaPublicWeb(
  query: string,
  numResults = 6
): Promise<ExaSearchItem[]> {
  const resp = await fetch(EXA_MCP_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'User-Agent': DEFAULT_UA,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name: 'web_search_exa',
        arguments: {
          query,
          numResults,
        },
      },
    }),
    signal: AbortSignal.timeout(AGENT_REACH_TIMEOUT_MS),
  });

  if (resp.status === 429) {
    throw new AgentReachError(
      'RATE_LIMITED',
      'Agent-Reach public search is temporarily rate limited. Please retry in a moment.'
    );
  }
  if (!resp.ok) {
    throw new AgentReachError(
      'UPSTREAM_BROKEN',
      `Agent-Reach public search returned HTTP ${resp.status}.`
    );
  }

  const raw = await resp.text();
  return parseExaMcpPayload(raw).slice(0, numResults);
}

export async function readJinaPublicWeb(allowedTargetUrl: URL): Promise<JinaParsedPage> {
  if (allowedTargetUrl.protocol !== 'https:' && allowedTargetUrl.protocol !== 'http:') {
    throw new AgentReachError('BAD_INPUT', 'Only http/https URLs can be read.');
  }

  const jinaUrl = `${JINA_READER_BASE}${allowedTargetUrl.toString()}`;
  const resp = await fetch(jinaUrl, {
    headers: {
      Accept: 'text/plain',
      'User-Agent': 'AgentReach/1.6.2',
    },
    signal: AbortSignal.timeout(AGENT_REACH_TIMEOUT_MS),
  });

  if (resp.status === 429) {
    throw new AgentReachError(
      'RATE_LIMITED',
      'Jina Reader is temporarily rate limited. Please retry shortly.'
    );
  }
  if (!resp.ok) {
    throw new AgentReachError(
      'UPSTREAM_BROKEN',
      `Public web reader returned HTTP ${resp.status}.`
    );
  }

  const text = (await resp.text()).slice(0, MAX_WEB_BODY_BYTES);
  const parsed = parseJinaReaderResponse(allowedTargetUrl.toString(), text);
  if (!isReadablePublicWebContent(parsed.title, parsed.text)) {
    throw new AgentReachError(
      'NEED_LOGIN',
      'The target page presented a login or verification wall instead of public post text.'
    );
  }
  return parsed;
}

export async function fetchFxTwitterPost(
  userHandleOrAny: string,
  tweetId: string
): Promise<{
  id: string;
  text: string;
  authorName: string;
  authorHandle: string;
  authorUrl?: string;
  postUrl: string;
  publishedAt?: string;
  likes?: number;
  replies?: number;
  views?: number;
} | null> {
  const safeUser = /^[A-Za-z0-9_]{1,40}$/.test(userHandleOrAny)
    ? userHandleOrAny
    : 'i';
  if (!/^\d{1,25}$/.test(tweetId)) return null;

  try {
    const resp = await fetch(
      `https://api.fxtwitter.com/${encodeURIComponent(safeUser)}/status/${encodeURIComponent(tweetId)}`,
      {
        headers: { 'User-Agent': 'AgentReach/1.6.2' },
        signal: AbortSignal.timeout(AGENT_REACH_TIMEOUT_MS),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      code?: number;
      tweet?: {
        id?: string;
        url?: string;
        text?: string;
        created_at?: string;
        likes?: number;
        replies?: number;
        views?: number;
        author?: {
          name?: string;
          screen_name?: string;
          url?: string;
        };
      };
    };
    const t = json.tweet;
    if (!t?.text?.trim()) return null;
    const handle = t.author?.screen_name || safeUser;
    return {
      id: t.id || tweetId,
      text: t.text.trim().slice(0, 1500),
      authorName: t.author?.name || handle || 'X User',
      authorHandle: handle,
      authorUrl: t.author?.url || `https://x.com/${handle}`,
      postUrl: t.url || `https://x.com/${handle}/status/${tweetId}`,
      publishedAt: t.created_at,
      likes: t.likes,
      replies: t.replies,
      views: t.views,
    };
  } catch {
    return null;
  }
}

export async function fetchFxTwitterProfile(handle: string): Promise<{
  name: string;
  screenName: string;
  description?: string;
  url: string;
} | null> {
  const clean = handle.replace(/^@/, '');
  if (!/^[A-Za-z0-9_]{1,40}$/.test(clean)) return null;
  try {
    const resp = await fetch(
      `https://api.fxtwitter.com/${encodeURIComponent(clean)}`,
      {
        headers: { 'User-Agent': 'AgentReach/1.6.2' },
        signal: AbortSignal.timeout(AGENT_REACH_TIMEOUT_MS),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      user?: {
        name?: string;
        screen_name?: string;
        description?: string;
        url?: string;
      };
    };
    if (!json.user?.screen_name) return null;
    return {
      name: json.user.name || json.user.screen_name,
      screenName: json.user.screen_name,
      description: json.user.description,
      url: json.user.url || `https://x.com/${json.user.screen_name}`,
    };
  } catch {
    return null;
  }
}

export async function agentReachReadInstagramPost(
  url: URL,
  domain: AnalysisDomain
): Promise<ImportedSocialPost | null> {
  const codeMatch = url.pathname.match(/\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/);
  const shortcode = codeMatch?.[1];
  const canonicalUrl = shortcode
    ? new URL(`https://www.instagram.com/p/${shortcode}/`)
    : url;

  // 1. Try Agent-Reach Jina Reader on public Instagram post URL
  try {
    const jinaResp = await fetch(`${JINA_READER_BASE}${canonicalUrl.toString()}`, {
      headers: { Accept: 'text/plain', 'User-Agent': 'AgentReach/1.6.2' },
      signal: AbortSignal.timeout(AGENT_REACH_TIMEOUT_MS),
    });
    if (jinaResp.ok) {
      const parsed = parseJinaReaderResponse(
        canonicalUrl.toString(),
        (await jinaResp.text()).slice(0, MAX_WEB_BODY_BYTES)
      );
      const extracted = extractInstagramPostFromJina(canonicalUrl.toString(), parsed);
      if (extracted) {
        return {
          id: shortcode || canonicalUrl.pathname,
          platform: 'Instagram',
          authorName: extracted.authorName,
          authorHandle: extracted.authorHandle,
          authorUrl: extracted.authorHandle
            ? `https://www.instagram.com/${extracted.authorHandle}/`
            : undefined,
          postUrl: canonicalUrl.toString(),
          text: extracted.caption,
          publishedAt: extracted.publishedAt,
          sourceApi: 'Agent-Reach (Instagram Public Web)',
          analysis: analyzeText(extracted.caption, 'Instagram', domain),
        };
      }
    }
  } catch {
    // Fall through to Exa MCP lookup
  }

  // 2. Fallback: Agent-Reach Exa MCP index lookup for this Instagram post shortcode/URL
  if (shortcode) {
    try {
      const items = await searchExaPublicWeb(
        `"instagram.com/p/${shortcode}" OR "${shortcode}" site:instagram.com`,
        4
      );
      for (const item of items) {
        if (!item.url?.includes(shortcode)) continue;
        const extracted = extractInstagramPostFromExaItem(item);
        if (extracted) {
          return {
            id: extracted.id,
            platform: 'Instagram',
            authorName: extracted.authorName,
            authorHandle: extracted.authorHandle,
            authorUrl: extracted.authorHandle
              ? `https://www.instagram.com/${extracted.authorHandle}/`
              : undefined,
            postUrl: extracted.postUrl,
            text: extracted.caption,
            publishedAt: extracted.publishedAt,
            sourceApi: 'Agent-Reach (Instagram Exa Index)',
            analysis: analyzeText(extracted.caption, 'Instagram', domain),
          };
        }
      }
    } catch {
      // Let caller surface friendly auth/not-found message
    }
  }

  return null;
}

export async function agentReachImportInstagramAccount(
  handle: string,
  domain: AnalysisDomain
): Promise<ImportedAccountFeed> {
  const cleanHandle = handle.replace(/^@/, '').toLowerCase();
  const rawItems = await searchExaPublicWeb(
    `"${cleanHandle} on Instagram" site:instagram.com/p/`,
    8
  );

  // Secondary query if exact quoted title pattern returned few hits
  const combinedItems = [...rawItems];
  if (combinedItems.length < 3) {
    try {
      const extra = await searchExaPublicWeb(
        `site:instagram.com/p/ ${cleanHandle}`,
        6
      );
      combinedItems.push(...extra);
    } catch {
      // Optional enrichment
    }
  }

  const seenIds = new Set<string>();
  const posts: ImportedSocialPost[] = [];
  let displayName = cleanHandle;

  for (const item of combinedItems) {
    const parsed = extractInstagramPostFromExaItem(item);
    if (!parsed || seenIds.has(parsed.id)) continue;

    // Prefer posts that clearly belong to this handle when handle is visible
    const lowerAll = `${parsed.authorHandle ?? ''} ${parsed.authorName} ${item.title ?? ''} ${item.text}`.toLowerCase();
    if (!lowerAll.includes(cleanHandle)) continue;

    seenIds.add(parsed.id);
    if (parsed.authorName && parsed.authorName !== 'Instagram Creator') {
      displayName = parsed.authorName;
    }

    posts.push({
      id: parsed.id,
      platform: 'Instagram',
      authorName: displayName,
      authorHandle: parsed.authorHandle || cleanHandle,
      authorUrl: `https://www.instagram.com/${cleanHandle}/`,
      postUrl: parsed.postUrl,
      text: parsed.caption,
      publishedAt: parsed.publishedAt,
      sourceApi: 'Agent-Reach (Instagram Public Web)',
      analysis: analyzeText(parsed.caption, 'Instagram', domain),
    });

    if (posts.length >= 8) break;
  }

  if (posts.length === 0) {
    throw new AgentReachError(
      'NOT_FOUND',
      `No publicly indexed Instagram posts were found for "@${cleanHandle}". Private accounts require connecting Instagram OAuth or INSTAGRAM_ACCESS_TOKEN.`
    );
  }

  return {
    platform: 'Instagram',
    domain,
    accountName: displayName,
    accountHandle: cleanHandle,
    accountUrl: `https://www.instagram.com/${cleanHandle}/`,
    sourceApi: 'Agent-Reach (Instagram Public Web)',
    posts,
  };
}

export async function agentReachImportXAccount(
  handle: string,
  domain: AnalysisDomain
): Promise<ImportedAccountFeed> {
  const cleanHandle = handle.replace(/^@/, '');
  const profile = await fetchFxTwitterProfile(cleanHandle);

  const items = await searchExaPublicWeb(
    `site:x.com/${cleanHandle}/status OR site:twitter.com/${cleanHandle}/status`,
    8
  );

  // Collect tweet IDs from X/Twitter status URLs and hydrate via FxTwitter in parallel
  const statusUrls = items
    .map((it) => {
      const m = it.url?.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i);
      return m ? { handle: m[1], id: m[2], fallback: it } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, 6);

  const seenIds = new Set<string>();
  const posts: ImportedSocialPost[] = [];

  const hydrated = await Promise.allSettled(
    statusUrls.map((s) => fetchFxTwitterPost(s.handle, s.id))
  );

  for (let i = 0; i < statusUrls.length; i++) {
    const res = hydrated[i];
    const meta = statusUrls[i];
    if (res.status === 'fulfilled' && res.value && !seenIds.has(res.value.id)) {
      const t = res.value;
      seenIds.add(t.id);
      posts.push({
        id: t.id,
        platform: 'X',
        authorName: t.authorName,
        authorHandle: t.authorHandle,
        authorUrl: t.authorUrl,
        postUrl: t.postUrl,
        text: t.text,
        publishedAt: t.publishedAt,
        metrics: {
          likes: t.likes,
          comments: t.replies,
          views: t.views,
        },
        sourceApi: 'Agent-Reach (X Public Web + FxTwitter)',
        analysis: analyzeText(t.text, 'X', domain),
      });
    } else if (meta.fallback.text && !seenIds.has(meta.id)) {
      const cleanText = meta.fallback.text.replace(/\s+/g, ' ').trim().slice(0, 1500);
      if (isReadablePublicWebContent(meta.fallback.title, cleanText)) {
        seenIds.add(meta.id);
        posts.push({
          id: meta.id,
          platform: 'X',
          authorName: profile?.name || cleanHandle,
          authorHandle: cleanHandle,
          authorUrl: `https://x.com/${cleanHandle}`,
          postUrl: `https://x.com/${meta.handle}/status/${meta.id}`,
          text: cleanText,
          publishedAt: meta.fallback.publishedAt ?? undefined,
          sourceApi: 'Agent-Reach (X Exa Index)',
          analysis: analyzeText(cleanText, 'X', domain),
        });
      }
    }
  }

  // Fallback to bio/description if account exists publicly but search returned no indexed status IDs
  if (posts.length === 0 && profile?.description?.trim()) {
    const bioText = profile.description.trim();
    posts.push({
      id: `profile-${profile.screenName}`,
      platform: 'X',
      authorName: profile.name,
      authorHandle: profile.screenName,
      authorUrl: profile.url,
      postUrl: profile.url,
      text: bioText,
      sourceApi: 'Agent-Reach (X Profile Summary)',
      analysis: analyzeText(bioText, 'X', domain),
    });
  }

  if (posts.length === 0) {
    throw new AgentReachError(
      'NOT_FOUND',
      `No publicly indexed tweets were found for "@${cleanHandle}". Connect X OAuth or configure X_BEARER_TOKEN for full timeline access.`
    );
  }

  return {
    platform: 'X',
    domain,
    accountName: profile?.name || cleanHandle,
    accountHandle: profile?.screenName || cleanHandle,
    accountUrl: profile?.url || `https://x.com/${cleanHandle}`,
    sourceApi: 'Agent-Reach (X Public Web)',
    posts,
  };
}

export async function agentReachSearchPlatform(
  platform: ImportPlatform,
  rawQuery: string,
  domain: AnalysisDomain
): Promise<ImportedAccountFeed> {
  const query = rawQuery.trim();
  if (!query || query.length > 200) {
    throw new AgentReachError(
      'BAD_INPUT',
      'Enter a search topic between 1 and 200 characters.'
    );
  }

  if (platform === 'YouTube') {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    let hits: YouTubeSearchHit[] = [];
    try {
      const resp = await fetch(searchUrl, {
        headers: {
          'User-Agent': DEFAULT_UA,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(AGENT_REACH_TIMEOUT_MS),
      });
      if (resp.ok) {
        hits = parseYouTubeSearchHtml(await resp.text(), 8);
      }
    } catch {
      // Fallback to Exa below
    }

    if (hits.length > 0) {
      const posts: ImportedSocialPost[] = hits.map((h) => {
        const text = h.snippet ? `${h.title}. ${h.snippet}`.slice(0, 1500) : h.title;
        return {
          id: h.videoId,
          platform: 'YouTube',
          authorName: h.author,
          authorUrl: h.channelUrl,
          postUrl: `https://www.youtube.com/watch?v=${h.videoId}`,
          title: h.title,
          text,
          metrics: h.views !== undefined ? { views: h.views } : undefined,
          sourceApi: 'Agent-Reach (YouTube Search)',
          analysis: analyzeText(text, 'YouTube', domain),
        };
      });
      return {
        platform: 'YouTube',
        domain,
        accountName: `YouTube Search: ${query}`,
        accountHandle: query,
        sourceApi: 'Agent-Reach (YouTube Search)',
        posts,
      };
    }

    const exaYt = await searchExaPublicWeb(`site:youtube.com/watch ${query}`, 6);
    const posts: ImportedSocialPost[] = exaYt
      .filter((it) => it.url && it.title)
      .map((it, idx) => {
        const text = `${it.title}. ${it.text}`.slice(0, 1500);
        return {
          id: `yt-exa-${idx}-${it.url}`,
          platform: 'YouTube',
          authorName: it.author || 'YouTube Creator',
          postUrl: it.url!,
          title: it.title!,
          text,
          publishedAt: it.publishedAt ?? undefined,
          sourceApi: 'Agent-Reach (YouTube Exa Search)',
          analysis: analyzeText(text, 'YouTube', domain),
        };
      });

    if (posts.length === 0) {
      throw new AgentReachError('NOT_FOUND', `No YouTube results found for "${query}".`);
    }
    return {
      platform: 'YouTube',
      domain,
      accountName: `YouTube Search: ${query}`,
      accountHandle: query,
      sourceApi: 'Agent-Reach (YouTube Exa Search)',
      posts,
    };
  }

  if (platform === 'Instagram') {
    const exaIg = await searchExaPublicWeb(`site:instagram.com/p/ ${query}`, 8);
    const posts: ImportedSocialPost[] = [];
    const seen = new Set<string>();

    for (const item of exaIg) {
      const parsed = extractInstagramPostFromExaItem(item);
      if (!parsed || seen.has(parsed.id)) continue;
      seen.add(parsed.id);
      posts.push({
        id: parsed.id,
        platform: 'Instagram',
        authorName: parsed.authorName,
        authorHandle: parsed.authorHandle,
        authorUrl: parsed.authorHandle
          ? `https://www.instagram.com/${parsed.authorHandle}/`
          : undefined,
        postUrl: parsed.postUrl,
        text: parsed.caption,
        publishedAt: parsed.publishedAt,
        sourceApi: 'Agent-Reach (Instagram Search)',
        analysis: analyzeText(parsed.caption, 'Instagram', domain),
      });
    }

    if (posts.length === 0) {
      throw new AgentReachError(
        'NOT_FOUND',
        `No public Instagram posts found for "${query}".`
      );
    }

    return {
      platform: 'Instagram',
      domain,
      accountName: `Instagram Search: ${query}`,
      accountHandle: query,
      sourceApi: 'Agent-Reach (Instagram Search)',
      posts,
    };
  }

  if (platform === 'X') {
    const exaX = await searchExaPublicWeb(
      `site:x.com/*/status OR site:twitter.com/*/status ${query}`,
      8
    );
    const posts: ImportedSocialPost[] = [];
    const seen = new Set<string>();

    // Hydrate direct status URLs via FxTwitter where present
    const candidates = exaX.slice(0, 6);
    const hydrations = await Promise.allSettled(
      candidates.map((it) => {
        const m = it.url?.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i);
        return m ? fetchFxTwitterPost(m[1], m[2]) : Promise.resolve(null);
      })
    );

    for (let i = 0; i < candidates.length; i++) {
      const hyd = hydrations[i];
      const item = candidates[i];
      if (hyd.status === 'fulfilled' && hyd.value && !seen.has(hyd.value.id)) {
        const t = hyd.value;
        seen.add(t.id);
        posts.push({
          id: t.id,
          platform: 'X',
          authorName: t.authorName,
          authorHandle: t.authorHandle,
          authorUrl: t.authorUrl,
          postUrl: t.postUrl,
          text: t.text,
          publishedAt: t.publishedAt,
          metrics: { likes: t.likes, comments: t.replies, views: t.views },
          sourceApi: 'Agent-Reach (X Search + FxTwitter)',
          analysis: analyzeText(t.text, 'X', domain),
        });
        continue;
      }

      if (item.url && item.text) {
        const cleanText = item.text.replace(/\s+/g, ' ').trim().slice(0, 1500);
        if (!seen.has(item.url) && isReadablePublicWebContent(item.title, cleanText)) {
          seen.add(item.url);
          const authorHandle = item.url.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)/i)?.[1];
          posts.push({
            id: item.url,
            platform: 'X',
            authorName: item.author || authorHandle || 'X User',
            authorHandle,
            postUrl: item.url,
            text: cleanText,
            publishedAt: item.publishedAt ?? undefined,
            sourceApi: 'Agent-Reach (X Public Search)',
            analysis: analyzeText(cleanText, 'X', domain),
          });
        }
      }
    }

    if (posts.length === 0) {
      throw new AgentReachError('NOT_FOUND', `No public X posts found for "${query}".`);
    }

    return {
      platform: 'X',
      domain,
      accountName: `X Search: ${query}`,
      accountHandle: query,
      sourceApi: 'Agent-Reach (X Search)',
      posts,
    };
  }

  // TikTok search via Exa public web
  const exaTt = await searchExaPublicWeb(`site:tiktok.com/@ ${query}`, 6);
  const posts: ImportedSocialPost[] = exaTt
    .filter((it) => it.url && (it.text || it.title))
    .map((it, idx) => {
      const cleanText = (it.text || it.title || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
      const handleMatch = it.url!.match(/tiktok\.com\/@([A-Za-z0-9._-]+)/i)?.[1];
      return {
        id: `tt-exa-${idx}-${it.url}`,
        platform: 'TikTok' as const,
        authorName: it.author || handleMatch || 'TikTok Creator',
        authorHandle: handleMatch,
        postUrl: it.url!,
        text: cleanText,
        publishedAt: it.publishedAt ?? undefined,
        sourceApi: 'Agent-Reach (TikTok Public Search)',
        analysis: analyzeText(cleanText, 'TikTok', domain),
      };
    });

  if (posts.length === 0) {
    throw new AgentReachError('NOT_FOUND', `No public TikTok posts found for "${query}".`);
  }

  return {
    platform: 'TikTok',
    domain,
    accountName: `TikTok Search: ${query}`,
    accountHandle: query,
    sourceApi: 'Agent-Reach (TikTok Public Search)',
    posts,
  };
}

export function getAgentReachSkillStatus(): {
  skill: typeof AGENT_REACH_SKILL_META;
  channels: AgentReachChannelStatus[];
} {
  return {
    skill: AGENT_REACH_SKILL_META,
    channels: [
      {
        platform: 'YouTube',
        channel: 'youtube',
        ready: true,
        backends: ['YouTube Search (ytInitialData)', 'oEmbed', 'Channel Atom XML', 'Exa MCP'],
        capabilities: ['post URL read', 'channel feed', 'topic search'],
        notes: 'Works immediately with zero API keys; YouTube Data API v3 adds top comments.',
      },
      {
        platform: 'X',
        channel: 'twitter',
        ready: true,
        backends: ['FxTwitter Public JSON', 'X Publish oEmbed', 'Exa MCP', 'Jina Reader'],
        capabilities: ['tweet URL read', 'public handle posts', 'topic search'],
        notes: 'Works with zero API keys via FxTwitter & public web search; X API v2 adds private timelines.',
      },
      {
        platform: 'Instagram',
        channel: 'instagram',
        ready: true,
        backends: ['Jina Reader', 'Exa MCP Public Index', 'Instagram Graph API'],
        capabilities: ['public post/reel URL read', 'creator public posts', 'topic search'],
        notes: 'Public posts & creators import via Agent-Reach; Graph OAuth adds private accounts & comments.',
      },
      {
        platform: 'TikTok',
        channel: 'tiktok',
        ready: true,
        backends: ['TikTok Public oEmbed', 'Exa MCP Public Search'],
        capabilities: ['video URL read', 'topic search'],
        notes: 'Single public videos & topic search work without keys; Login Kit OAuth adds user feed.',
      },
      {
        platform: 'Web',
        channel: 'web',
        ready: true,
        backends: ['Exa MCP (web_search_exa)', 'Jina Reader (r.jina.ai)'],
        capabilities: ['semantic search', 'anti-bot login-wall filtering'],
        notes: 'Zero-key Agent-Reach public web foundation active on server.',
      },
    ],
  };
}
