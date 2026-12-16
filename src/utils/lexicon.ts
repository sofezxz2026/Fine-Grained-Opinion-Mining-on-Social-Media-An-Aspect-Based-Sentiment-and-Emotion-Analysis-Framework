export type SentimentLabel = 'Positive' | 'Neutral' | 'Negative' | 'Mixed';

export type EmotionKey =
  | 'anger'
  | 'joy'
  | 'love'
  | 'surprise'
  | 'sadness'
  | 'fear'
  | 'disgust'
  | 'neutral';

export interface EmotionMeta {
  key: EmotionKey;
  label: string;
  color: string;
}

export const EMOTION_META: EmotionMeta[] = [
  { key: 'anger', label: 'Anger', color: '#B93829' },
  { key: 'joy', label: 'Joy / Happiness', color: '#C2820A' },
  { key: 'love', label: 'Love', color: '#C23B7D' },
  { key: 'surprise', label: 'Surprise', color: '#7C4DFF' },
  { key: 'sadness', label: 'Sadness', color: '#2563EB' },
  { key: 'fear', label: 'Fear', color: '#0D9488' },
  { key: 'disgust', label: 'Disgust', color: '#4D7C0F' },
  { key: 'neutral', label: 'Neutral', color: '#64748B' },
];

export interface LexiconEntry {
  polarity: number; // -3.5 to +3.5
  emotions?: Partial<Record<EmotionKey, number>>;
  explicitEmotion?: boolean;
}

