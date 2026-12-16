import { normalizePercentagesTo100 } from './formatters.ts';
import {
  EMOTION_META,
  type AnalysisDomain,
  type EmotionKey,
  type SentimentLabel,
} from './lexicon.ts';
import {
  analyzeText,
  type EmotionScore,
  type SentimentAnalysisResult,
  type SocialPlatform,
} from './sentimentEngine.ts';

export interface SavedPostEntry {
  id: string;
  createdAt: string;
  source: 'post' | 'thread';
  threadTopic?: string;
  isDemo?: boolean;
  result: SentimentAnalysisResult;
}

export interface AspectAggregate {
  aspect: string;
  mentions: number;
  positive: number;
  neutral: number;
  negative: number;
  mixed: number;
  avgScore: number;
  dominantSentiment: SentimentLabel;
}

export interface CollectionAggregate {
  total: number;
  avgScore: number;
  overallSentiment: SentimentLabel;
  counts: {
    positive: number;
    neutral: number;
    mixed: number;
    negative: number;
  };
  percentages: {
    positive: number;
    neutral: number;
    mixed: number;
    negative: number;
  };
  emotions: EmotionScore[];
  dominantEmotion: string | null;
  aspects: AspectAggregate[];
  topRepeatedAspect: AspectAggregate | null;
}

export const EXAMPLE_POSTS: Array<{
  label: string;
  text: string;
  platform: SocialPlatform;
  domain: AnalysisDomain;
}> = [
  {
    label: 'Great screen but the battery life is terrible 😒',
    text: 'Great screen but the battery life is terrible 😒',
    platform: 'X',
    domain: 'Electronics',
  },
  {
    label: 'The pasta was delicious and our waiter was friendly, but wait time was slow!',
    text: 'The pasta was delicious and our waiter was friendly, but the wait time was slow!',
    platform: 'Instagram',
    domain: 'Restaurants',
  },
  {
    label: 'Customer support fixed my billing issue quickly, very helpful team 🙌',
    text: 'Customer support fixed my billing issue quickly, very helpful team 🙌',
    platform: 'X',
    domain: 'Services',
  },
  {
    label: 'Lightweight texture with a gentle scent, though the packaging dropper leaks 😞',
    text: 'Lightweight texture with a gentle scent, though the packaging dropper leaks 😞',
    platform: 'TikTok',
    domain: 'Beauty',
  },
  {
    label: "Can't stop crying, I miss my grandma so much 😢",
    text: "Can't stop crying, I miss my grandma so much 😢",
    platform: 'Threads',
    domain: 'General',
  },
];

export interface ThreadPreset {
  id: string;
  title: string;
  platform: SocialPlatform;
  comments: string[];
}

export const THREAD_PRESETS: ThreadPreset[] = [
  {
    id: 'phone-launch',
    title: 'Flagship Phone Launch Thread',
    platform: 'Reddit',
    comments: [
      'The OLED screen is super bright and crisp, easily the best display I have owned.',
      'Battery life is terrible after the update, drains way too fast 😒',
      'Camera photos in low light are amazing 😍 really impressed!',
      'Great build quality, feels sturdy, though the price is a bit overpriced.',
      'Shipping was delayed and customer service was completely unhelpful 😡',
      'Performance is fast and smooth, zero lag even during gaming.',
      'Charging speed is slow and battery overheats when recording video.',
    ],
  },
  {
    id: 'cafe-review',
    title: 'Downtown Espresso Bar Thread',
    platform: 'Instagram',
    comments: [
      'Coffee taste is delicious and fresh, love the cozy atmosphere! ❤️',
      'Waiter was rude and service was painfully slow.',
      'Great seating and vibe, but the pastries were stale and overpriced.',
      'The store opens at 7am on weekdays.',
      'Delicious burger and super friendly staff, definitely recommend! 😊',
    ],
  },
  {
    id: 'app-release',
    title: 'Mobile App v3 Release Feedback',
    platform: 'X',
    comments: [
      'The new interface is clean and super responsive!',
      'Login screen crashes on startup, very frustrating.',
      'Customer support answered quickly and fixed my account issue 🙌',
      'The setup process is confusing and clunky, not good at all.',
      'Audio quality on calls improved dramatically, really happy with this update.',
    ],
  },
];

