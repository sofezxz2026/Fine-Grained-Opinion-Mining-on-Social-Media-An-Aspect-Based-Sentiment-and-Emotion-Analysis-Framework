export interface TextBlobAssessment {
  words: string[];
  polarity: number;
  subjectivity: number;
}

export interface TextBlobResult {
  polarity: number; // -1.0 to +1.0
  subjectivity: number; // 0.0 to 1.0
  sentiment: 'Positive' | 'Neutral' | 'Negative';
  subjectivityLabel: 'Objective' | 'Balanced' | 'Subjective';
  assessments: TextBlobAssessment[];
}

interface PatternLexEntry {
  polarity: number;
  subjectivity: number;
  intensity?: number;
}

// Pattern en-sentiment lexicon subset covering social media evaluative & emotional vocabulary
const PATTERN_LEXICON: Record<string, PatternLexEntry> = {
  // Modifiers / intensifiers
  very: { polarity: 0.2, subjectivity: 0.3, intensity: 1.3 },
  really: { polarity: 0.2, subjectivity: 0.2, intensity: 1.3 },
  extremely: { polarity: 0.0, subjectivity: 0.5, intensity: 1.5 },
  absolutely: { polarity: 0.2, subjectivity: 0.9, intensity: 1.4 },
  completely: { polarity: 0.1, subjectivity: 0.4, intensity: 1.35 },
  totally: { polarity: 0.0, subjectivity: 0.75, intensity: 1.3 },
  super: { polarity: 0.33, subjectivity: 0.67, intensity: 1.35 },
  incredibly: { polarity: 0.9, subjectivity: 0.9, intensity: 1.4 },
  so: { polarity: 0.0, subjectivity: 0.2, intensity: 1.25 },
  too: { polarity: 0.0, subjectivity: 0.3, intensity: 1.2 },
  slightly: { polarity: -0.17, subjectivity: 0.17, intensity: 0.6 },
  barely: { polarity: 0.05, subjectivity: 0.1, intensity: 0.5 },

  // Positive
  amazing: { polarity: 0.6, subjectivity: 0.9 },
  awesome: { polarity: 1.0, subjectivity: 1.0 },
  fantastic: { polarity: 0.4, subjectivity: 0.9 },
  incredible: { polarity: 0.9, subjectivity: 0.9 },
  excellent: { polarity: 1.0, subjectivity: 1.0 },
  outstanding: { polarity: 0.5, subjectivity: 0.87 },
  brilliant: { polarity: 0.9, subjectivity: 1.0 },
  superb: { polarity: 1.0, subjectivity: 1.0 },
  wonderful: { polarity: 1.0, subjectivity: 1.0 },
  perfect: { polarity: 1.0, subjectivity: 1.0 },
  great: { polarity: 0.8, subjectivity: 0.75 },
  good: { polarity: 0.7, subjectivity: 0.6 },
  nice: { polarity: 0.6, subjectivity: 1.0 },
  love: { polarity: 0.5, subjectivity: 0.6 },
  loved: { polarity: 0.7, subjectivity: 0.8 },
  happy: { polarity: 0.8, subjectivity: 1.0 },
  glad: { polarity: 0.5, subjectivity: 1.0 },
  excited: { polarity: 0.375, subjectivity: 0.75 },
  delighted: { polarity: 0.7, subjectivity: 0.7 },
  thrilled: { polarity: 0.6, subjectivity: 0.7 },
  best: { polarity: 1.0, subjectivity: 0.3 },
  better: { polarity: 0.5, subjectivity: 0.5 },
  fast: { polarity: 0.2, subjectivity: 0.6 },
  quick: { polarity: 0.33, subjectivity: 0.5 },
  smooth: { polarity: 0.4, subjectivity: 0.5 },
  clean: { polarity: 0.37, subjectivity: 0.7 },
  crisp: { polarity: 0.35, subjectivity: 0.55 },
  bright: { polarity: 0.7, subjectivity: 0.8 },
  sturdy: { polarity: 0.4, subjectivity: 0.55 },
  reliable: { polarity: 0.5, subjectivity: 0.6 },
  comfortable: { polarity: 0.4, subjectivity: 0.8 },
  helpful: { polarity: 0.45, subjectivity: 0.6 },
  friendly: { polarity: 0.375, subjectivity: 0.5 },
  delicious: { polarity: 1.0, subjectivity: 1.0 },
  tasty: { polarity: 0.7, subjectivity: 0.85 },
  fresh: { polarity: 0.3, subjectivity: 0.5 },
  impressed: { polarity: 1.0, subjectivity: 1.0 },
  impressive: { polarity: 1.0, subjectivity: 1.0 },
  recommend: { polarity: 0.5, subjectivity: 0.6 },
  enjoyed: { polarity: 0.5, subjectivity: 0.7 },
  enjoy: { polarity: 0.4, subjectivity: 0.5 },
  fun: { polarity: 0.3, subjectivity: 0.2 },
  beautiful: { polarity: 0.85, subjectivity: 1.0 },
  favorite: { polarity: 0.5, subjectivity: 1.0 },
  won: { polarity: 0.7, subjectivity: 0.6 },
  wow: { polarity: 0.1, subjectivity: 1.0 },

  // Negative
  terrible: { polarity: -1.0, subjectivity: 1.0 },
  horrible: { polarity: -1.0, subjectivity: 1.0 },
  awful: { polarity: -1.0, subjectivity: 1.0 },
  atrocious: { polarity: -1.0, subjectivity: 1.0 },
  worst: { polarity: -1.0, subjectivity: 1.0 },
  pathetic: { polarity: -1.0, subjectivity: 1.0 },
  unacceptable: { polarity: -0.8, subjectivity: 0.9 },
  useless: { polarity: -0.5, subjectivity: 0.2 },
  garbage: { polarity: -0.85, subjectivity: 0.9 },
  trash: { polarity: -0.8, subjectivity: 0.9 },
  hate: { polarity: -0.8, subjectivity: 0.9 },
  hated: { polarity: -0.9, subjectivity: 0.7 },
  angry: { polarity: -0.5, subjectivity: 1.0 },
  furious: { polarity: -0.9, subjectivity: 1.0 },
  annoying: { polarity: -0.8, subjectivity: 0.9 },
  annoyed: { polarity: -0.6, subjectivity: 0.8 },
  frustrated: { polarity: -0.7, subjectivity: 0.7 },
  frustrating: { polarity: -0.7, subjectivity: 0.9 },
  rude: { polarity: -0.3, subjectivity: 0.6 },
  disgusting: { polarity: -1.0, subjectivity: 1.0 },
  disgusted: { polarity: -1.0, subjectivity: 1.0 },
  gross: { polarity: -0.4, subjectivity: 0.5 },
  sad: { polarity: -0.5, subjectivity: 1.0 },
  crying: { polarity: -0.4, subjectivity: 0.6 },
  heartbroken: { polarity: -0.85, subjectivity: 1.0 },
  disappointed: { polarity: -0.75, subjectivity: 0.75 },
  disappointing: { polarity: -0.6, subjectivity: 0.7 },
  scared: { polarity: -0.5, subjectivity: 0.8 },
  afraid: { polarity: -0.6, subjectivity: 0.9 },
  bad: { polarity: -0.7, subjectivity: 0.67 },
  poor: { polarity: -0.4, subjectivity: 0.6 },
  weak: { polarity: -0.375, subjectivity: 0.625 },
  slow: { polarity: -0.3, subjectivity: 0.4 },
  sluggish: { polarity: -0.4, subjectivity: 0.6 },
  laggy: { polarity: -0.5, subjectivity: 0.65 },
  buggy: { polarity: -0.5, subjectivity: 0.7 },
  broken: { polarity: -0.4, subjectivity: 0.4 },
  overpriced: { polarity: -0.5, subjectivity: 0.75 },
  expensive: { polarity: -0.5, subjectivity: 0.7 },
  cheap: { polarity: 0.4, subjectivity: 0.7 },
  blurry: { polarity: -0.4, subjectivity: 0.5 },
  late: { polarity: -0.3, subjectivity: 0.6 },
  delayed: { polarity: -0.35, subjectivity: 0.5 },
  stale: { polarity: -0.5, subjectivity: 0.5 },
  unhelpful: { polarity: -0.6, subjectivity: 0.7 },
  clunky: { polarity: -0.45, subjectivity: 0.65 },
  confusing: { polarity: -0.3, subjectivity: 0.4 },
  mediocre: { polarity: -0.5, subjectivity: 1.0 },
  boring: { polarity: -1.0, subjectivity: 1.0 },
  miss: { polarity: -0.35, subjectivity: 0.5 },
};

