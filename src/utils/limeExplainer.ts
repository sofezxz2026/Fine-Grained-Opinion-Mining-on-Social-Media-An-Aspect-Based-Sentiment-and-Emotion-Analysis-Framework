export interface LimeFeatureWeight {
  token: string;
  weight: number;
  direction: 'positive' | 'negative' | 'neutral';
  occurrences: number;
}

export interface LimeExplanation {
  targetModel: 'transformer' | 'nltk' | 'textblob' | 'absa';
  numSamples: number;
  baseScore: number; // [-1, 1] predicted score of original text
  intercept: number;
  localR2: number; // goodness of fit [0, 1] of local linear surrogate
  weights: LimeFeatureWeight[];
  durationMs: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tokenizePreservingOrder(text: string): string[] {
  // Remove URLs before tokenizing so long imported video descriptions stay focused on language tokens
  const cleaned = text.replace(/https?:\/\/\S+|www\.\S+/gi, ' ');
  const matches = cleaned.match(/[A-Za-z0-9'’-]+|[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu);
  return matches ?? [];
}

function cosineDistanceFromAllOnes(mask: number[]): number {
  const ones = mask.reduce((acc, v) => acc + v, 0);
  if (ones === 0 || mask.length === 0) return 1;
  const cosineSim = ones / Math.sqrt(ones * mask.length);
  return 1 - cosineSim;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, idx) => [...row, b[idx]]);

  for (let col = 0; col < n; col += 1) {
    // Partial pivoting
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row += 1) {
      const v = Math.abs(M[row][col]);
      if (v > maxVal) {
        maxVal = v;
        maxRow = row;
      }
    }
    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-10) {
      continue;
    }

    for (let row = col + 1; row < n; row += 1) {
      const factor = M[row][col] / pivot;
      for (let j = col; j <= n; j += 1) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j += 1) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) < 1e-10 ? 0 : sum / M[i][i];
  }
  return x;
}