export function createSeededTrackerEntries(): SavedPostEntry[] {
  const seeds: Array<{
    id: string;
    minutesAgo: number;
    platform: SocialPlatform;
    domain: AnalysisDomain;
    text: string;
  }> = [
    {
      id: 'seed-1',
      minutesAgo: 18,
      platform: 'X',
      domain: 'Electronics',
      text: 'Great screen but the battery life is terrible 😒',
    },
    {
      id: 'seed-2',
      minutesAgo: 47,
      platform: 'Instagram',
      domain: 'Electronics',
      text: 'Just got the new phone and I absolutely love it! The camera is amazing and delivery was super fast! 😍',
    },
    {
      id: 'seed-3',
      minutesAgo: 115,
      platform: 'Reddit',
      domain: 'Electronics',
      text: 'Build quality feels sturdy and the audio quality is crisp, though the price is slightly expensive.',
    },
    {
      id: 'seed-4',
      minutesAgo: 210,
      platform: 'X',
      domain: 'Services',
      text: "Worst customer service ever. I'm so angry, never again!",
    },
    {
      id: 'seed-5',
      minutesAgo: 340,
      platform: 'YouTube',
      domain: 'Electronics',
      text: 'Performance is super fast and smooth, zero lag! Best upgrade this year 🔥',
    },
  ];

  const baseTime = new Date('2026-11-28T14:00:00Z').getTime();
  return seeds.map((s) => ({
    id: s.id,
    createdAt: new Date(baseTime - s.minutesAgo * 60_000).toISOString(),
    source: 'post',
    result: analyzeText(s.text, s.platform, s.domain),
  }));
}

const DEMO_TEMPLATES: Array<{
  platform: SocialPlatform;
  domain: AnalysisDomain;
  text: string;
}> = [
  { platform: 'X', domain: 'Electronics', text: 'OLED screen is gorgeous and bright, best phone display I have owned! 😍' },
  { platform: 'Reddit', domain: 'Electronics', text: 'Battery life is terrible after the update and charging feels slow 😒' },
  { platform: 'Instagram', domain: 'Restaurants', text: 'Food was delicious and the waiter was super friendly! ❤️' },
  { platform: 'X', domain: 'Restaurants', text: 'Ambience was cozy, but the wait time was way too long and the table was dirty.' },
  { platform: 'Threads', domain: 'Services', text: 'Customer support answered fast and resolved my billing issue 🙌' },
  { platform: 'Facebook', domain: 'Services', text: 'Worst customer service ever, waited two hours for a reply and still broken 😡' },
  { platform: 'TikTok', domain: 'Beauty', text: 'Hydrating formula with a silky finish, my skin feels amazing! ✨' },
  { platform: 'Instagram', domain: 'Beauty', text: 'Nice scent, but the pump packaging leaked everywhere and caused irritation 😞' },
  { platform: 'YouTube', domain: 'Electronics', text: 'Camera quality in low light is incredible and audio is super crisp 🔥' },
  { platform: 'X', domain: 'General', text: 'The branch opens at 9am on weekdays.' },
  { platform: 'Threads', domain: 'General', text: 'Feeling heartbroken and sad after missing the flight 😢' },
  { platform: 'TikTok', domain: 'General', text: 'OMG I just won concert tickets, completely thrilled!!! 🎉' },
  { platform: 'Reddit', domain: 'Restaurants', text: 'Pizza tasted fresh and clean kitchen, though the bill was slightly expensive.' },
  { platform: 'X', domain: 'Services', text: 'Technician was punctual, polite, and thorough with the repair!' },
  { platform: 'Instagram', domain: 'Beauty', text: 'Lightweight texture absorbs fast, zero redness on sensitive skin 😊' },
  { platform: 'Facebook', domain: 'Electronics', text: 'Build quality feels flimsy and the app crashes on startup 😤' },
];