export const SENTIMENT_LEXICON: Record<string, LexiconEntry> = {
  // Strong positive
  amazing: { polarity: 2.6, emotions: { joy: 0.7, surprise: 0.35 } },
  awesome: { polarity: 2.5, emotions: { joy: 0.7 } },
  fantastic: { polarity: 2.6, emotions: { joy: 0.75 } },
  incredible: { polarity: 2.5, emotions: { joy: 0.6, surprise: 0.45 } },
  excellent: { polarity: 2.5, emotions: { joy: 0.65 } },
  outstanding: { polarity: 2.6, emotions: { joy: 0.6 } },
  phenomenal: { polarity: 2.7, emotions: { joy: 0.65, surprise: 0.35 } },
  brilliant: { polarity: 2.4, emotions: { joy: 0.6 } },
  superb: { polarity: 2.4, emotions: { joy: 0.55 } },
  wonderful: { polarity: 2.4, emotions: { joy: 0.75, love: 0.25 } },
  perfect: { polarity: 2.6, emotions: { joy: 0.7 } },
  delighted: { polarity: 2.4, emotions: { joy: 0.9 }, explicitEmotion: true },
  thrilled: { polarity: 2.5, emotions: { joy: 0.9, surprise: 0.3 }, explicitEmotion: true },
  ecstatic: { polarity: 2.7, emotions: { joy: 1.0 }, explicitEmotion: true },
  overjoyed: { polarity: 2.7, emotions: { joy: 1.0 }, explicitEmotion: true },
  happy: { polarity: 2.0, emotions: { joy: 0.95 }, explicitEmotion: true },
  glad: { polarity: 1.6, emotions: { joy: 0.75 }, explicitEmotion: true },
  joy: { polarity: 2.2, emotions: { joy: 1.0 }, explicitEmotion: true },
  joyful: { polarity: 2.2, emotions: { joy: 0.95 }, explicitEmotion: true },
  excited: { polarity: 2.1, emotions: { joy: 0.85, surprise: 0.3 }, explicitEmotion: true },
  exciting: { polarity: 2.0, emotions: { joy: 0.7, surprise: 0.3 } },
  love: { polarity: 2.5, emotions: { love: 1.0, joy: 0.55 }, explicitEmotion: true },
  loved: { polarity: 2.4, emotions: { love: 0.95, joy: 0.5 }, explicitEmotion: true },
  loving: { polarity: 2.2, emotions: { love: 0.9 }, explicitEmotion: true },
  adore: { polarity: 2.5, emotions: { love: 1.0, joy: 0.45 }, explicitEmotion: true },
  cherish: { polarity: 2.3, emotions: { love: 0.95 }, explicitEmotion: true },
  grateful: { polarity: 2.0, emotions: { joy: 0.65, love: 0.4 }, explicitEmotion: true },
  thankful: { polarity: 1.9, emotions: { joy: 0.6, love: 0.35 }, explicitEmotion: true },
  obsessed: { polarity: 1.8, emotions: { love: 0.65, joy: 0.45 } },

  // Moderate & mild positive
  great: { polarity: 1.7 },
  good: { polarity: 1.5 },
  nice: { polarity: 1.3 },
  solid: { polarity: 1.3 },
  crisp: { polarity: 1.4 },
  sharp: { polarity: 1.3 },
  bright: { polarity: 1.2 },
  vivid: { polarity: 1.4 },
  smooth: { polarity: 1.4 },
  fast: { polarity: 1.4 },
  quick: { polarity: 1.3 },
  responsive: { polarity: 1.5 },
  reliable: { polarity: 1.6 },
  sturdy: { polarity: 1.5 },
  durable: { polarity: 1.5 },
  comfortable: { polarity: 1.6 },
  comfy: { polarity: 1.5 },
  fair: { polarity: 1.2 },
  affordable: { polarity: 1.5 },
  reasonable: { polarity: 1.2 },
  worth: { polarity: 1.3 },
  helpful: { polarity: 1.6 },
  friendly: { polarity: 1.6, emotions: { joy: 0.3 } },
  polite: { polarity: 1.4 },
  clean: { polarity: 1.3 },
  fresh: { polarity: 1.4 },
  delicious: { polarity: 2.2, emotions: { joy: 0.5 } },
  tasty: { polarity: 1.8, emotions: { joy: 0.4 } },
  recommend: { polarity: 1.6 },
  recommended: { polarity: 1.7 },
  impressed: { polarity: 1.9, emotions: { surprise: 0.45, joy: 0.45 }, explicitEmotion: true },
  impressive: { polarity: 1.9, emotions: { surprise: 0.35, joy: 0.4 } },
  satisfied: { polarity: 1.6, emotions: { joy: 0.5 }, explicitEmotion: true },
  pleasant: { polarity: 1.5, emotions: { joy: 0.45 } },
  enjoyed: { polarity: 1.8, emotions: { joy: 0.7 }, explicitEmotion: true },
  enjoy: { polarity: 1.7, emotions: { joy: 0.65 }, explicitEmotion: true },
  fun: { polarity: 1.7, emotions: { joy: 0.75 }, explicitEmotion: true },
  won: { polarity: 2.2, emotions: { joy: 0.9, surprise: 0.55 }, explicitEmotion: true },
  win: { polarity: 1.9, emotions: { joy: 0.75 }, explicitEmotion: true },
  best: { polarity: 2.2, emotions: { joy: 0.5 } },
  favorite: { polarity: 2.0, emotions: { love: 0.65, joy: 0.45 } },
  beautiful: { polarity: 2.0, emotions: { love: 0.45, joy: 0.5 } },
  gorgeous: { polarity: 2.2, emotions: { love: 0.5, joy: 0.5 } },
  cute: { polarity: 1.6, emotions: { love: 0.5, joy: 0.4 } },
  sweet: { polarity: 1.6, emotions: { love: 0.55, joy: 0.4 } },
  calm: { polarity: 1.2 },
  spotless: { polarity: 2.1, emotions: { joy: 0.45 } },
  cozy: { polarity: 1.6, emotions: { joy: 0.35, love: 0.2 } },
  attentive: { polarity: 1.7 },
  punctual: { polarity: 1.7 },
  professional: { polarity: 1.7 },
  thorough: { polarity: 1.6 },
  effective: { polarity: 1.7 },
  gentle: { polarity: 1.5 },
  hydrating: { polarity: 1.6, emotions: { joy: 0.3 } },
  moisturizing: { polarity: 1.6 },
  lightweight: { polarity: 1.4 },
  glowing: { polarity: 1.8, emotions: { joy: 0.4 } },
  silky: { polarity: 1.5 },
  relieved: { polarity: 1.6, emotions: { joy: 0.6 }, explicitEmotion: true },
  wow: { polarity: 1.6, emotions: { surprise: 0.9, joy: 0.35 }, explicitEmotion: true },
  omg: { polarity: 1.2, emotions: { surprise: 0.95 }, explicitEmotion: true },
  surprised: { polarity: 0.6, emotions: { surprise: 0.95 }, explicitEmotion: true },
  surprising: { polarity: 0.5, emotions: { surprise: 0.8 } },
  shocking: { polarity: -0.7, emotions: { surprise: 0.9, fear: 0.25 }, explicitEmotion: true },
  shocked: { polarity: -0.6, emotions: { surprise: 0.95, fear: 0.2 }, explicitEmotion: true },
  unexpected: { polarity: 0.1, emotions: { surprise: 0.8 } },

  // Strong negative
  terrible: { polarity: -3.0 },
  horrible: { polarity: -3.0, emotions: { disgust: 0.35, anger: 0.25 } },
  awful: { polarity: -2.9, emotions: { disgust: 0.35 } },
  atrocious: { polarity: -3.1, emotions: { disgust: 0.5, anger: 0.3 } },
  abysmal: { polarity: -3.0, emotions: { disgust: 0.4 } },
  worst: { polarity: -3.1, emotions: { anger: 0.45, disgust: 0.3 } },
  pathetic: { polarity: -2.7, emotions: { disgust: 0.5, anger: 0.35 } },
  unacceptable: { polarity: -2.6, emotions: { anger: 0.6 } },
  useless: { polarity: -2.5, emotions: { anger: 0.45, disgust: 0.25 } },
  garbage: { polarity: -2.8, emotions: { disgust: 0.7, anger: 0.3 } },
  trash: { polarity: -2.7, emotions: { disgust: 0.7, anger: 0.25 } },
  hate: { polarity: -2.8, emotions: { anger: 0.85, disgust: 0.55 }, explicitEmotion: true },
  hated: { polarity: -2.7, emotions: { anger: 0.8, disgust: 0.5 }, explicitEmotion: true },
  angry: { polarity: -2.6, emotions: { anger: 1.0 }, explicitEmotion: true },
  furious: { polarity: -2.9, emotions: { anger: 1.0 }, explicitEmotion: true },
  livid: { polarity: -2.9, emotions: { anger: 1.0 }, explicitEmotion: true },
  mad: { polarity: -2.2, emotions: { anger: 0.85 }, explicitEmotion: true },
  outraged: { polarity: -2.8, emotions: { anger: 0.95 }, explicitEmotion: true },
  annoyed: { polarity: -1.8, emotions: { anger: 0.7 }, explicitEmotion: true },
  annoying: { polarity: -1.9, emotions: { anger: 0.6 } },
  frustrated: { polarity: -2.1, emotions: { anger: 0.75, sadness: 0.25 }, explicitEmotion: true },
  frustrating: { polarity: -2.1, emotions: { anger: 0.65 } },
  frustratingly: { polarity: -2.0, emotions: { anger: 0.6 } },
  rude: { polarity: -2.3, emotions: { anger: 0.65, disgust: 0.3 } },
  disrespectful: { polarity: -2.4, emotions: { anger: 0.75 } },
  scam: { polarity: -2.9, emotions: { anger: 0.65, disgust: 0.55 } },
  fraud: { polarity: -2.9, emotions: { anger: 0.65, disgust: 0.5 } },
  disgusting: { polarity: -2.8, emotions: { disgust: 1.0 }, explicitEmotion: true },
  disgusted: { polarity: -2.7, emotions: { disgust: 1.0 }, explicitEmotion: true },
  gross: { polarity: -2.3, emotions: { disgust: 0.95 }, explicitEmotion: true },
  revolting: { polarity: -2.8, emotions: { disgust: 1.0 }, explicitEmotion: true },
  nasty: { polarity: -2.4, emotions: { disgust: 0.85 } },
  sickening: { polarity: -2.7, emotions: { disgust: 0.9 } },
  crying: { polarity: -2.3, emotions: { sadness: 1.0 }, explicitEmotion: true },
  cry: { polarity: -2.1, emotions: { sadness: 0.9 }, explicitEmotion: true },
  cried: { polarity: -2.2, emotions: { sadness: 0.95 }, explicitEmotion: true },
  sad: { polarity: -2.3, emotions: { sadness: 1.0 }, explicitEmotion: true },
  heartbroken: { polarity: -2.8, emotions: { sadness: 1.0, love: 0.2 }, explicitEmotion: true },
  devastated: { polarity: -2.8, emotions: { sadness: 0.95 }, explicitEmotion: true },
  depressed: { polarity: -2.7, emotions: { sadness: 1.0 }, explicitEmotion: true },
  miserable: { polarity: -2.6, emotions: { sadness: 0.9 }, explicitEmotion: true },
  lonely: { polarity: -2.1, emotions: { sadness: 0.9 }, explicitEmotion: true },
  miss: { polarity: -1.6, emotions: { sadness: 0.85, love: 0.35 }, explicitEmotion: true },
  missed: { polarity: -1.5, emotions: { sadness: 0.75 }, explicitEmotion: true },
  disappointed: { polarity: -2.1, emotions: { sadness: 0.7, anger: 0.2 }, explicitEmotion: true },
  disappointing: { polarity: -2.0, emotions: { sadness: 0.55 } },
  scared: { polarity: -2.2, emotions: { fear: 1.0 }, explicitEmotion: true },
  afraid: { polarity: -2.1, emotions: { fear: 0.95 }, explicitEmotion: true },
  terrified: { polarity: -2.7, emotions: { fear: 1.0 }, explicitEmotion: true },
  terrifying: { polarity: -2.5, emotions: { fear: 0.95 }, explicitEmotion: true },
  anxious: { polarity: -1.9, emotions: { fear: 0.85 }, explicitEmotion: true },
  worried: { polarity: -1.8, emotions: { fear: 0.8, sadness: 0.25 }, explicitEmotion: true },
  panic: { polarity: -2.4, emotions: { fear: 0.95 }, explicitEmotion: true },
  creepy: { polarity: -1.9, emotions: { fear: 0.7, disgust: 0.4 }, explicitEmotion: true },
  unsafe: { polarity: -2.3, emotions: { fear: 0.85 } },

  // Moderate & mild negative
  bad: { polarity: -2.0 },
  poor: { polarity: -1.9 },
  weak: { polarity: -1.5 },
  slow: { polarity: -1.6 },
  sluggish: { polarity: -1.7 },
  laggy: { polarity: -1.9 },
  lag: { polarity: -1.7 },
  buggy: { polarity: -2.0, emotions: { anger: 0.35 } },
  bugs: { polarity: -1.6 },
  broken: { polarity: -2.3, emotions: { anger: 0.35 } },
  crashes: { polarity: -2.2, emotions: { anger: 0.4 } },
  crash: { polarity: -2.0, emotions: { anger: 0.3 } },
  drained: { polarity: -1.7 },
  drains: { polarity: -1.6 },
  overheats: { polarity: -2.0, emotions: { fear: 0.25, anger: 0.25 } },
  overpriced: { polarity: -2.1, emotions: { anger: 0.35 } },
  expensive: { polarity: -1.6 },
  pricey: { polarity: -1.4 },
  cheap: { polarity: -1.4 },
  flimsy: { polarity: -1.9 },
  blurry: { polarity: -1.8 },
  dim: { polarity: -1.4 },
  loud: { polarity: -1.2 },
  noisy: { polarity: -1.5 },
  late: { polarity: -1.6 },
  delayed: { polarity: -1.8, emotions: { anger: 0.3 } },
  missing: { polarity: -1.7 },
  damaged: { polarity: -2.2, emotions: { anger: 0.35 } },
  cold: { polarity: -1.2 },
  stale: { polarity: -1.8, emotions: { disgust: 0.45 } },
  bland: { polarity: -1.5 },
  unhelpful: { polarity: -1.9, emotions: { anger: 0.4 } },
  clunky: { polarity: -1.6 },
  confusing: { polarity: -1.5 },
  complicated: { polarity: -1.3 },
  mediocre: { polarity: -1.4 },
  underwhelming: { polarity: -1.6, emotions: { sadness: 0.3 } },
  problem: { polarity: -1.5 },
  issue: { polarity: -1.3 },
  issues: { polarity: -1.4 },
  fail: { polarity: -2.0 },
  failed: { polarity: -2.1 },
  waste: { polarity: -2.2, emotions: { anger: 0.4 } },
  sucks: { polarity: -2.4, emotions: { anger: 0.5, disgust: 0.3 } },
  boring: { polarity: -1.5 },
  dirty: { polarity: -2.3, emotions: { disgust: 0.7 } },
  filthy: { polarity: -2.8, emotions: { disgust: 0.95 } },
  greasy: { polarity: -1.8, emotions: { disgust: 0.45 } },
  sticky: { polarity: -1.5, emotions: { disgust: 0.3 } },
  irritating: { polarity: -1.9, emotions: { anger: 0.4 } },
  crowded: { polarity: -1.2 },
  leaks: { polarity: -2.0, emotions: { anger: 0.3 } },
  leaking: { polarity: -2.0, emotions: { anger: 0.3 } },
  long: { polarity: -0.9 },
};

