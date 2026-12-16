import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSingleAnalysisCsv,
  buildSingleAnalysisPdfBytes,
  buildTrackerHistoryCsv,
  buildTrackerHistoryPdfBytes,
} from './exporters.ts';
import { analyzeText } from './sentimentEngine.ts';
import {
  EXAMPLE_POSTS,
  aggregateCollection,
  buildDailyTrends,
  create30DayDemoEntries,
  createSeededTrackerEntries,
} from './threadAnalyzer.ts';

test('includes 5 domain-diverse clickable examples', () => {
  assert.equal(EXAMPLE_POSTS.length, 5);
  const domains = new Set(EXAMPLE_POSTS.map((e) => e.domain));
  assert.ok(domains.has('Electronics'));
  assert.ok(domains.has('Restaurants'));
  assert.ok(domains.has('Services'));
  assert.ok(domains.has('Beauty'));
  assert.ok(domains.has('General'));
});

test('extracts domain-specific aspects and returns empty aspects for unmatched domain', () => {
  const rest = analyzeText(
    'The pasta was delicious and our waiter was friendly, but the wait time was slow!',
    'Instagram',
    'Restaurants'
  );
  const restAspects = rest.aspects.map((a) => a.aspect);
  assert.ok(restAspects.includes('Food'));
  assert.ok(restAspects.includes('Service'));
  assert.ok(restAspects.includes('Wait Time'));

  const beauty = analyzeText(
    'Lightweight texture with a gentle scent, though the dropper leaks 😞',
    'TikTok',
    'Beauty'
  );
  const beautyAspects = beauty.aspects.map((a) => a.aspect);
  assert.ok(beautyAspects.includes('Texture & Formula'));
  assert.ok(beautyAspects.includes('Scent'));
  assert.ok(beautyAspects.includes('Packaging'));

  const electronicsMismatch = analyzeText(
    'The pasta was delicious and the ambience was cozy!',
    'X',
    'Electronics'
  );
  assert.equal(electronicsMismatch.aspects.length, 0);
});

test('records exact character offsets on DrivingCue for inline sentence highlighting', () => {
  const text = 'Great screen but the battery life is terrible 😒';
  const res = analyzeText(text, 'X', 'Electronics');
  assert.ok(res.drivingCues.length >= 3);
  for (const cue of res.drivingCues) {
    assert.equal(text.slice(cue.startChar, cue.endChar), cue.token);
  }
});

test('creates 30 days of demo data and aggregates daily trends across 7d, 30d, and all ranges', () => {
  const refDate = new Date('2026-12-02T14:00:00Z');
  const demo = create30DayDemoEntries(refDate);
  assert.ok(demo.length >= 30);
  assert.ok(demo.every((e) => e.isDemo === true));

  const trends30 = buildDailyTrends(demo, '30d', refDate.getTime());
  assert.equal(trends30.days.length, 30);
  for (const day of trends30.days) {
    const emoSum = day.emotions.reduce((acc, e) => acc + e.percentage, 0);
    assert.equal(emoSum, 100);
    assert.ok(day.avgScore >= -1 && day.avgScore <= 1);
  }

  const trends7 = buildDailyTrends(demo, '7d', refDate.getTime());
  assert.equal(trends7.days.length, 7);

  // Seeded entries all occur on 28 Nov 2026 (< 2 distinct days)
  const seeded = createSeededTrackerEntries();
  const seededTrends = buildDailyTrends(seeded, 'all', refDate.getTime());
  assert.ok(seededTrends.days.length < 2);
});

test('builds valid CSV and PDF exports for single analysis and tracker history', () => {
  const single = analyzeText('Great screen, "really" crisp! 😍', 'X', 'Electronics');
  const singleCsv = buildSingleAnalysisCsv(single);
  assert.ok(singleCsv.startsWith('\uFEFFSection,Item,Value,Details'));
  assert.ok(singleCsv.includes('""really""'));

  const singlePdf = buildSingleAnalysisPdfBytes(single);
  const singlePdfText = new TextDecoder('latin1').decode(singlePdf);
  assert.ok(singlePdfText.startsWith('%PDF-1.4'));
  assert.ok(singlePdfText.includes('%%EOF'));

  const demo = create30DayDemoEntries(new Date('2026-12-02T14:00:00Z'));
  const trackerCsv = buildTrackerHistoryCsv(demo);
  assert.ok(trackerCsv.includes('Date,Platform,Domain,Demo'));
  assert.ok(trackerCsv.includes(',Yes,'));

  const agg = aggregateCollection(demo.map((d) => d.result));
  const trackerPdf = buildTrackerHistoryPdfBytes(demo, agg);
  const trackerPdfText = new TextDecoder('latin1').decode(trackerPdf);
  assert.ok(trackerPdfText.startsWith('%PDF-1.4'));
  assert.ok(trackerPdfText.includes('/Type /Page'));
  assert.ok(trackerPdfText.includes('%%EOF'));

  const longUrlPost = analyzeText(
    'Watch https://www.youtube.com/watch?v=very_long_spaceless_url_token_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ great screen!',
    'YouTube',
    'Electronics'
  );
  const longPdf = buildSingleAnalysisPdfBytes(longUrlPost);
  const longPdfText = new TextDecoder('latin1').decode(longPdf);
  assert.ok(longPdfText.startsWith('%PDF-1.4'));
  assert.ok(longPdfText.includes('%%EOF'));
  // Long token must be split across lines so no single PDF text op holds the full 125+ char URL
  assert.equal(longPdfText.includes('abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'), false);
});
