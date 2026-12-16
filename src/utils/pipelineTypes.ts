import type { SentimentLabel } from './lexicon.ts';
import type { LimeExplanation } from './limeExplainer.ts';
import type { NltkResult } from './nltkAnalyzer.ts';
import type { EmotionScore, SentimentAnalysisResult, SocialPlatform } from './sentimentEngine.ts';
import type { TextBlobResult } from './textblobAnalyzer.ts';

export interface TransformerAspectScore {
  aspect: string;
  clause: string;
  sentiment: SentimentLabel;
  score: number; // -1 to +1
  confidence: number; // 0 to 100
}

export interface TransformerResult {
  modelId: string;
  emotionModelId: string;
  sentiment: SentimentLabel;
  confidence: number; // 0 to 100
  score: number; // -1 to +1 (pos - neg)
  probabilities: {
    positive: number; // 0 to 100
    neutral: number; // 0 to 100
    negative: number; // 0 to 100
  };
  emotions: EmotionScore[];
  topGoEmotions: Array<{ label: string; percentage: number }>;
  aspects: TransformerAspectScore[];
  durationMs: number;
}

export interface FullPipelineResponse {
  text: string;
  platform: SocialPlatform;
  absa: SentimentAnalysisResult;
  nltk: NltkResult;
  textblob: TextBlobResult;
  transformer: TransformerResult | null;
  transformerError?: string;
  lime: LimeExplanation;
  timingsMs: {
    nltk: number;
    textblob: number;
    transformer: number;
    lime: number;
    total: number;
  };
}

export interface BatchPipelineItem {
  text: string;
  absa: SentimentAnalysisResult;
  nltk: NltkResult;
  textblob: TextBlobResult;
  transformer: {
    sentiment: SentimentLabel;
    score: number;
    confidence: number;
    topEmotion: string | null;
  } | null;
}

export interface BatchPipelineResponse {
  platform: SocialPlatform;
  items: BatchPipelineItem[];
  durationMs: number;
}
