import { env, pipeline } from '@huggingface/transformers';
import { normalizePercentagesTo100 } from '../utils/formatters.ts';
import { EMOTION_META, type EmotionKey, type SentimentLabel } from '../utils/lexicon.ts';
import type { TransformerAspectScore, TransformerResult } from '../utils/pipelineTypes.ts';
import type { AspectSentimentResult, EmotionScore } from '../utils/sentimentEngine.ts';

export const SENTIMENT_MODEL_ID = 'Xenova/twitter-roberta-base-sentiment-latest';
export const EMOTION_MODEL_ID = 'Cohee/distilbert-base-uncased-go-emotions-onnx';

env.cacheDir = '/tmp/hf-cache';

type ClassifierFn = (
  input: string | string[],
  options?: { top_k?: number }
) => Promise<unknown>;

interface ClassificationPrediction {
  label: string;
  score: number;
}

let sentimentPipelinePromise: Promise<ClassifierFn> | null = null;
let emotionPipelinePromise: Promise<ClassifierFn> | null = null;
let sentimentStatus: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
let emotionStatus: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
let lastError: string | null = null;

async function getSentimentPipeline(): Promise<ClassifierFn> {
  if (!sentimentPipelinePromise) {
    sentimentStatus = 'loading';
    sentimentPipelinePromise = pipeline('sentiment-analysis', SENTIMENT_MODEL_ID, {
      dtype: 'q8',
    })
      .then((clf) => {
        sentimentStatus = 'ready';
        return clf as unknown as ClassifierFn;
      })
      .catch((err) => {
        sentimentStatus = 'error';
        lastError = err instanceof Error ? err.message : 'Failed to load sentiment Transformer';
        sentimentPipelinePromise = null;
        throw err;
      });
  }
  return sentimentPipelinePromise;
}

async function getEmotionPipeline(): Promise<ClassifierFn> {
  if (!emotionPipelinePromise) {
    emotionStatus = 'loading';
    emotionPipelinePromise = pipeline('text-classification', EMOTION_MODEL_ID, {
      dtype: 'q8',
    })
      .then((clf) => {
        emotionStatus = 'ready';
        return clf as unknown as ClassifierFn;
      })
      .catch((err) => {
        emotionStatus = 'error';
        lastError = err instanceof Error ? err.message : 'Failed to load emotion Transformer';
        emotionPipelinePromise = null;
        throw err;
      });
  }
  return emotionPipelinePromise;
}

export function warmUpTransformers(): void {
  void getSentimentPipeline().catch(() => {});
  void getEmotionPipeline().catch(() => {});
}

export function getTransformerHealth() {
  return {
    sentimentModel: SENTIMENT_MODEL_ID,
    emotionModel: EMOTION_MODEL_ID,
    sentimentStatus,
    emotionStatus,
    lastError,
  };
}

function normalizePredictions(raw: unknown): ClassificationPrediction[] {
  if (!Array.isArray(raw)) return [];
  if (raw.length > 0 && Array.isArray(raw[0])) {
    return raw[0] as ClassificationPrediction[];
  }
  return raw as ClassificationPrediction[];
}

function normalizeBatchPredictions(raw: unknown, batchSize: number): ClassificationPrediction[][] {
  if (!Array.isArray(raw)) return [];
  if (batchSize === 1) {
    if (raw.length > 0 && Array.isArray(raw[0])) {
      return raw as ClassificationPrediction[][];
    }
    return [raw as ClassificationPrediction[]];
  }
  return raw as ClassificationPrediction[][];
}