const NEGATION_WORDS = new Set([
  'not',
  'no',
  'never',
  'neither',
  'nor',
  "don't",
  "doesn't",
  "didn't",
  "can't",
  'cannot',
  "couldn't",
  "won't",
  "wouldn't",
  "isn't",
  "aren't",
  "wasn't",
  "weren't",
  "haven't",
  "hasn't",
  "shouldn't",
]);

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function analyzeWithTextBlob(text: string): TextBlobResult {
  const words = text
    .toLowerCase()
    .replace(/’/g, "'")
    .match(/[a-z0-9']+/g) ?? [];

  const assessments: TextBlobAssessment[] = [];
  let polaritySum = 0;
  let subjectivitySum = 0;
  let count = 0;

  let i = 0;
  while (i < words.length) {
    const w = words[i];

    // Check negation + word or negation + modifier + word
    if (NEGATION_WORDS.has(w) && i + 1 < words.length) {
      const next = words[i + 1];
      const nextEntry = PATTERN_LEXICON[next];
      if (nextEntry && !nextEntry.intensity) {
        // TextBlob PatternAnalyzer flips polarity by * -0.5
        const pol = round3(nextEntry.polarity * -0.5);
        const subj = round3(nextEntry.subjectivity);
        assessments.push({ words: [w, next], polarity: pol, subjectivity: subj });
        polaritySum += pol;
        subjectivitySum += subj;
        count += 1;
        i += 2;
        continue;
      }
      if (nextEntry && nextEntry.intensity && i + 2 < words.length) {
        const third = words[i + 2];
        const thirdEntry = PATTERN_LEXICON[third];
        if (thirdEntry && !thirdEntry.intensity) {
          const pol = round3(
            Math.max(-1, Math.min(1, thirdEntry.polarity * nextEntry.intensity * -0.5))
          );
          const subj = round3(
            Math.max(0, Math.min(1, thirdEntry.subjectivity * nextEntry.intensity))
          );
          assessments.push({ words: [w, next, third], polarity: pol, subjectivity: subj });
          polaritySum += pol;
          subjectivitySum += subj;
          count += 1;
          i += 3;
          continue;
        }
      }
    }

    const entry = PATTERN_LEXICON[w];
    if (entry) {
      // Check if this is an intensifier preceding a sentiment word
      if (entry.intensity && i + 1 < words.length) {
        const nextWord = words[i + 1];
        const nextEntry = PATTERN_LEXICON[nextWord];
        if (nextEntry) {
          const pol = round3(
            Math.max(-1, Math.min(1, nextEntry.polarity * entry.intensity))
          );
          const subj = round3(
            Math.max(0, Math.min(1, nextEntry.subjectivity * entry.intensity))
          );
          assessments.push({
            words: [w, nextWord],
            polarity: pol,
            subjectivity: subj,
          });
          polaritySum += pol;
          subjectivitySum += subj;
          count += 1;
          i += 2;
          continue;
        }
      }

      if (!entry.intensity) {
        assessments.push({
          words: [w],
          polarity: round3(entry.polarity),
          subjectivity: round3(entry.subjectivity),
        });
        polaritySum += entry.polarity;
        subjectivitySum += entry.subjectivity;
        count += 1;
      }
    }

    i += 1;
  }

  let polarity = count > 0 ? polaritySum / count : 0;
  let subjectivity = count > 0 ? subjectivitySum / count : 0;

  // TextBlob exclamation boost: each '!' multiplies polarity by 1.25 (capped at 1.0)
  const exclCount = (text.match(/!/g) ?? []).length;
  if (exclCount > 0 && polarity !== 0) {
    const boost = Math.min(1.5, Math.pow(1.15, Math.min(exclCount, 3)));
    polarity = Math.max(-1, Math.min(1, polarity * boost));
  }

  polarity = round3(polarity);
  subjectivity = round3(Math.max(0, Math.min(1, subjectivity)));

  const sentiment: TextBlobResult['sentiment'] =
    polarity > 0.08 ? 'Positive' : polarity < -0.08 ? 'Negative' : 'Neutral';

  const subjectivityLabel: TextBlobResult['subjectivityLabel'] =
    subjectivity >= 0.6
      ? 'Subjective'
      : subjectivity <= 0.3
        ? 'Objective'
        : 'Balanced';

  return {
    polarity,
    subjectivity,
    sentiment,
    subjectivityLabel,
    assessments,
  };
}