export async function explainWithLime(
  text: string,
  targetModel: LimeExplanation['targetModel'],
  predictBatchScores: (samples: string[]) => Promise<number[]>,
  options?: { numSamples?: number; kernelWidth?: number; ridgeAlpha?: number }
): Promise<LimeExplanation> {
  const t0 = Date.now();
  const maxFeatures = targetModel === 'transformer' ? 32 : 48;
  const tokens = tokenizePreservingOrder(text);

  if (tokens.length === 0) {
    return {
      targetModel,
      numSamples: 0,
      baseScore: 0,
      intercept: 0,
      localR2: 1,
      weights: [],
      durationMs: 0,
    };
  }

  // Unique interpretable features (preserving first-seen order, case-insensitive for words)
  // Tokens beyond maxFeatures stay always-present (-1) so surrogate fitting stays fast and stable
  const uniqueFeatures: string[] = [];
  const tokenToFeatureIdx: number[] = [];
  const featureOccurrences = new Map<string, number>();
  const featureIndexMap = new Map<string, number>();

  for (const tok of tokens) {
    const key = /^[A-Za-z0-9'’-]+$/.test(tok) ? tok.toLowerCase() : tok;
    let idx = featureIndexMap.get(key);
    if (idx === undefined) {
      if (uniqueFeatures.length < maxFeatures) {
        idx = uniqueFeatures.length;
        uniqueFeatures.push(tok);
        featureIndexMap.set(key, idx);
      } else {
        idx = -1;
      }
    }
    tokenToFeatureIdx.push(idx);
    if (idx >= 0) {
      featureOccurrences.set(key, (featureOccurrences.get(key) ?? 0) + 1);
    }
  }

  const d = uniqueFeatures.length;
  const numSamples = Math.max(
    d + 16,
    Math.min(options?.numSamples ?? 64, targetModel === 'transformer' ? 56 : 120)
  );
  const kernelWidth = options?.kernelWidth ?? 0.25;
  const ridgeAlpha = options?.ridgeAlpha ?? 0.35;

  // Deterministic seed based on input text so repeated runs are stable
  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const rng = mulberry32(seed);

  const masks: number[][] = [];
  // Sample 0: original intact text (all 1s)
  masks.push(new Array<number>(d).fill(1));

  // Leave-one-out masks for every feature (up to first 24 features) guarantees every word is directly tested
  for (let f = 0; f < Math.min(d, 24); f += 1) {
    const m = new Array<number>(d).fill(1);
    m[f] = 0;
    masks.push(m);
  }

  // Random perturbation subsets
  while (masks.length < numSamples) {
    const keepRatio = 0.25 + rng() * 0.65;
    const m = new Array<number>(d).fill(0);
    let kept = 0;
    for (let f = 0; f < d; f += 1) {
      if (rng() < keepRatio) {
        m[f] = 1;
        kept += 1;
      }
    }
    if (kept === 0 && d > 0) {
      m[Math.floor(rng() * d)] = 1;
    }
    masks.push(m);
  }

  // Reconstruct perturbed texts
  const perturbedTexts = masks.map((mask) => {
    const keptTokens: string[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const fIdx = tokenToFeatureIdx[i];
      if (fIdx === -1 || mask[fIdx] === 1) {
        keptTokens.push(tokens[i]);
      }
    }
    return keptTokens.join(' ');
  });

  // Query black-box classifier in a single batch
  const scores = await predictBatchScores(perturbedTexts);
  const baseScore = scores[0] ?? 0;

  // Exponential kernel weights pi_x(z) = exp(-D^2 / sigma^2)
  const sampleWeights = masks.map((mask, idx) => {
    if (idx === 0) return 1.0;
    const dist = cosineDistanceFromAllOnes(mask);
    return Math.exp(-(dist * dist) / (kernelWidth * kernelWidth));
  });

  // Fit weighted ridge regression: column 0 is intercept, columns 1..d are features
  const cols = d + 1;
  const XtWX = Array.from({ length: cols }, () => new Array<number>(cols).fill(0));
  const XtWy = new Array<number>(cols).fill(0);

  for (let i = 0; i < masks.length; i += 1) {
    const w = sampleWeights[i];
    const y = scores[i] ?? 0;
    const row = [1, ...masks[i]];

    for (let c1 = 0; c1 < cols; c1 += 1) {
      const v1 = row[c1];
      if (v1 === 0) continue;
      XtWy[c1] += w * v1 * y;
      for (let c2 = 0; c2 < cols; c2 += 1) {
        const v2 = row[c2];
        if (v2 === 0) continue;
        XtWX[c1][c2] += w * v1 * v2;
      }
    }
  }

  // Regularize feature weights (not intercept)
  for (let c = 1; c < cols; c += 1) {
    XtWX[c][c] += ridgeAlpha;
  }

  const beta = solveLinearSystem(XtWX, XtWy);
  const intercept = Math.round((beta[0] ?? 0) * 1000) / 1000;

  // Compute weighted local R^2
  let meanY = 0;
  let weightSum = 0;
  for (let i = 0; i < scores.length; i += 1) {
    meanY += sampleWeights[i] * scores[i];
    weightSum += sampleWeights[i];
  }
  meanY = weightSum > 0 ? meanY / weightSum : 0;

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < masks.length; i += 1) {
    const w = sampleWeights[i];
    let pred = beta[0];
    for (let f = 0; f < d; f += 1) {
      pred += beta[f + 1] * masks[i][f];
    }
    ssRes += w * Math.pow(scores[i] - pred, 2);
    ssTot += w * Math.pow(scores[i] - meanY, 2);
  }
  const rawR2 = ssTot < 1e-8 ? 1 : 1 - ssRes / ssTot;
  const localR2 = Math.round(Math.max(0, Math.min(1, rawR2)) * 100) / 100;

  const weights: LimeFeatureWeight[] = uniqueFeatures
    .map((token, f) => {
      const rawWeight = beta[f + 1] ?? 0;
      const weight = Math.round(rawWeight * 1000) / 1000;
      const key = /^[A-Za-z0-9'’-]+$/.test(token) ? token.toLowerCase() : token;
      const direction: LimeFeatureWeight['direction'] =
        weight > 0.015 ? 'positive' : weight < -0.015 ? 'negative' : 'neutral';
      return {
        token,
        weight,
        direction,
        occurrences: featureOccurrences.get(key) ?? 1,
      };
    })
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

  return {
    targetModel,
    numSamples: masks.length,
    baseScore: Math.round(baseScore * 1000) / 1000,
    intercept,
    localR2,
    weights,
    durationMs: Date.now() - t0,
  };
}