function parseSentimentProbs(preds: ClassificationPrediction[]) {
  let pos = 0;
  let neu = 0;
  let neg = 0;
  for (const p of preds) {
    const lbl = p.label.toLowerCase();
    if (lbl.includes('pos') || lbl === 'label_2') pos = p.score;
    else if (lbl.includes('neg') || lbl === 'label_0') neg = p.score;
    else neu = p.score;
  }
  const sum = pos + neu + neg || 1;
  pos /= sum;
  neu /= sum;
  neg /= sum;

  const [posPct, neuPct, negPct] = normalizePercentagesTo100(
    [pos * 100, neu * 100, neg * 100],
    1
  );

  const score = Math.round((pos - neg) * 100) / 100;
  let sentiment: SentimentLabel = 'Neutral';
  if (pos >= neg && pos >= neu && pos >= 0.38) sentiment = 'Positive';
  else if (neg >= pos && neg >= neu && neg >= 0.38) sentiment = 'Negative';
  else if (pos >= 0.32 && neg >= 0.32) sentiment = 'Mixed';

  const confidence = Math.round(Math.max(pos, neu, neg) * 100);
  return {
    sentiment,
    score,
    confidence,
    neutralProb: neu,
    probabilities: {
      positive: posPct,
      neutral: neuPct,
      negative: negPct,
    },
  };
}

const GO_EMOTION_MAP: Record<string, EmotionKey> = {
  anger: 'anger',
  annoyance: 'anger',
  disapproval: 'anger',
  joy: 'joy',
  amusement: 'joy',
  excitement: 'joy',
  gratitude: 'joy',
  optimism: 'joy',
  pride: 'joy',
  relief: 'joy',
  love: 'love',
  admiration: 'love',
  caring: 'love',
  desire: 'love',
  surprise: 'surprise',
  curiosity: 'surprise',
  realization: 'surprise',
  sadness: 'sadness',
  disappointment: 'sadness',
  grief: 'sadness',
  remorse: 'sadness',
  embarrassment: 'sadness',
  fear: 'fear',
  nervousness: 'fear',
  disgust: 'disgust',
};

function mapGoEmotions(
  preds: ClassificationPrediction[],
  robertaNeutralProb = 0
): {
  emotions: EmotionScore[];
  topGoEmotions: Array<{ label: string; percentage: number }>;
} {
  const buckets: Record<EmotionKey, number> = {
    anger: 0,
    joy: 0,
    love: 0,
    surprise: 0,
    sadness: 0,
    fear: 0,
    disgust: 0,
    neutral: 0,
  };

  let maxNonNeutral = 0;

  for (const p of preds) {
    const lbl = p.label.toLowerCase();
    if (lbl === 'neutral') {
      buckets.neutral = Math.max(buckets.neutral, p.score);
      continue;
    }
    const key = GO_EMOTION_MAP[lbl];
    if (key) {
      buckets[key] = Math.max(buckets[key], p.score);
      if (p.score > maxNonNeutral) {
        maxNonNeutral = p.score;
      }
    }
  }

  // When GoEmotions scores are diffuse and RoBERTa strongly predicts Neutral, anchor Neutral bucket
  if (maxNonNeutral < 0.25 && robertaNeutralProb >= 0.55) {
    buckets.neutral = Math.max(buckets.neutral, robertaNeutralProb);
  }

  const neutralIdx = EMOTION_META.findIndex((m) => m.key === 'neutral');
  const weights = EMOTION_META.map((meta) => buckets[meta.key]);
  const pcts = normalizePercentagesTo100(
    weights,
    neutralIdx >= 0 ? neutralIdx : EMOTION_META.length - 1
  );

  const emotions: EmotionScore[] = EMOTION_META.map((meta, idx) => ({
    key: meta.key,
    label: meta.label,
    color: meta.color,
    percentage: pcts[idx],
  }));

  const topGoEmotions = preds
    .filter((p) => p.label.toLowerCase() !== 'neutral' && p.score >= 0.08)
    .slice(0, 5)
    .map((p) => ({
      label: p.label,
      percentage: Math.round(p.score * 100),
    }));

  return { emotions, topGoEmotions };
}

