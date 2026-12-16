import test from 'node:test';
import assert from 'node:assert/strict';
import { formatEnglishDateTime, formatSignedDecimal } from './formatters.ts';
import { analyzeText } from './sentimentEngine.ts';
import {
  aggregateCollection,
  analyzeCommentThread,
  createSeededTrackerEntries,
} from './threadAnalyzer.ts';

function sumPercentages(items: Array<{ percentage: number }>): number {
  return items.reduce((acc, item) => acc + item.percentage, 0);
}

test('analyzes contrastive mixed-signal post with Mixed, leaning negative label and cue-based emotion text', () => {
  const res = analyzeText('Great screen but the battery life is terrible 😒', 'X');
  assert.equal(res.overallSentiment, 'Mixed');
  assert.equal(res.overallSentimentLabel, 'Mixed, leaning negative');
  assert.ok(res.confidence >= 60, `Expected clear confidence, got ${res.confidence}`);
  assert.ok(res.score < -0.4, `Expected negative score < -0.4, got ${res.score}`);
  assert.equal(res.hasMixedSignals, true);

  // Emotion cues must name detected cues and never claim no emotion words/emojis were used
  assert.ok(!res.emotionSummary.includes('no emotion words or emojis'));
  assert.ok(res.emotionSummary.includes('Cues:'));
  assert.ok(res.emotionCues.includes("'terrible'"));
  assert.ok(res.emotionCues.includes('an unamused emoji'));

  // Emotion percentages must include Neutral and sum to 100%
  assert.ok(res.emotions.some((e) => e.key === 'neutral'));
  assert.equal(sumPercentages(res.emotions), 100);

  // Breakdown split into 4 categories must sum to 100%
  assert.equal(
    res.breakdown.positive +
      res.breakdown.neutral +
      res.breakdown.mixed +
      res.breakdown.negative,
    100
  );
  assert.ok(res.breakdown.mixed > 0);

  const battery = res.aspects.find((a) => a.aspect === 'Battery');
  const screen = res.aspects.find((a) => a.aspect === 'Screen');
  assert.ok(battery, 'Battery aspect should be detected');
  assert.ok(screen, 'Screen aspect should be detected');
  assert.equal(battery.sentiment, 'Negative');
  assert.equal(screen.sentiment, 'Positive');

  assert.ok(res.drivingCues.some((c) => c.display === 'great' && c.contribution > 0));
  assert.ok(res.drivingCues.some((c) => c.display === 'terrible' && c.contribution < 0));
  assert.ok(res.drivingCues.some((c) => c.display === '😒' && c.contribution < 0));
});

test('labels mixed positive-dominant aspects as Mixed, leaning positive', () => {
  const res = analyzeText(
    'Amazing camera and great screen, though delivery was slow',
    'Instagram'
  );
  assert.equal(res.overallSentiment, 'Mixed');
  assert.equal(res.overallSentimentLabel, 'Mixed, leaning positive');
  assert.ok(res.score > 0);
  assert.equal(sumPercentages(res.emotions), 100);
});

test('handles negation with ¬ marker and flips aspect polarity without false neutral summary', () => {
  const res = analyzeText('The camera is not good, honestly disappointing.', 'Instagram');
  assert.equal(res.overallSentiment, 'Negative');
  assert.equal(res.hasNegation, true);
  assert.ok(!res.emotionSummary.includes('no emotion words or emojis'));
  assert.equal(sumPercentages(res.emotions), 100);
  assert.ok(
    res.drivingCues.some((c) => c.display === '¬good' && c.negated && c.contribution < 0),
    'Should mark negated good as ¬good'
  );
  const camera = res.aspects.find((a) => a.aspect === 'Camera');
  assert.ok(camera, 'Camera aspect should be detected');
  assert.equal(camera.sentiment, 'Negative');
});

test('detects anger and customer service aspect accurately', () => {
  const res = analyzeText("Worst customer service ever. I'm so angry, never again!", 'X');
  assert.equal(res.overallSentiment, 'Negative');
  assert.equal(res.dominantEmotion, 'Anger');
  assert.equal(sumPercentages(res.emotions), 100);
  const cs = res.aspects.find((a) => a.aspect === 'Customer Service');
  assert.ok(cs, 'Customer Service aspect should be detected');
  assert.equal(cs.sentiment, 'Negative');
});

test('detects sadness on crying + missing grandma without inverting crying', () => {
  const res = analyzeText("Can't stop crying, I miss my grandma so much 😢", 'Threads');
  assert.equal(res.overallSentiment, 'Negative');
  assert.equal(res.dominantEmotion, 'Sadness');
  assert.ok(res.emotionCues.includes("'crying'"));
  assert.ok(res.emotionCues.includes('a crying emoji'));
  assert.equal(sumPercentages(res.emotions), 100);
});

test('detects joy and surprise on winning tickets and normalizes with Neutral to 100%', () => {
  const res = analyzeText('OMG I just won the tickets!!! 🎉', 'TikTok');
  assert.equal(res.overallSentiment, 'Positive');
  assert.equal(sumPercentages(res.emotions), 100);
  const joy = res.emotions.find((e) => e.key === 'joy')?.percentage ?? 0;
  const surprise = res.emotions.find((e) => e.key === 'surprise')?.percentage ?? 0;
  assert.ok(joy >= 25, `Expected high joy, got ${joy}`);
  assert.ok(surprise >= 20, `Expected high surprise, got ${surprise}`);
});