export interface EmojiEntry {
  polarity: number;
  description: string;
  emotions?: Partial<Record<EmotionKey, number>>;
  explicitEmotion?: boolean;
}

export const EMOJI_LEXICON: Record<string, EmojiEntry> = {
  '😍': { polarity: 2.2, description: 'a heart-eyes emoji', emotions: { love: 0.9, joy: 0.6 }, explicitEmotion: true },
  '🥰': { polarity: 2.2, description: 'a smiling heart emoji', emotions: { love: 0.95, joy: 0.55 }, explicitEmotion: true },
  '❤️': { polarity: 2.0, description: 'a heart emoji', emotions: { love: 1.0 }, explicitEmotion: true },
  '❤': { polarity: 2.0, description: 'a heart emoji', emotions: { love: 1.0 }, explicitEmotion: true },
  '💖': { polarity: 2.0, description: 'a sparkling heart emoji', emotions: { love: 0.95, joy: 0.4 }, explicitEmotion: true },
  '🎉': { polarity: 2.0, description: 'a party popper emoji', emotions: { joy: 0.9, surprise: 0.4 }, explicitEmotion: true },
  '🥳': { polarity: 2.1, description: 'a partying emoji', emotions: { joy: 0.95 }, explicitEmotion: true },
  '😊': { polarity: 1.6, description: 'a smiling emoji', emotions: { joy: 0.8 }, explicitEmotion: true },
  '😄': { polarity: 1.8, description: 'a grinning emoji', emotions: { joy: 0.85 }, explicitEmotion: true },
  '😁': { polarity: 1.8, description: 'a beaming emoji', emotions: { joy: 0.85 }, explicitEmotion: true },
  '🙌': { polarity: 1.7, description: 'a celebration emoji', emotions: { joy: 0.7 } },
  '👍': { polarity: 1.4, description: 'a thumbs-up emoji', emotions: { joy: 0.35 } },
  '🔥': { polarity: 1.6, description: 'a fire emoji', emotions: { joy: 0.45, surprise: 0.25 } },
  '✨': { polarity: 1.2, description: 'a sparkles emoji', emotions: { joy: 0.35 } },
  '🤩': { polarity: 2.1, description: 'a star-struck emoji', emotions: { joy: 0.8, surprise: 0.55 }, explicitEmotion: true },
  '😮': { polarity: 0.2, description: 'a surprised emoji', emotions: { surprise: 0.9 }, explicitEmotion: true },
  '😲': { polarity: 0.1, description: 'an astonished emoji', emotions: { surprise: 0.95 }, explicitEmotion: true },
  '🤯': { polarity: 0.4, description: 'a mind-blown emoji', emotions: { surprise: 1.0 }, explicitEmotion: true },
  '😒': { polarity: -0.9, description: 'an unamused emoji', emotions: { anger: 0.22, disgust: 0.12 }, explicitEmotion: true },
  '🙄': { polarity: -1.1, description: 'an eye-roll emoji', emotions: { anger: 0.35, disgust: 0.25 }, explicitEmotion: true },
  '😞': { polarity: -1.6, description: 'a disappointed emoji', emotions: { sadness: 0.85 }, explicitEmotion: true },
  '😔': { polarity: -1.5, description: 'a sad emoji', emotions: { sadness: 0.8 }, explicitEmotion: true },
  '😢': { polarity: -2.0, description: 'a crying emoji', emotions: { sadness: 1.0 }, explicitEmotion: true },
  '😭': { polarity: -2.2, description: 'a sobbing emoji', emotions: { sadness: 1.0 }, explicitEmotion: true },
  '💔': { polarity: -2.1, description: 'a broken-heart emoji', emotions: { sadness: 0.95, love: 0.2 }, explicitEmotion: true },
  '😡': { polarity: -2.3, description: 'an angry emoji', emotions: { anger: 1.0 }, explicitEmotion: true },
  '🤬': { polarity: -2.5, description: 'a furious emoji', emotions: { anger: 1.0 }, explicitEmotion: true },
  '😠': { polarity: -2.1, description: 'an angry emoji', emotions: { anger: 0.95 }, explicitEmotion: true },
  '😤': { polarity: -1.7, description: 'a frustrated emoji', emotions: { anger: 0.8 }, explicitEmotion: true },
  '🤢': { polarity: -2.2, description: 'a nauseated emoji', emotions: { disgust: 1.0 }, explicitEmotion: true },
  '🤮': { polarity: -2.5, description: 'a disgusted emoji', emotions: { disgust: 1.0 }, explicitEmotion: true },
  '😨': { polarity: -2.0, description: 'a fearful emoji', emotions: { fear: 0.95 }, explicitEmotion: true },
  '😰': { polarity: -1.9, description: 'an anxious emoji', emotions: { fear: 0.85, sadness: 0.25 }, explicitEmotion: true },
  '😱': { polarity: -1.8, description: 'a shocked emoji', emotions: { fear: 0.9, surprise: 0.6 }, explicitEmotion: true },
  '👎': { polarity: -1.6, description: 'a thumbs-down emoji', emotions: { anger: 0.3, disgust: 0.3 } },
  '💩': { polarity: -2.1, description: 'a disgusted poop emoji', emotions: { disgust: 0.9 }, explicitEmotion: true },
};