export function create30DayDemoEntries(referenceDate = new Date()): SavedPostEntry[] {
  const entries: SavedPostEntry[] = [];
  const baseMidday = new Date(referenceDate);
  baseMidday.setHours(13, 30, 0, 0);

  for (let daysAgo = 0; daysAgo < 30; daysAgo += 1) {
    const templateA = DEMO_TEMPLATES[daysAgo % DEMO_TEMPLATES.length];
    const dateA = new Date(baseMidday.getTime() - daysAgo * 86_400_000);
    entries.push({
      id: `demo-${daysAgo}-a`,
      createdAt: dateA.toISOString(),
      source: 'post',
      isDemo: true,
      result: analyzeText(templateA.text, templateA.platform, templateA.domain),
    });

    if (daysAgo % 3 === 0) {
      const templateB = DEMO_TEMPLATES[(daysAgo + 5) % DEMO_TEMPLATES.length];
      const dateB = new Date(dateA.getTime() - 4 * 3_600_000);
      entries.push({
        id: `demo-${daysAgo}-b`,
        createdAt: dateB.toISOString(),
        source: 'post',
        isDemo: true,
        result: analyzeText(templateB.text, templateB.platform, templateB.domain),
      });
    }
  }

  return entries.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export type TrendRange = '7d' | '30d' | 'all';

export interface DailyTrendPoint {
  dateKey: string;
  label: string;
  fullDateLabel: string;
  count: number;
  avgScore: number;
  emotions: EmotionScore[];
}

const EN_SHORT_DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
});

const EN_FULL_DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildDailyTrends(
  entries: SavedPostEntry[],
  range: TrendRange,
  referenceNow = Date.now()
): { days: DailyTrendPoint[]; filteredCount: number } {
  const refDate = new Date(referenceNow);
  refDate.setHours(23, 59, 59, 999);

  let cutoffTime = -Infinity;
  if (range === '7d') {
    const start7 = new Date(refDate);
    start7.setDate(start7.getDate() - 6);
    start7.setHours(0, 0, 0, 0);
    cutoffTime = start7.getTime();
  } else if (range === '30d') {
    const start30 = new Date(refDate);
    start30.setDate(start30.getDate() - 29);
    start30.setHours(0, 0, 0, 0);
    cutoffTime = start30.getTime();
  }

  const dayBuckets = new Map<
    string,
    {
      date: Date;
      scoreSum: number;
      count: number;
      emotionSum: Record<EmotionKey, number>;
    }
  >();

  let filteredCount = 0;

  for (const entry of entries) {
    const d = new Date(entry.createdAt);
    const t = d.getTime();
    if (Number.isNaN(t)) continue;
    if (t < cutoffTime) continue;

    filteredCount += 1;
    const key = toLocalDateKey(d);
    const bucket = dayBuckets.get(key) ?? {
      date: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0),
      scoreSum: 0,
      count: 0,
      emotionSum: {
        anger: 0,
        joy: 0,
        love: 0,
        surprise: 0,
        sadness: 0,
        fear: 0,
        disgust: 0,
        neutral: 0,
      },
    };

    bucket.scoreSum += entry.result.score;
    bucket.count += 1;
    for (const em of entry.result.emotions) {
      bucket.emotionSum[em.key] += em.percentage;
    }
    dayBuckets.set(key, bucket);
  }

  const neutralIdx = EMOTION_META.findIndex((m) => m.key === 'neutral');
  const days: DailyTrendPoint[] = Array.from(dayBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, bucket]) => {
      const pcts = normalizePercentagesTo100(
        EMOTION_META.map((m) => bucket.emotionSum[m.key]),
        neutralIdx >= 0 ? neutralIdx : EMOTION_META.length - 1
      );
      return {
        dateKey,
        label: EN_SHORT_DAY.format(bucket.date),
        fullDateLabel: EN_FULL_DAY.format(bucket.date),
        count: bucket.count,
        avgScore: Math.round((bucket.scoreSum / bucket.count) * 100) / 100,
        emotions: EMOTION_META.map((m, idx) => ({
          key: m.key,
          label: m.label,
          color: m.color,
          percentage: pcts[idx],
        })),
      };
    });

  return { days, filteredCount };
}

export function analyzeCommentThread(
  rawLines: string,
  platform: SocialPlatform
): SentimentAnalysisResult[] {
  const lines = rawLines
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  return lines.map((line) => analyzeText(line, platform));
}

