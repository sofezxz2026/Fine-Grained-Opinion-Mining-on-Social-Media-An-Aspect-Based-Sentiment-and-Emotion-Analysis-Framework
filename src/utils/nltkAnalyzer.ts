import vader from 'vader-sentiment';
import natural from 'natural';

export interface NltkPosToken {
  token: string;
  tag: string;
  stem: string;
}

export interface NltkResult {
  vader: {
    neg: number;
    neu: number;
    pos: number;
    compound: number;
  };
  sentiment: 'Positive' | 'Neutral' | 'Negative';
  posTags: NltkPosToken[];
  nounPhrases: string[];
}

const wordTokenizer = new natural.WordTokenizer();
const lexicon = new natural.Lexicon('EN', 'N', 'NNP');
const ruleSet = new natural.RuleSet('EN');
const posTagger = new natural.BrillPOSTagger(lexicon, ruleSet);

const CONTRACTION_FRAGMENTS = new Set([
  'isn',
  'aren',
  'wasn',
  'weren',
  'don',
  'doesn',
  'didn',
  'can',
  'couldn',
  'won',
  'wouldn',
  'shouldn',
  'hasn',
  'haven',
  'hadn',
  'mustn',
  'needn',
  't',
  's',
  'm',
  're',
  've',
  'll',
  'd',
  'omg',
  'wow',
]);

function isAspectNounToken(item: NltkPosToken): boolean {
  const lower = item.token.toLowerCase();
  if (CONTRACTION_FRAGMENTS.has(lower) || lower.length <= 1) return false;
  if (item.tag === 'NN' || item.tag === 'NNS') return true;
  if (item.tag === 'NNP' || item.tag === 'NNPS') {
    const lowerTag = posTagger.tag([lower]).taggedWords?.[0]?.tag;
    return lowerTag === 'NN' || lowerTag === 'NNS';
  }
  return false;
}

export function analyzeWithNltk(text: string): NltkResult {
  const scores = vader.SentimentIntensityAnalyzer.polarity_scores(text);
  const sentiment: NltkResult['sentiment'] =
    scores.compound >= 0.05
      ? 'Positive'
      : scores.compound <= -0.05
        ? 'Negative'
        : 'Neutral';

  const rawTokens = wordTokenizer.tokenize(text) ?? [];
  const tagged = posTagger.tag(rawTokens).taggedWords ?? [];

  const posTags: NltkPosToken[] = tagged.map((item) => ({
    token: item.token,
    tag: item.tag,
    stem: natural.PorterStemmer.stem(item.token.toLowerCase()),
  }));

  // Extract noun / compound-noun aspect phrases (NN, NNS, capitalized NN/NNS tagged NNP)
  const nounPhrases: string[] = [];
  let current: string[] = [];
  for (const item of posTags) {
    if (isAspectNounToken(item)) {
      current.push(item.token.toLowerCase());
    } else {
      if (current.length > 0) {
        const phrase = current.join(' ');
        if (!nounPhrases.includes(phrase) && phrase.length > 1) {
          nounPhrases.push(phrase);
        }
        current = [];
      }
    }
  }
  if (current.length > 0) {
    const phrase = current.join(' ');
    if (!nounPhrases.includes(phrase) && phrase.length > 1) {
      nounPhrases.push(phrase);
    }
  }

  return {
    vader: {
      neg: Math.round(scores.neg * 1000) / 1000,
      neu: Math.round(scores.neu * 1000) / 1000,
      pos: Math.round(scores.pos * 1000) / 1000,
      compound: Math.round(scores.compound * 1000) / 1000,
    },
    sentiment,
    posTags,
    nounPhrases,
  };
}
