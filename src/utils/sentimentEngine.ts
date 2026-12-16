import { normalizePercentagesTo100 } from './formatters.ts';
import {
  CONTRAST_CONJUNCTIONS,
  EMOJI_LEXICON,
  EMOTION_META,
  INTENSIFIERS,
  NEGATIONS,
  SENTIMENT_LEXICON,
  getAspectTaxonomyForDomain,
  type AnalysisDomain,
  type AspectDefinition,
  type EmotionKey,
  type SentimentLabel,
} from './lexicon.ts';

export type SocialPlatform =
  | 'X'
  | 'Instagram'
  | 'Reddit'
  | 'TikTok'
  | 'YouTube'
  | 'Threads'
  | 'Facebook';

export interface DrivingCue {
  id: string;
  token: string;
  display: string;
  contribution: number;
  negated: boolean;
  intensified: boolean;
  clauseBoosted: boolean;
  isEmoji: boolean;
  clauseIndex: number;
  tokenIndex: number;
  startChar: number;
  endChar: number;
}

export interface AspectSentimentResult {
  aspect: string;
  mention: string;
  sentiment: SentimentLabel;
  score: number; // -1 to 1
  confidence: number; // 0 to 100
  evidence: string[];
  topEmotion: string | null;
}

export interface EmotionScore {
  key: EmotionKey;
  label: string;
  color: string;
  percentage: number;
}

export interface SentimentAnalysisResult {
  text: string;
  platform: SocialPlatform;
  domain: AnalysisDomain;
  overallSentiment: SentimentLabel;
  overallSentimentLabel: string;
  confidence: number; // 0 to 100
  score: number; // -1 to 1
  hasMixedSignals: boolean;
  mixedSignalsNote: string | null;
  breakdown: {
    positive: number;
    neutral: number;
    mixed: number;
    negative: number;
  };
  emotions: EmotionScore[];
  emotionSummary: string;
  emotionCues: string[];
  dominantEmotion: string | null;
  aspects: AspectSentimentResult[];
  drivingCues: DrivingCue[];
  hasNegation: boolean;
  hasButClause: boolean;
}

interface RawToken {
  raw: string;
  normalized: string;
  isEmoji: boolean;
  isPunctuationBoundary: boolean;
  isContrastConjunction: boolean;
  clauseIndex: number;
  subClauseIndex: number;
  index: number;
  startChar: number;
  endChar: number;
}

const EMOJI_KEYS = Object.keys(EMOJI_LEXICON).sort((a, b) => b.length - a.length);

