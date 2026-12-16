import type { AnalysisDomain } from './lexicon.ts';
import {
  analyzeText,
  type SentimentAnalysisResult,
  type SocialPlatform,
} from './sentimentEngine.ts';

const SUPPORTED_SOCIAL_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'music.youtube.com',
  'x.com',
  'www.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'instagram.com',
  'www.instagram.com',
  'instagr.am',
]);

export function isStandaloneSocialUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    return SUPPORTED_SOCIAL_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export type ClassifiedAnalyzeInput =
  | { kind: 'empty' }
  | { kind: 'single-url'; url: string }
  | { kind: 'single-post'; text: string }
  | {
      kind: 'multi-entries';
      entries: Array<{ kind: 'url' | 'text'; value: string }>;
      hasUrls: boolean;
    };

export function classifyAnalyzeInput(raw: string): ClassifiedAnalyzeInput {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { kind: 'empty' };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 1) {
    if (isStandaloneSocialUrl(lines[0])) {
      return { kind: 'single-url', url: lines[0] };
    }
    return { kind: 'single-post', text: trimmed };
  }

  const entries = lines.map((line) => ({
    kind: isStandaloneSocialUrl(line) ? ('url' as const) : ('text' as const),
    value: line,
  }));

  return {
    kind: 'multi-entries',
    entries,
    hasUrls: entries.some((entry) => entry.kind === 'url'),
  };
}

const CONTRAST_SPLIT_RE = /\s+(?=(?:but|however|though|although|yet|whereas)\b)/i;

/**
 * Splits a single post, tweet, or caption into sentence/contrast clauses so the
 * 4-section Breakdown panel on the Analyze page can score each part cleanly.
 */
export function splitPostIntoClauses(rawText: string): string[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const sentenceChunks = trimmed
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  for (const sentence of sentenceChunks) {
    // Keep URLs intact so we never split inside query strings or domains
    if (/https?:\/\//i.test(sentence)) {
      clauses.push(sentence);
      continue;
    }
    const parts = sentence
      .split(CONTRAST_SPLIT_RE)
      .map((p) => p.replace(/^[,;:\s]+/, '').trim())
      .filter((p) => p.length > 0);

    for (const part of parts) {
      // Avoid standalone punctuation or tiny orphan fragments
      if (part.length <= 2 && !/\p{Extended_Pictographic}/u.test(part) && clauses.length > 0) {
        clauses[clauses.length - 1] = `${clauses[clauses.length - 1]} ${part}`.trim();
      } else {
        clauses.push(part);
      }
    }
  }

  return clauses.length > 0 ? clauses : [trimmed];
}

export function analyzePostClauses(
  rawText: string,
  platform: SocialPlatform,
  domain: AnalysisDomain
): SentimentAnalysisResult[] {
  const clauses = splitPostIntoClauses(rawText);
  return clauses.map((clause) => analyzeText(clause, platform, domain));
}