test('handles neutral factual statement cleanly with 100% Neutral emotion dominance', () => {
  const res = analyzeText('The store opens at 9am tomorrow.', 'X');
  assert.equal(res.overallSentiment, 'Neutral');
  assert.equal(res.overallSentimentLabel, 'Neutral');
  assert.equal(res.score, 0);
  assert.equal(sumPercentages(res.emotions), 100);
  const neutralEmo = res.emotions.find((e) => e.key === 'neutral')?.percentage ?? 0;
  assert.equal(neutralEmo, 100);
  const store = res.aspects.find((a) => a.aspect === 'Store & Hours');
  assert.ok(store);
  assert.equal(store.sentiment, 'Neutral');
});

test('aggregates aspect-based sentiments, splits Neutral/Mixed, normalizes emotions to 100%, and tie-breaks topRepeatedAspect', () => {
  // 1. Seeded entries each have 1 mention per aspect -> topRepeatedAspect must be null
  const seeded = createSeededTrackerEntries();
  const seededAgg = aggregateCollection(seeded.map((s) => s.result));
  assert.equal(seededAgg.topRepeatedAspect, null);
  assert.equal(sumPercentages(seededAgg.emotions), 100);

  // 2. Tie on mentions (2 each for Screen and Battery) -> picks stronger |avgScore|
  const thread = analyzeCommentThread(
    [
      'Screen is nice.',
      'Screen looks decent.',
      'Battery is terrible and completely awful 😒',
      'Battery is worst ever, drains horribly 😡',
    ].join('\n'),
    'Reddit'
  );
  const agg = aggregateCollection(thread);
  assert.equal(agg.total, 4);
  assert.equal(
    agg.percentages.positive +
      agg.percentages.neutral +
      agg.percentages.mixed +
      agg.percentages.negative,
    100
  );
  assert.equal(sumPercentages(agg.emotions), 100);
  assert.ok(agg.emotions.some((e) => e.key === 'neutral'));
  assert.equal(agg.topRepeatedAspect?.aspect, 'Battery');
  assert.equal(agg.topRepeatedAspect?.mentions, 2);
});

test('scopes prepositional phrases cleanly so Battery terrible after update does not mark Software negative', () => {
  const res = analyzeText(
    'Battery life is terrible after the update, drains way too fast 😒',
    'Reddit'
  );
  const battery = res.aspects.find((a) => a.aspect === 'Battery');
  const software = res.aspects.find((a) => a.aspect === 'Software');
  assert.ok(battery);
  assert.equal(battery.sentiment, 'Negative');
  if (software) {
    assert.equal(software.sentiment, 'Neutral');
  }

  const charging = analyzeText('Charging speed is slow.', 'Reddit');
  assert.equal(charging.aspects.length, 1);
  assert.equal(charging.aspects[0].aspect, 'Battery');
  assert.equal(charging.aspects[0].sentiment, 'Negative');
});

test('formats dates and signed numbers strictly in English format including midnight as 00:xx', () => {
  const dateText = formatEnglishDateTime('2026-12-01T09:28:00Z');
  assert.match(dateText, /^\d{1,2}\s[A-Z][a-z]{2}\s2026,\s\d{2}:\d{2}$/);
  // Local midnight must use 00:xx, never 24:xx
  const localMidnight = new Date(2026, 11, 2, 0, 15, 0).toISOString();
  const midnightFormatted = formatEnglishDateTime(localMidnight);
  assert.ok(
    midnightFormatted.endsWith('00:15'),
    `Expected midnight formatted with 00:15, got ${midnightFormatted}`
  );
  assert.equal(formatSignedDecimal(0.5, 2), '+0.50');
  assert.equal(formatSignedDecimal(-0.52, 2), '-0.52');
  assert.equal(formatSignedDecimal(0, 2), '0.00');
});

test('preserves coordinated trailing adjectives, handles kind of/sort of without dampening kind, and splits hyphens', () => {
  const brightCrisp = analyzeText('The screen is bright and crisp', 'X', 'Electronics');
  const screen = brightCrisp.aspects.find((a) => a.aspect === 'Screen');
  assert.ok(screen);
  assert.equal(screen.sentiment, 'Positive');
  assert.ok(screen.evidence.includes('bright'));
  assert.ok(screen.evidence.includes('crisp'));

  const slowTerrible = analyzeText('The battery is slow and terrible', 'X', 'Electronics');
  const battery = slowTerrible.aspects.find((a) => a.aspect === 'Battery');
  assert.ok(battery);
  assert.equal(battery.sentiment, 'Negative');
  assert.ok(battery.evidence.includes('slow'));
  assert.ok(battery.evidence.includes('terrible'));

  const kindHelpful = analyzeText('Customer support was kind and helpful', 'X', 'Services');
  const kindOfSlow = analyzeText('The response was kind of slow', 'X', 'Services');
  const helpfulCue = kindHelpful.drivingCues.find((c) => c.display === 'helpful');
  assert.ok(helpfulCue && helpfulCue.intensified === false);
  const slowCue = kindOfSlow.drivingCues.find((c) => c.display === 'slow');
  assert.ok(slowCue && slowCue.intensified === true && Math.abs(slowCue.contribution) < 1.6);

  const hyphenated = analyzeText('Performance is super-fast!', 'X', 'Electronics');
  const perf = hyphenated.aspects.find((a) => a.aspect === 'Performance');
  assert.ok(perf && perf.sentiment === 'Positive');
  assert.ok(hyphenated.drivingCues.some((c) => c.display === 'fast' && c.intensified));
});