export const INTENSIFIERS: Record<string, number> = {
  absolutely: 1.45,
  completely: 1.4,
  totally: 1.35,
  extremely: 1.45,
  incredibly: 1.4,
  super: 1.35,
  very: 1.3,
  really: 1.25,
  so: 1.25,
  deeply: 1.3,
  truly: 1.25,
  utterly: 1.4,
  exceptionally: 1.4,
  remarkably: 1.3,
  terribly: 1.35,
  awfully: 1.3,
  insanely: 1.35,
  ridiculously: 1.3,
  highly: 1.25,
  especially: 1.2,
  definitely: 1.2,
  slightly: 0.65,
  somewhat: 0.7,
  barely: 0.5,
  kinda: 0.75,
};

export const NEGATIONS = new Set<string>([
  'not',
  'no',
  'never',
  'none',
  'neither',
  'nor',
  'nothing',
  'nowhere',
  'hardly',
  'scarcely',
  'barely',
  'without',
  "don't",
  'dont',
  "doesn't",
  'doesnt',
  "didn't",
  'didnt',
  "can't",
  'cant',
  'cannot',
  "couldn't",
  'couldnt',
  "won't",
  'wont',
  "wouldn't",
  'wouldnt',
  "isn't",
  'isnt',
  "aren't",
  'arent',
  "wasn't",
  'wasnt',
  "weren't",
  'werent',
  "haven't",
  'havent',
  "hasn't",
  'hasnt',
  "shouldn't",
  'shouldnt',
]);