function splitClausesForAspects(
  text: string,
  aspects: AspectSentimentResult[]
): Array<{ aspect: string; clause: string }> {
  if (aspects.length === 0) return [];
  const clauses = text
    .split(/(?:[.;!?]+|\b(?:but|however|yet|although|though|whereas)\b)/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  return aspects.map((asp) => {
    const matchingClause = clauses.find((c) =>
      c.toLowerCase().includes(asp.mention.toLowerCase())
    );
    return {
      aspect: asp.aspect,
      clause: matchingClause || text,
    };
  });
}

export async function analyzeWithTransformer(
  text: string,
  absaAspects: AspectSentimentResult[]
): Promise<TransformerResult> {
  const t0 = Date.now();
  const [sentimentClf, emotionClf] = await Promise.all([
    getSentimentPipeline(),
    getEmotionPipeline(),
  ]);

  const aspectClauses = splitClausesForAspects(text, absaAspects);
  const sentimentInputs = [text, ...aspectClauses.map((a) => a.clause)];

  const [rawSentBatch, rawEmo] = await Promise.all([
    sentimentClf(sentimentInputs, { top_k: 3 }),
    emotionClf(text, { top_k: 28 }),
  ]);

  const sentBatch = normalizeBatchPredictions(rawSentBatch, sentimentInputs.length);
  const mainParsed = parseSentimentProbs(sentBatch[0] ?? []);
  const emoPreds = normalizePredictions(rawEmo);
  const { emotions, topGoEmotions } = mapGoEmotions(emoPreds, mainParsed.neutralProb);

  const aspectResults: TransformerAspectScore[] = aspectClauses.map((ac, idx) => {
    const parsed = parseSentimentProbs(sentBatch[idx + 1] ?? []);
    return {
      aspect: ac.aspect,
      clause: ac.clause,
      sentiment: parsed.sentiment,
      score: parsed.score,
      confidence: parsed.confidence,
    };
  });

  return {
    modelId: SENTIMENT_MODEL_ID,
    emotionModelId: EMOTION_MODEL_ID,
    sentiment: mainParsed.sentiment,
    confidence: mainParsed.confidence,
    score: mainParsed.score,
    probabilities: mainParsed.probabilities,
    emotions,
    topGoEmotions,
    aspects: aspectResults,
    durationMs: Date.now() - t0,
  };
}

export async function predictTransformerBatchScores(
  samples: string[]
): Promise<number[]> {
  if (samples.length === 0) return [];
  const clf = await getSentimentPipeline();
  const safeSamples = samples.map((s) => (s.trim().length > 0 ? s : 'neutral'));
  const rawBatch = await clf(safeSamples, { top_k: 3 });
  const batch = normalizeBatchPredictions(rawBatch, safeSamples.length);

  return batch.map((preds) => parseSentimentProbs(preds).score);
}

export async function analyzeTransformerBatchSummary(comments: string[]) {
  if (comments.length === 0) return [];
  const [sentimentClf, emotionClf] = await Promise.all([
    getSentimentPipeline(),
    getEmotionPipeline(),
  ]);

  const [rawSentBatch, rawEmoBatch] = await Promise.all([
    sentimentClf(comments, { top_k: 3 }),
    emotionClf(comments, { top_k: 28 }),
  ]);

  const sentBatch = normalizeBatchPredictions(rawSentBatch, comments.length);
  const emoBatch = normalizeBatchPredictions(rawEmoBatch, comments.length);

  return comments.map((_, idx) => {
    const parsed = parseSentimentProbs(sentBatch[idx] ?? []);
    const { emotions } = mapGoEmotions(emoBatch[idx] ?? [], parsed.neutralProb);
    const sortedEmo = [...emotions]
      .filter((e) => e.key !== 'neutral')
      .sort((a, b) => b.percentage - a.percentage);
    const topEmotion =
      sortedEmo[0] && sortedEmo[0].percentage >= 18 ? sortedEmo[0].label : null;
    return {
      sentiment: parsed.sentiment,
      score: parsed.score,
      confidence: parsed.confidence,
      topEmotion,
    };
  });
}