export function aggregateCollection(
  results: SentimentAnalysisResult[]
): CollectionAggregate {
  const total = results.length;
  if (total === 0) {
    return {
      total: 0,
      avgScore: 0,
      overallSentiment: 'Neutral',
      counts: { positive: 0, neutral: 0, mixed: 0, negative: 0 },
      percentages: { positive: 0, neutral: 0, mixed: 0, negative: 0 },
      emotions: EMOTION_META.map((m) => ({
        ...m,
        percentage: m.key === 'neutral' ? 100 : 0,
      })),
      dominantEmotion: null,
      aspects: [],
      topRepeatedAspect: null,
    };
  }

  let scoreSum = 0;
  const counts = { positive: 0, neutral: 0, mixed: 0, negative: 0 };
  const emotionSum: Record<EmotionKey, number> = {
    anger: 0,
    joy: 0,
    love: 0,
    surprise: 0,
    sadness: 0,
    fear: 0,
    disgust: 0,
    neutral: 0,
  };

  const aspectMap = new Map<
    string,
    {
      mentions: number;
      positive: number;
      neutral: number;
      negative: number;
      mixed: number;
      scoreSum: number;
    }
  >();

  for (const r of results) {
    scoreSum += r.score;
    if (r.overallSentiment === 'Positive') counts.positive += 1;
    else if (r.overallSentiment === 'Negative') counts.negative += 1;
    else if (r.overallSentiment === 'Mixed') counts.mixed += 1;
    else counts.neutral += 1;

    for (const em of r.emotions) {
      emotionSum[em.key] += em.percentage;
    }

    for (const asp of r.aspects) {
      const existing = aspectMap.get(asp.aspect) ?? {
        mentions: 0,
        positive: 0,
        neutral: 0,
        negative: 0,
        mixed: 0,
        scoreSum: 0,
      };
      existing.mentions += 1;
      existing.scoreSum += asp.score;
      if (asp.sentiment === 'Positive') existing.positive += 1;
      else if (asp.sentiment === 'Negative') existing.negative += 1;
      else if (asp.sentiment === 'Mixed') existing.mixed += 1;
      else existing.neutral += 1;
      aspectMap.set(asp.aspect, existing);
    }
  }

  const avgScore = Math.round((scoreSum / total) * 100) / 100;
  let overallSentiment: SentimentLabel = 'Neutral';
  if (avgScore > 0.12) overallSentiment = 'Positive';
  else if (avgScore < -0.12) overallSentiment = 'Negative';
  else if (counts.mixed > 0 || (counts.positive > 0 && counts.negative > 0)) {
    overallSentiment = 'Mixed';
  }

  const [posPct, neuPct, mixPct, negPct] = normalizePercentagesTo100(
    [counts.positive, counts.neutral, counts.mixed, counts.negative],
    1
  );

  const neutralIdx = EMOTION_META.findIndex((m) => m.key === 'neutral');
  const emotionPcts = normalizePercentagesTo100(
    EMOTION_META.map((m) => emotionSum[m.key]),
    neutralIdx >= 0 ? neutralIdx : EMOTION_META.length - 1
  );

  const emotions: EmotionScore[] = EMOTION_META.map((m, idx) => ({
    key: m.key,
    label: m.label,
    color: m.color,
    percentage: emotionPcts[idx],
  }));

  const topEm = [...emotions]
    .filter((e) => e.key !== 'neutral')
    .sort((a, b) => b.percentage - a.percentage)[0];
  const dominantEmotion = topEm && topEm.percentage >= 18 ? topEm.label : null;

  const aspects: AspectAggregate[] = Array.from(aspectMap.entries())
    .map(([aspect, data]) => {
      const aScore = Math.round((data.scoreSum / data.mentions) * 100) / 100;
      let dominantSentiment: SentimentLabel = 'Neutral';
      if (aScore > 0.12) dominantSentiment = 'Positive';
      else if (aScore < -0.12) dominantSentiment = 'Negative';
      else if (data.mixed > 0 || (data.positive > 0 && data.negative > 0)) {
        dominantSentiment = 'Mixed';
      }
      return {
        aspect,
        mentions: data.mentions,
        positive: data.positive,
        neutral: data.neutral,
        negative: data.negative,
        mixed: data.mixed,
        avgScore: aScore,
        dominantSentiment,
      };
    })
    .sort(
      (a, b) =>
        b.mentions - a.mentions ||
        Math.abs(b.avgScore) - Math.abs(a.avgScore) ||
        a.aspect.localeCompare(b.aspect)
    );

  const topRepeatedAspect = aspects.find((a) => a.mentions > 1) ?? null;

  return {
    total,
    avgScore,
    overallSentiment,
    counts,
    percentages: {
      positive: posPct,
      neutral: neuPct,
      mixed: mixPct,
      negative: negPct,
    },
    emotions,
    dominantEmotion,
    aspects,
    topRepeatedAspect,
  };
}
