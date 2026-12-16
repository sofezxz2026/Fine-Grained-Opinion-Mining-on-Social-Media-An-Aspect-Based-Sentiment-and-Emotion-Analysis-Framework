import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWithNltk } from './nltkAnalyzer';
import { analyzeWithTextBlob } from './textblobAnalyzer';
import { explainWithLime } from './limeExplainer';

test('NLTK VADER + POS tagger scores mixed review and extracts noun aspects', () => {
  const res = analyzeWithNltk('Great screen but the battery life is terrible 😒');
  assert.equal(res.sentiment, 'Negative');
  assert.ok(res.vader.compound < 0, `Expected negative compound, got ${res.vader.compound}`);
  assert.ok(res.nounPhrases.includes('screen'));
  assert.ok(res.nounPhrases.some((np) => np.includes('battery')));
});

test('TextBlob PatternAnalyzer computes polarity, subjectivity, and negation', () => {
  const pos = analyzeWithTextBlob('The camera is amazing and delivery was super fast!');
  assert.equal(pos.sentiment, 'Positive');
  assert.ok(pos.polarity > 0.3);
  assert.ok(pos.subjectivity > 0.5);

  const neg = analyzeWithTextBlob('The camera is not good');
  assert.equal(neg.sentiment, 'Negative');
  assert.ok(neg.polarity < 0);
  assert.equal(neg.assessments[0]?.words.join(' '), 'not good');
});

test('LIME explainer attributes positive weight to great and negative weight to terrible', async () => {
  const text = 'Great screen but terrible battery';
  const lime = await explainWithLime(
    text,
    'nltk',
    async (samples) =>
      samples.map((s) => analyzeWithNltk(s).vader.compound),
    { numSamples: 48 }
  );

  assert.ok(lime.numSamples >= 20);
  assert.ok(lime.localR2 > 0.5, `Expected strong local fidelity, got ${lime.localR2}`);

  const greatW = lime.weights.find((w) => w.token.toLowerCase() === 'great');
  const terribleW = lime.weights.find((w) => w.token.toLowerCase() === 'terrible');
  assert.ok(greatW && greatW.weight > 0, `Expected positive LIME weight for great, got ${greatW?.weight}`);
  assert.ok(terribleW && terribleW.weight < 0, `Expected negative LIME weight for terrible, got ${terribleW?.weight}`);
});

test('TextBlob scores negated intensifier phrases negatively and NLTK extracts capitalized aspects cleanly', () => {
  const negInt = analyzeWithTextBlob('The camera is not very good');
  assert.equal(negInt.sentiment, 'Negative');
  assert.ok(negInt.polarity < 0, `Expected negative polarity, got ${negInt.polarity}`);
  assert.equal(negInt.assessments[0]?.words.join(' '), 'not very good');

  const nltkCap = analyzeWithNltk("Battery isn't good and I won't buy it");
  assert.ok(
    nltkCap.nounPhrases.includes('battery'),
    `Expected capitalized 'battery' in nounPhrases, got ${JSON.stringify(nltkCap.nounPhrases)}`
  );
  assert.equal(nltkCap.nounPhrases.includes('isn'), false);
  assert.equal(nltkCap.nounPhrases.includes('won'), false);
});

test('LIME strips URLs and bounds features on long descriptions', async () => {
  const longText =
    'Great camera! Check https://www.youtube.com/watch?v=m4sSThxGQL4 ' +
    Array.from({ length: 45 }, (_, i) => `word${i}`).join(' ');
  const lime = await explainWithLime(
    longText,
    'transformer',
    async (samples) => samples.map((s) => (s.includes('Great') ? 0.8 : 0)),
    { numSamples: 48 }
  );
  assert.ok(lime.weights.length <= 32);
  assert.equal(
    lime.weights.some((w) => w.token.includes('youtube') || w.token === 'https'),
    false
  );
});
