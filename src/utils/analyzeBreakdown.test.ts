import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePostClauses,
  classifyAnalyzeInput,
  isStandaloneSocialUrl,
  splitPostIntoClauses,
} from './analyzeBreakdown.ts';

test('identifies standalone social URLs across X, Instagram, YouTube, and TikTok', () => {
  assert.equal(isStandaloneSocialUrl('https://x.com/jack/status/20'), true);
  assert.equal(isStandaloneSocialUrl('https://www.instagram.com/p/DWm0UOZgVVf/'), true);
  assert.equal(isStandaloneSocialUrl('https://youtu.be/m4sSThxGQL4'), true);
  assert.equal(isStandaloneSocialUrl('https://www.tiktok.com/@tiktok/video/123'), true);

  assert.equal(isStandaloneSocialUrl('https://example.com/article'), false);
  assert.equal(
    isStandaloneSocialUrl('Watch https://www.youtube.com/watch?v=m4sSThxGQL4 great video!'),
    false
  );
  assert.equal(isStandaloneSocialUrl('Great screen but battery is terrible'), false);
});

test('classifies single URL, single post, and multi-line URLs/tweets properly', () => {
  assert.deepEqual(classifyAnalyzeInput('   '), { kind: 'empty' });
  assert.deepEqual(classifyAnalyzeInput('https://x.com/jack/status/20'), {
    kind: 'single-url',
    url: 'https://x.com/jack/status/20',
  });
  assert.deepEqual(classifyAnalyzeInput('Great screen but battery life is terrible 😒'), {
    kind: 'single-post',
    text: 'Great screen but battery life is terrible 😒',
  });

  const multi = classifyAnalyzeInput(
    'https://x.com/jack/status/20\nLove the OLED display on this phone!'
  );
  assert.equal(multi.kind, 'multi-entries');
  if (multi.kind === 'multi-entries') {
    assert.equal(multi.hasUrls, true);
    assert.deepEqual(multi.entries, [
      { kind: 'url', value: 'https://x.com/jack/status/20' },
      { kind: 'text', value: 'Love the OLED display on this phone!' },
    ]);
  }
});

test('splits contrastive post into positive and negative clauses with accurate aspects', () => {
  const clauses = splitPostIntoClauses('Great screen but the battery life is terrible 😒');
  assert.deepEqual(clauses, [
    'Great screen',
    'but the battery life is terrible 😒',
  ]);

  const analyzed = analyzePostClauses(
    'Great screen but the battery life is terrible 😒',
    'X',
    'Electronics'
  );
  assert.equal(analyzed.length, 2);
  assert.equal(analyzed[0].overallSentiment, 'Positive');
  assert.equal(analyzed[0].aspects[0]?.aspect, 'Screen');
  assert.equal(analyzed[1].overallSentiment, 'Negative');
  assert.equal(analyzed[1].aspects[0]?.aspect, 'Battery');
});
