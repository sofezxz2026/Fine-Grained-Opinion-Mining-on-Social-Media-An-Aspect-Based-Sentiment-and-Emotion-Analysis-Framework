const EN_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatEnglishDateTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  // Normalize any comma/spacing variations to "1 Dec 2026, 09:28"
  return EN_DATE_TIME_FORMATTER.format(d).replace(/\s*,\s*/, ', ');
}

export function formatDecimal(value: number, decimals = 2): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
}

export function formatSignedDecimal(value: number, decimals = 2): string {
  const fixed = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
  if (Number(fixed) === 0) return fixed;
  if (value > 0) return `+${fixed}`;
  if (value < 0) return `-${fixed}`;
  return fixed;
}

export function formatInteger(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function normalizePercentagesTo100(
  weights: number[],
  fallbackIndex = 0
): number[] {
  if (weights.length === 0) return [];
  const clean = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const total = clean.reduce((acc, v) => acc + v, 0);

  if (total <= 0) {
    return clean.map((_, idx) => (idx === fallbackIndex ? 100 : 0));
  }

  const exact = clean.map((w) => (w / total) * 100);
  const floored = exact.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((acc, v) => acc + v, 0);

  const rankedIndices = exact
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < rankedIndices.length && remainder > 0; i += 1) {
    floored[rankedIndices[i].idx] += 1;
    remainder -= 1;
  }

  return floored;
}
