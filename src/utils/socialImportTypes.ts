import type { AnalysisDomain } from './lexicon';
import type { SentimentAnalysisResult } from './sentimentEngine';

export type ImportPlatform = 'YouTube' | 'X' | 'TikTok' | 'Instagram';
export type ImportMode = 'post' | 'account' | 'search';

export interface ImportedSocialPost {
  id: string;
  platform: ImportPlatform;
  authorName: string;
  authorHandle?: string;
  authorUrl?: string;
  postUrl: string;
  title?: string;
  text: string;
  publishedAt?: string;
  metrics?: {
    likes?: number;
    comments?: number;
    views?: number;
  };
  comments?: string[];
  sourceApi: string;
  analysis: SentimentAnalysisResult;
}

export interface ImportedAccountFeed {
  platform: ImportPlatform;
  domain: AnalysisDomain;
  accountName: string;
  accountHandle: string;
  accountUrl?: string;
  sourceApi: string;
  posts: ImportedSocialPost[];
}

export interface SocialProviderStatus {
  platform: ImportPlatform;
  oauthConfigured: boolean;
  apiKeyConfigured: boolean;
  publicPostImportSupported: boolean;
  publicAccountImportSupported: boolean;
  callbackUrl: string;
  envVars: string[];
  connectedAccount?: {
    username: string;
    displayName: string;
    connectedAt: string;
  };
}

export interface SocialStatusResponse {
  providers: SocialProviderStatus[];
}

export interface ImportPostResponse {
  post: ImportedSocialPost;
}