function extractTokens(text: string): RawToken[] {
  const tokens: RawToken[] = [];
  let i = 0;
  let clauseIndex = 0;
  let subClauseIndex = 0;

  while (i < text.length) {
    const ch = text[i];

    // Skip whitespace
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Check emojis first
    let matchedEmoji: string | null = null;
    for (const emoji of EMOJI_KEYS) {
      if (text.startsWith(emoji, i)) {
        matchedEmoji = emoji;
        break;
      }
    }

    if (matchedEmoji) {
      tokens.push({
        raw: matchedEmoji,
        normalized: matchedEmoji,
        isEmoji: true,
        isPunctuationBoundary: false,
        isContrastConjunction: false,
        clauseIndex,
        subClauseIndex,
        index: tokens.length,
        startChar: i,
        endChar: i + matchedEmoji.length,
      });
      i += matchedEmoji.length;
      continue;
    }

    // Punctuation boundary
    if (/[.,!?;:\n]/.test(ch)) {
      // Consume repeated punctuation like "!!!"
      let end = i + 1;
      while (end < text.length && text[end] === ch) {
        end += 1;
      }
      const punct = text.slice(i, end);
      tokens.push({
        raw: punct,
        normalized: punct,
        isEmoji: false,
        isPunctuationBoundary: true,
        isContrastConjunction: false,
        clauseIndex,
        subClauseIndex,
        index: tokens.length,
        startChar: i,
        endChar: end,
      });
      clauseIndex += 1;
      subClauseIndex += 1;
      i = end;
      continue;
    }

    // Word token (letters, digits, apostrophes; split hyphens so "super-fast" matches both words)
    const rest = text.slice(i);
    const wordMatch = rest.match(/^[A-Za-z0-9'’]+/);
    if (wordMatch) {
      const rawWord = wordMatch[0];
      const normalized = rawWord.toLowerCase().replace(/’/g, "'");
      const isContrast = CONTRAST_CONJUNCTIONS.has(normalized);
      const isSubBoundary =
        normalized === 'and' ||
        normalized === 'after' ||
        normalized === 'during' ||
        normalized === 'when' ||
        normalized === 'while';
      if (isContrast) {
        clauseIndex += 1;
        subClauseIndex += 1;
      } else if (isSubBoundary) {
        subClauseIndex += 1;
      }
      tokens.push({
        raw: rawWord,
        normalized,
        isEmoji: false,
        isPunctuationBoundary: false,
        isContrastConjunction: isContrast,
        clauseIndex,
        subClauseIndex,
        index: tokens.length,
        startChar: i,
        endChar: i + rawWord.length,
      });
      i += rawWord.length;
      continue;
    }

    // Any other single symbol
    i += 1;
  }

  return tokens;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function analyzeText(
  inputText: string,
  platform: SocialPlatform = 'X',
  domain: AnalysisDomain = 'General'
): SentimentAnalysisResult {
  const text = inputText.trim();
  const tokens = extractTokens(text);

  // Detect contrast conjunctions like "but", "however"
  const contrastTokenIndices = tokens
    .filter((t) => t.isContrastConjunction)
    .map((t) => t.index);
  const firstContrastIndex =
    contrastTokenIndices.length > 0 ? contrastTokenIndices[0] : -1;
  const hasButClause = firstContrastIndex !== -1;

  // Check if text has multiple exclamations
  const hasExclamationBoost = /!{2,}/.test(text);

  // Score driving cues
  const drivingCues: DrivingCue[] = [];
  const emotionTotals: Record<EmotionKey, number> = {
    anger: 0,
    joy: 0,
    love: 0,
    surprise: 0,
    sadness: 0,
    fear: 0,
    disgust: 0,
    neutral: 0,
  };

  const emotionCueDescriptions: string[] = [];
  const pushEmotionCue = (desc: string) => {
    if (!emotionCueDescriptions.includes(desc)) {
      emotionCueDescriptions.push(desc);
    }
  };
  let hasNegation = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.isPunctuationBoundary) continue;

    if (token.isEmoji) {
      const emojiEntry = EMOJI_LEXICON[token.raw];
      if (!emojiEntry) continue;

      const postContrastBoost =
        hasButClause && token.index > firstContrastIndex ? 1.43 : 1.0;
      const exclBoost = hasExclamationBoost ? 1.12 : 1.0;
      const contribution = roundTo(
        emojiEntry.polarity * postContrastBoost * exclBoost,
        1
      );

      drivingCues.push({
        id: `cue-${token.index}`,
        token: token.raw,
        display: token.raw,
        contribution,
        negated: false,
        intensified: false,
        clauseBoosted: postContrastBoost > 1,
        isEmoji: true,
        clauseIndex: token.clauseIndex,
        tokenIndex: token.index,
        startChar: token.startChar,
        endChar: token.endChar,
      });

      if (emojiEntry.emotions) {
        for (const [ek, ev] of Object.entries(emojiEntry.emotions)) {
          emotionTotals[ek as EmotionKey] += (ev ?? 0) * postContrastBoost;
        }
      }
      pushEmotionCue(emojiEntry.description);
      continue;
    }

    const entry = SENTIMENT_LEXICON[token.normalized];
    if (!entry) continue;

    // Look back up to 3 words in the same clause for negation & intensifiers
    let negated = false;
    let intensifierMultiplier = 1.0;
    let intensified = false;

    for (let j = i - 1; j >= Math.max(0, i - 3); j -= 1) {
      const prev = tokens[j];
      if (prev.clauseIndex !== token.clauseIndex) break;
      if (prev.isPunctuationBoundary || prev.isContrastConjunction) break;

      // Idiomatic exception: "can't stop crying" / "couldn't help missing"
      if (
        NEGATIONS.has(prev.normalized) &&
        j + 1 < i &&
        (tokens[j + 1].normalized === 'stop' || tokens[j + 1].normalized === 'help')
      ) {
        continue;
      }

      // Idiomatic exception: "never again" following negative doesn't invert "worst"/"angry"
      if (NEGATIONS.has(prev.normalized)) {
        if (
          prev.normalized === 'never' &&
          j + 1 < tokens.length &&
          tokens[j + 1].normalized === 'again'
        ) {
          continue;
        }
        negated = true;
      } else if (
        prev.normalized === 'of' &&
        j - 1 >= 0 &&
        tokens[j - 1].clauseIndex === token.clauseIndex &&
        (tokens[j - 1].normalized === 'kind' || tokens[j - 1].normalized === 'sort')
      ) {
        intensifierMultiplier *= 0.75;
        intensified = true;
      } else if (INTENSIFIERS[prev.normalized] !== undefined) {
        intensifierMultiplier *= INTENSIFIERS[prev.normalized];
        intensified = true;
      }
    }

    const postContrastBoost =
      hasButClause && token.index > firstContrastIndex ? 1.43 : 1.0;
    const exclBoost = hasExclamationBoost ? 1.12 : 1.0;

    let rawPolarity = entry.polarity * intensifierMultiplier * postContrastBoost * exclBoost;
    if (negated) {
      hasNegation = true;
      rawPolarity = -rawPolarity * 0.85;
    }

    const contribution = roundTo(rawPolarity, 1);

    drivingCues.push({
      id: `cue-${token.index}`,
      token: token.raw,
      display: negated ? `¬${token.normalized}` : token.normalized,
      contribution,
      negated,
      intensified,
      clauseBoosted: postContrastBoost > 1,
      isEmoji: false,
      clauseIndex: token.clauseIndex,
      tokenIndex: token.index,
      startChar: token.startChar,
      endChar: token.endChar,
    });

    if (entry.emotions) {
      for (const [ek, ev] of Object.entries(entry.emotions)) {
        const baseVal = (ev ?? 0) * intensifierMultiplier * postContrastBoost;
        if (!negated) {
          emotionTotals[ek as EmotionKey] += baseVal;
        } else if (ek === 'joy' || ek === 'love') {
          emotionTotals.sadness += baseVal * 0.4;
        }
      }
      pushEmotionCue(`'${negated ? `not ${token.normalized}` : token.normalized}'`);
    } else if (!negated) {
      // Implicit emotion priors for evaluative words
      if (entry.polarity <= -2.5) {
        emotionTotals.anger += 0.32 * postContrastBoost;
        emotionTotals.disgust += 0.14 * postContrastBoost;
        pushEmotionCue(`'${token.normalized}'`);
      } else if (entry.polarity <= -1.0) {
        emotionTotals.sadness += 0.18 * postContrastBoost;
        emotionTotals.anger += 0.12 * postContrastBoost;
        pushEmotionCue(`'${token.normalized}'`);
      } else if (entry.polarity >= 1.5) {
        emotionTotals.joy += 0.28;
        pushEmotionCue(`'${token.normalized}'`);
      } else if (entry.polarity >= 1.0) {
        emotionTotals.joy += 0.16;
        pushEmotionCue(`'${token.normalized}'`);
      }
    } else {
      // Negated sentiment cue (e.g., "not good")
      if (rawPolarity < -0.5) {
        emotionTotals.sadness += 0.2;
        emotionTotals.anger += 0.12;
        pushEmotionCue(`'not ${token.normalized}'`);
      } else if (rawPolarity > 0.5) {
        emotionTotals.joy += 0.16;
        pushEmotionCue(`'not ${token.normalized}'`);
      }
    }
  }

  // Catch any Unicode pictographic emoji not explicitly listed in EMOJI_LEXICON
  const unicodeEmojis = text.match(/\p{Extended_Pictographic}/gu) ?? [];
  if (
    unicodeEmojis.some((e) => !EMOJI_LEXICON[e]) &&
    !emotionCueDescriptions.some((c) => c.includes('emoji'))
  ) {
    pushEmotionCue('an emoji');
    emotionTotals.surprise += 0.12;
  }

  // Compute aggregate positive and negative cue sums
  let posSum = 0;
  let negSum = 0;
  for (const cue of drivingCues) {
    if (cue.contribution > 0) posSum += cue.contribution;
    if (cue.contribution < 0) negSum += Math.abs(cue.contribution);
  }

  const netSum = posSum - negSum;
  const totalMagnitude = posSum + negSum;

  // Normalized score in [-1, 1]
  const score =
    totalMagnitude === 0
      ? 0
      : roundTo(netSum / (Math.abs(netSum) + 1.6), 2);

  // Aspect-Based Sentiment Analysis (ABSA)
  const aspects = extractAspectSentiments(
    tokens,
    drivingCues,
    emotionTotals,
    getAspectTaxonomyForDomain(domain)
  );
  const hasPosAspect = aspects.some((a) => a.sentiment === 'Positive');
  const hasNegAspect = aspects.some((a) => a.sentiment === 'Negative');
  const hasMixedAspects =
    (hasPosAspect && hasNegAspect) || aspects.some((a) => a.sentiment === 'Mixed');

  // Mixed signals detection
  const hasMixedSignals = (posSum >= 1.2 && negSum >= 1.2) || hasMixedAspects;
  const mixedSignalsNote = hasMixedSignals
    ? 'Mixed signals: both positive and negative aspect or cue sentiments are present.'
    : null;

  // Overall Sentiment & separate Positive / Neutral / Mixed / Negative breakdown
  let overallSentiment: SentimentLabel = 'Neutral';
  let overallSentimentLabel = 'Neutral';
  let posW = 0;
  let neuW = 1;
  let mixW = 0;
  let negW = 0;
  let confidence = 85;

  if (totalMagnitude < 0.25) {
    overallSentiment = 'Neutral';
    overallSentimentLabel = 'Neutral';
    posW = 8;
    neuW = 85;
    mixW = 0;
    negW = 7;
    confidence = 85;
  } else {
    const netAbs = Math.abs(netSum);
    const ratio = netAbs / (totalMagnitude + 0.35);
    const dominantConfidence = Math.min(
      98,
      Math.max(54, Math.round(50 + 46 * Math.min(1, ratio + Math.abs(score) * 0.35)))
    );

    if (hasMixedAspects || (Math.abs(score) < 0.15 && hasMixedSignals)) {
      overallSentiment = 'Mixed';
      if (score < -0.05) overallSentimentLabel = 'Mixed, leaning negative';
      else if (score > 0.05) overallSentimentLabel = 'Mixed, leaning positive';
      else overallSentimentLabel = 'Mixed';

      const overlap = Math.min(posSum, negSum) * 2;
      mixW = Math.max(12, Math.round((overlap / (totalMagnitude + 0.5)) * 45));
      posW = Math.max(4, Math.round((posSum / totalMagnitude) * (88 - mixW)));
      negW = Math.max(4, Math.round((negSum / totalMagnitude) * (88 - mixW)));
      neuW = Math.max(4, 100 - mixW - posW - negW);
      confidence = dominantConfidence;
    } else if (score > 0.1) {
      overallSentiment = 'Positive';
      overallSentimentLabel = 'Positive';
      posW = dominantConfidence;
      mixW = hasMixedSignals ? Math.max(4, Math.round((negSum / totalMagnitude) * 24)) : 0;
      const rem = Math.max(0, 100 - posW - mixW);
      negW = negSum > 0 ? Math.max(1, Math.round((negSum / (totalMagnitude + 1)) * rem)) : 0;
      neuW = Math.max(0, 100 - posW - mixW - negW);
      confidence = dominantConfidence;
    } else if (score < -0.1) {
      overallSentiment = 'Negative';
      overallSentimentLabel = 'Negative';
      negW = dominantConfidence;
      mixW = hasMixedSignals ? Math.max(4, Math.round((posSum / totalMagnitude) * 24)) : 0;
      const rem = Math.max(0, 100 - negW - mixW);
      posW = posSum > 0 ? Math.max(1, Math.round((posSum / (totalMagnitude + 1)) * rem)) : 0;
      neuW = Math.max(0, 100 - negW - mixW - posW);
      confidence = dominantConfidence;
    } else {
      overallSentiment = 'Neutral';
      overallSentimentLabel = 'Neutral';
      neuW = 72;
      posW = 14;
      negW = 14;
      mixW = 0;
      confidence = 72;
    }
  }

  const [posPct, neuPct, mixPct, negPct] = normalizePercentagesTo100(
    [posW, neuW, mixW, negW],
    1
  );

  // Emotion percentages: include Neutral and normalize all 8 rows to sum to 100%
  const nonNeutralSum =
    emotionTotals.anger +
    emotionTotals.joy +
    emotionTotals.love +
    emotionTotals.surprise +
    emotionTotals.sadness +
    emotionTotals.fear +
    emotionTotals.disgust;

  if (nonNeutralSum <= 0.01) {
    emotionTotals.neutral = 1;
  } else {
    emotionTotals.neutral = Math.max(0.14, 0.8 - nonNeutralSum * 0.25);
  }

  const rawEmotionWeights = EMOTION_META.map((m) => emotionTotals[m.key]);
  const neutralIdx = EMOTION_META.findIndex((m) => m.key === 'neutral');
  const normalizedEmotionPcts = normalizePercentagesTo100(
    rawEmotionWeights,
    neutralIdx >= 0 ? neutralIdx : EMOTION_META.length - 1
  );

  const emotions: EmotionScore[] = EMOTION_META.map((meta, idx) => ({
    key: meta.key,
    label: meta.label,
    color: meta.color,
    percentage: normalizedEmotionPcts[idx],
  }));

  const nonNeutralEmotions = emotions
    .filter((e) => e.key !== 'neutral')
    .sort((a, b) => b.percentage - a.percentage);
  const topEmotion = nonNeutralEmotions[0];

  let emotionSummary = 'Neutral tone — no emotion words or emojis were detected.';
  let dominantEmotion: string | null = null;

  const formattedCues = formatCueList(emotionCueDescriptions);

  if (emotionCueDescriptions.length === 0) {
    emotionSummary = 'Neutral tone — no emotion words or emojis were detected.';
  } else {
    const secondary = nonNeutralEmotions[1];
    if (topEmotion && topEmotion.percentage >= 20) {
      dominantEmotion = topEmotion.label;
      if (
        secondary &&
        secondary.percentage >= 18 &&
        topEmotion.percentage - secondary.percentage <= 18
      ) {
        emotionSummary = `Primary emotions detected: ${topEmotion.label} (${topEmotion.percentage}%) and ${secondary.label} (${secondary.percentage}%). Cues: ${formattedCues}.`;
      } else {
        emotionSummary = `Primary emotion detected: ${topEmotion.label} (${topEmotion.percentage}%). Cues: ${formattedCues}.`;
      }
    } else {
      emotionSummary = `Mild emotional tone detected. Cues: ${formattedCues}.`;
    }
  }

  return {
    text,
    platform,
    domain,
    overallSentiment,
    overallSentimentLabel,
    confidence,
    score,
    hasMixedSignals,
    mixedSignalsNote,
    breakdown: {
      positive: posPct,
      neutral: neuPct,
      mixed: mixPct,
      negative: negPct,
    },
    emotions,
    emotionSummary,
    emotionCues: emotionCueDescriptions,
    dominantEmotion,
    aspects,
    drivingCues,
    hasNegation,
    hasButClause,
  };
}

function formatCueList(cues: string[]): string {
  if (cues.length === 0) return '';
  if (cues.length === 1) return cues[0];
  if (cues.length === 2) return `${cues[0]} and ${cues[1]}`;
  return `${cues.slice(0, -1).join(', ')}, and ${cues[cues.length - 1]}`;
}

interface MatchedAspect {
  aspect: string;
  mention: string;
  startTokenIndex: number;
  endTokenIndex: number;
  clauseIndex: number;
  subClauseIndex: number;
}

function extractAspectSentiments(
  tokens: RawToken[],
  drivingCues: DrivingCue[],
  _globalEmotions: Record<EmotionKey, number>,
  taxonomy: AspectDefinition[]
): AspectSentimentResult[] {
  const matchedAspects: MatchedAspect[] = [];
  const usedTokenIndices = new Set<number>();

  // Build searchable term list sorted by word length descending so "battery life" matches before "battery"
  const termCandidates: Array<{ aspect: string; words: string[]; rawTerm: string }> = [];
  for (const def of taxonomy) {
    for (const term of def.terms) {
      termCandidates.push({
        aspect: def.aspect,
        words: term.toLowerCase().split(/\s+/),
        rawTerm: term,
      });
    }
  }
  termCandidates.sort((a, b) => b.words.length - a.words.length || b.rawTerm.length - a.rawTerm.length);

  for (let i = 0; i < tokens.length; i += 1) {
    if (usedTokenIndices.has(i) || tokens[i].isPunctuationBoundary || tokens[i].isEmoji) {
      continue;
    }

    for (const candidate of termCandidates) {
      const len = candidate.words.length;
      if (i + len > tokens.length) continue;

      let matches = true;
      for (let k = 0; k < len; k += 1) {
        if (tokens[i + k].normalized !== candidate.words[k] || usedTokenIndices.has(i + k)) {
          matches = false;
          break;
        }
      }

      if (matches) {
        for (let k = 0; k < len; k += 1) {
          usedTokenIndices.add(i + k);
        }
        matchedAspects.push({
          aspect: candidate.aspect,
          mention: tokens
            .slice(i, i + len)
            .map((t) => t.raw)
            .join(' '),
          startTokenIndex: i,
          endTokenIndex: i + len - 1,
          clauseIndex: tokens[i].clauseIndex,
          subClauseIndex: tokens[i].subClauseIndex,
        });
        break;
      }
    }
  }

  if (matchedAspects.length === 0) {
    return [];
  }

  // Group matched aspects by canonical aspect name
  const grouped = new Map<string, MatchedAspect[]>();
  for (const m of matchedAspects) {
    const existing = grouped.get(m.aspect) ?? [];
    existing.push(m);
    grouped.set(m.aspect, existing);
  }

  const results: AspectSentimentResult[] = [];

  for (const [aspectName, occurrences] of grouped.entries()) {
    let aspectScoreSum = 0;
    let aspectPos = 0;
    let aspectNeg = 0;
    const seenCueIds = new Set<string>();
    const evidenceSet = new Set<string>();
    const aspectEmotions: Record<EmotionKey, number> = {
      anger: 0,
      joy: 0,
      love: 0,
      surprise: 0,
      sadness: 0,
      fear: 0,
      disgust: 0,
      neutral: 0,
    };

    const subClausesWithAspects = new Set(matchedAspects.map((a) => a.subClauseIndex));
    const prepositionalSubClauses = new Set<number>();
    for (const t of tokens) {
      if (
        t.normalized === 'after' ||
        t.normalized === 'during' ||
        t.normalized === 'when' ||
        t.normalized === 'while'
      ) {
        prepositionalSubClauses.add(t.subClauseIndex);
      }
    }

    for (const occ of occurrences) {
      // Find cues in the same sub-clause first (plus contiguous aspect-free "and" continuations in the same clause)
      const sameSubClauseAspects = matchedAspects.filter(
        (a) => a.subClauseIndex === occ.subClauseIndex
      );

      let scopedCues = drivingCues.filter((cue) => {
        const cueToken = tokens[cue.tokenIndex];
        if (!cueToken) return false;

        if (cueToken.subClauseIndex === occ.subClauseIndex) {
          if (sameSubClauseAspects.length <= 1) return true;
          // If multiple aspects share the same sub-clause, attach cue to nearest aspect
          const distToOcc = Math.min(
            Math.abs(cue.tokenIndex - occ.startTokenIndex),
            Math.abs(cue.tokenIndex - occ.endTokenIndex)
          );
          const closerExists = sameSubClauseAspects.some((other) => {
            if (other === occ) return false;
            const distToOther = Math.min(
              Math.abs(cue.tokenIndex - other.startTokenIndex),
              Math.abs(cue.tokenIndex - other.endTokenIndex)
            );
            return distToOther < distToOcc;
          });
          return !closerExists;
        }

        // Also capture trailing coordinated adjectives (e.g. "screen is bright and crisp")
        // when the trailing "and" sub-clause has no aspect of its own and is not prepositional
        if (
          cueToken.clauseIndex === occ.clauseIndex &&
          cueToken.subClauseIndex > occ.subClauseIndex &&
          !subClausesWithAspects.has(cueToken.subClauseIndex) &&
          !prepositionalSubClauses.has(cueToken.subClauseIndex)
        ) {
          const sameClauseLaterOcc = occurrences.some(
            (otherOcc) =>
              otherOcc.clauseIndex === occ.clauseIndex &&
              otherOcc.subClauseIndex > occ.subClauseIndex
          );
          if (sameClauseLaterOcc) return false;
          // Ensure this occurrence is the last aspect mentioned before the trailing sub-clause
          const laterAspectBeforeCue = matchedAspects.some(
            (other) =>
              other !== occ &&
              other.clauseIndex === occ.clauseIndex &&
              other.subClauseIndex <= cueToken.subClauseIndex &&
              other.startTokenIndex > occ.endTokenIndex
          );
          return !laterAspectBeforeCue;
        }

        return false;
      });

      const isPrepositionalModifier = prepositionalSubClauses.has(occ.subClauseIndex);

      // Fallback: if no cue in subClause, check same clause (e.g., trailing emoji after comma or shared predicate)
      if (scopedCues.length === 0 && !isPrepositionalModifier) {
        const sameClauseAspects = matchedAspects.filter(
          (a) => a.clauseIndex === occ.clauseIndex
        );
        scopedCues = drivingCues.filter((cue) => {
          const cueToken = tokens[cue.tokenIndex];
          if (!cueToken || cueToken.clauseIndex !== occ.clauseIndex) return false;
          if (sameClauseAspects.length <= 1) return true;
          const distToOcc = Math.min(
            Math.abs(cue.tokenIndex - occ.startTokenIndex),
            Math.abs(cue.tokenIndex - occ.endTokenIndex)
          );
          const closerExists = sameClauseAspects.some((other) => {
            if (other === occ) return false;
            const distToOther = Math.min(
              Math.abs(cue.tokenIndex - other.startTokenIndex),
              Math.abs(cue.tokenIndex - other.endTokenIndex)
            );
            return distToOther < distToOcc;
          });
          return !closerExists;
        });
      }

      // Secondary fallback: short sentence-level window for adjacent emojis/cues
      if (scopedCues.length === 0 && !isPrepositionalModifier) {
        const nearbyCues = drivingCues.filter(
          (cue) =>
            Math.abs(cue.tokenIndex - occ.startTokenIndex) <= 4 &&
            !matchedAspects.some(
              (other) =>
                other !== occ &&
                Math.abs(cue.tokenIndex - other.startTokenIndex) <
                  Math.abs(cue.tokenIndex - occ.startTokenIndex)
            )
        );
        scopedCues = nearbyCues;
      }

      for (const cue of scopedCues) {
        if (seenCueIds.has(cue.id)) continue;
        seenCueIds.add(cue.id);
        aspectScoreSum += cue.contribution;
        if (cue.contribution > 0) aspectPos += cue.contribution;
        if (cue.contribution < 0) aspectNeg += Math.abs(cue.contribution);
        evidenceSet.add(cue.display);

        // Attribute emotion from cue
        const cueToken = tokens[cue.tokenIndex];
        if (cueToken) {
          if (cueToken.isEmoji) {
            const em = EMOJI_LEXICON[cueToken.raw]?.emotions;
            if (em) {
              for (const [k, v] of Object.entries(em)) {
                aspectEmotions[k as EmotionKey] += v ?? 0;
              }
            }
          } else {
            const em = SENTIMENT_LEXICON[cueToken.normalized]?.emotions;
            if (em && !cue.negated) {
              for (const [k, v] of Object.entries(em)) {
                aspectEmotions[k as EmotionKey] += v ?? 0;
              }
            }
          }
        }
      }
    }

    const totalMag = aspectPos + aspectNeg;
    const normalizedScore =
      totalMag === 0
        ? 0
        : roundTo(aspectScoreSum / (Math.abs(aspectScoreSum) + 1.4), 2);

    let sentiment: SentimentLabel = 'Neutral';
    let confidence = 70;
    if (totalMag < 0.25) {
      sentiment = 'Neutral';
      confidence = 75;
    } else if (aspectPos >= 1.1 && aspectNeg >= 1.1 && Math.abs(normalizedScore) < 0.18) {
      sentiment = 'Mixed';
      confidence = 62;
    } else if (normalizedScore > 0.1) {
      sentiment = 'Positive';
      confidence = Math.min(98, Math.round(62 + Math.abs(normalizedScore) * 35));
    } else if (normalizedScore < -0.1) {
      sentiment = 'Negative';
      confidence = Math.min(98, Math.round(62 + Math.abs(normalizedScore) * 35));
    }

    // Top emotion for this aspect if explicit
    let topEmotion: string | null = null;
    let bestEmotionVal = 0.35;
    for (const meta of EMOTION_META) {
      if (aspectEmotions[meta.key] >= bestEmotionVal) {
        bestEmotionVal = aspectEmotions[meta.key];
        topEmotion = meta.label;
      }
    }

    results.push({
      aspect: aspectName,
      mention: occurrences[0].mention,
      sentiment,
      score: normalizedScore,
      confidence,
      evidence: Array.from(evidenceSet),
      topEmotion,
    });
  }

  // Sort alphabetically for crisp, predictable scanning (matches Battery before Screen in screenshot)
  results.sort((a, b) => a.aspect.localeCompare(b.aspect));
  return results;
}