export const CONTRAST_CONJUNCTIONS = new Set<string>([
  'but',
  'however',
  'yet',
  'although',
  'though',
  'whereas',
  'except',
  'despite',
]);

export interface AspectDefinition {
  aspect: string;
  terms: string[];
}

export type AnalysisDomain =
  | 'Electronics'
  | 'Restaurants'
  | 'Services'
  | 'Beauty'
  | 'General';

export const DOMAIN_OPTIONS: AnalysisDomain[] = [
  'Electronics',
  'Restaurants',
  'Services',
  'Beauty',
  'General',
];

export const DOMAIN_ASPECT_TAXONOMIES: Record<AnalysisDomain, AspectDefinition[]> = {
  Electronics: [
    {
      aspect: 'Battery',
      terms: ['battery life', 'charging speed', 'battery', 'charging', 'charger', 'charge', 'power bank'],
    },
    {
      aspect: 'Screen',
      terms: ['screen', 'display', 'oled', 'amoled', 'brightness', 'resolution', 'touchscreen', 'panel'],
    },
    {
      aspect: 'Camera',
      terms: ['camera', 'photos', 'photo', 'pictures', 'picture', 'selfie', 'lens', 'zoom', 'video quality'],
    },
    {
      aspect: 'Audio',
      terms: ['audio quality', 'sound quality', 'audio', 'sound', 'speakers', 'speaker', 'microphone', 'mic', 'volume'],
    },
    {
      aspect: 'Performance',
      terms: ['performance', 'speed', 'processor', 'cpu', 'fps', 'responsiveness', 'startup', 'loading'],
    },
    {
      aspect: 'Build Quality',
      terms: ['build quality', 'materials', 'material', 'design', 'craftsmanship', 'hardware', 'case', 'frame'],
    },
    {
      aspect: 'Software',
      terms: ['setup process', 'setup', 'software', 'app', 'interface', 'ui', 'ux', 'update', 'login'],
    },
    {
      aspect: 'Price',
      terms: ['pricing', 'price', 'cost', 'value', 'subscription', 'fee', 'fees'],
    },
    {
      aspect: 'Delivery',
      terms: ['delivery', 'shipping', 'packaging', 'package', 'parcel', 'courier', 'shipment'],
    },
    {
      aspect: 'Customer Service',
      terms: ['customer service', 'customer support', 'tech support', 'support team', 'support', 'service', 'staff'],
    },
  ],
  Restaurants: [
    {
      aspect: 'Food',
      terms: [
        'food',
        'meal',
        'meals',
        'taste',
        'flavor',
        'flavour',
        'dish',
        'dishes',
        'menu',
        'burger',
        'pizza',
        'pasta',
        'salad',
        'coffee',
        'drink',
        'drinks',
        'dessert',
        'pastries',
        'pastry',
        'portions',
        'portion',
      ],
    },
    {
      aspect: 'Service',
      terms: ['service', 'waiter', 'waitress', 'server', 'staff', 'host', 'hostess', 'bartender', 'manager'],
    },
    {
      aspect: 'Price',
      terms: ['pricing', 'price', 'bill', 'check', 'cost', 'value', 'tip'],
    },
    {
      aspect: 'Ambience',
      terms: ['ambience', 'ambiance', 'atmosphere', 'vibe', 'music', 'lighting', 'decor', 'seating', 'patio'],
    },
    {
      aspect: 'Cleanliness',
      terms: ['cleanliness', 'clean', 'hygiene', 'restroom', 'bathroom', 'table', 'tables', 'kitchen'],
    },
    {
      aspect: 'Wait Time',
      terms: ['wait time', 'waiting', 'wait', 'queue', 'line', 'reservation', 'reservations'],
    },
  ],
  Services: [
    {
      aspect: 'Customer Support',
      terms: [
        'customer service',
        'customer support',
        'support team',
        'support',
        'agent',
        'representative',
        'staff',
        'helpdesk',
        'technician',
        'team',
      ],
    },
    {
      aspect: 'Communication',
      terms: ['communication', 'response', 'reply', 'replies', 'updates', 'clarity', 'explanation'],
    },
    {
      aspect: 'Speed & Timeliness',
      terms: ['wait time', 'response time', 'turnaround', 'appointment', 'schedule', 'delivery', 'shipping', 'speed'],
    },
    {
      aspect: 'Quality',
      terms: ['quality', 'workmanship', 'work', 'result', 'results', 'resolution', 'solution', 'fix'],
    },
    {
      aspect: 'Price & Billing',
      terms: ['pricing', 'price', 'billing', 'bill', 'invoice', 'fee', 'fees', 'refund', 'cost', 'subscription', 'quote'],
    },
    {
      aspect: 'Booking & Setup',
      terms: ['setup process', 'booking', 'onboarding', 'setup', 'checkout', 'portal', 'website', 'app', 'login'],
    },
  ],
  Beauty: [
    {
      aspect: 'Texture & Formula',
      terms: ['texture', 'formula', 'consistency', 'finish', 'absorption', 'absorbs', 'coverage', 'blend'],
    },
    {
      aspect: 'Scent',
      terms: ['scent', 'fragrance', 'smell', 'aroma', 'perfume'],
    },
    {
      aspect: 'Effectiveness',
      terms: ['results', 'effect', 'effectiveness', 'hydration', 'moisture', 'glow', 'pigmentation', 'longevity', 'wear', 'skin', 'hair'],
    },
    {
      aspect: 'Packaging',
      terms: ['packaging', 'package', 'bottle', 'pump', 'dropper', 'jar', 'tube', 'applicator', 'cap'],
    },
    {
      aspect: 'Price',
      terms: ['pricing', 'price', 'cost', 'value', 'size', 'amount'],
    },
    {
      aspect: 'Sensitivity',
      terms: ['irritation', 'sensitivity', 'breakout', 'breakouts', 'redness', 'reactions', 'reaction'],
    },
  ],
  General: [
    {
      aspect: 'Battery',
      terms: ['battery life', 'charging speed', 'battery', 'charging', 'charger', 'charge', 'power bank'],
    },
    {
      aspect: 'Screen',
      terms: ['screen', 'display', 'oled', 'amoled', 'brightness', 'resolution', 'touchscreen', 'panel'],
    },
    {
      aspect: 'Camera',
      terms: ['camera', 'photos', 'photo', 'pictures', 'picture', 'selfie', 'lens', 'zoom', 'video quality'],
    },
    {
      aspect: 'Customer Service',
      terms: [
        'customer service',
        'customer support',
        'tech support',
        'support team',
        'support',
        'service',
        'staff',
        'representative',
        'agent',
        'helpdesk',
        'waiter',
        'waitress',
      ],
    },
    {
      aspect: 'Delivery',
      terms: ['delivery', 'shipping', 'packaging', 'package', 'parcel', 'courier', 'tracking', 'shipment'],
    },
    {
      aspect: 'Price',
      terms: ['pricing', 'price', 'cost', 'value', 'refund', 'subscription', 'fee', 'fees', 'tickets', 'ticket'],
    },
    {
      aspect: 'Performance',
      terms: ['performance', 'speed', 'processor', 'cpu', 'fps', 'responsiveness', 'startup', 'loading'],
    },
    {
      aspect: 'Audio',
      terms: ['audio quality', 'sound quality', 'audio', 'sound', 'speakers', 'speaker', 'microphone', 'mic', 'volume'],
    },
    {
      aspect: 'Build Quality',
      terms: ['build quality', 'materials', 'material', 'design', 'craftsmanship', 'hardware', 'case', 'frame'],
    },
    {
      aspect: 'Software',
      terms: ['setup process', 'setup', 'software', 'app', 'interface', 'ui', 'ux', 'update', 'checkout', 'website', 'login'],
    },
    {
      aspect: 'Food & Taste',
      terms: ['food', 'meal', 'taste', 'flavor', 'coffee', 'drink', 'drinks', 'dish', 'dishes', 'menu', 'burger', 'pizza', 'pasta'],
    },
    {
      aspect: 'Atmosphere',
      terms: ['atmosphere', 'ambience', 'ambiance', 'vibe', 'seating', 'decor', 'environment'],
    },
    {
      aspect: 'Wait Time',
      terms: ['wait time', 'waiting', 'queue', 'line'],
    },
    {
      aspect: 'Cleanliness',
      terms: ['cleanliness', 'hygiene', 'restroom', 'bathroom'],
    },
    {
      aspect: 'Scent',
      terms: ['scent', 'fragrance', 'aroma'],
    },
    {
      aspect: 'Comfort & Fit',
      terms: ['comfort', 'fit', 'sizing', 'size', 'fabric', 'cushion', 'ergonomics', 'keyboard'],
    },
    {
      aspect: 'Store & Hours',
      terms: ['store', 'shop', 'branch', 'location', 'inventory', 'stock'],
    },
  ],
};

export const ASPECT_TAXONOMY: AspectDefinition[] = DOMAIN_ASPECT_TAXONOMIES.General;

export function getAspectTaxonomyForDomain(domain: AnalysisDomain): AspectDefinition[] {
  return DOMAIN_ASPECT_TAXONOMIES[domain] ?? DOMAIN_ASPECT_TAXONOMIES.General;
}
