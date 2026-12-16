import { formatEnglishDateTime, formatSignedDecimal } from './formatters.ts';
import type { SentimentAnalysisResult } from './sentimentEngine.ts';
import type { CollectionAggregate, SavedPostEntry } from './threadAnalyzer.ts';

function csvEscape(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSingleAnalysisCsv(result: SentimentAnalysisResult): string {
  const rows: string[] = [];
  rows.push(['Section', 'Item', 'Value', 'Details'].map(csvEscape).join(','));
  rows.push(['Overview', 'Platform', result.platform, ''].map(csvEscape).join(','));
  rows.push(['Overview', 'Domain', result.domain, ''].map(csvEscape).join(','));
  rows.push(['Overview', 'Text', result.text, ''].map(csvEscape).join(','));
  rows.push(
    [
      'Overview',
      'Overall Sentiment',
      result.overallSentimentLabel,
      `Confidence ${result.confidence}%`,
    ]
      .map(csvEscape)
      .join(',')
  );
  rows.push(
    ['Overview', 'Net Score', formatSignedDecimal(result.score, 2), '-1.00 to +1.00']
      .map(csvEscape)
      .join(',')
  );
  rows.push(['Overview', 'Emotion Summary', result.emotionSummary, ''].map(csvEscape).join(','));

  rows.push(
    ['Breakdown', 'Positive', `${result.breakdown.positive}%`, ''].map(csvEscape).join(',')
  );
  rows.push(
    ['Breakdown', 'Neutral', `${result.breakdown.neutral}%`, ''].map(csvEscape).join(',')
  );
  rows.push(['Breakdown', 'Mixed', `${result.breakdown.mixed}%`, ''].map(csvEscape).join(','));
  rows.push(
    ['Breakdown', 'Negative', `${result.breakdown.negative}%`, ''].map(csvEscape).join(',')
  );

  for (const em of result.emotions) {
    rows.push(['Emotion', em.label, `${em.percentage}%`, ''].map(csvEscape).join(','));
  }

  if (result.aspects.length === 0) {
    rows.push(
      ['Aspect', 'General sentiment', result.overallSentiment, 'No domain aspect keywords matched']
        .map(csvEscape)
        .join(',')
    );
  } else {
    for (const asp of result.aspects) {
      rows.push(
        [
          'Aspect',
          asp.aspect,
          `${asp.sentiment} (${formatSignedDecimal(asp.score, 2)})`,
          asp.evidence.join('; '),
        ]
          .map(csvEscape)
          .join(',')
      );
    }
  }

  for (const cue of result.drivingCues) {
    rows.push(
      ['Driving Cue', cue.display, formatSignedDecimal(cue.contribution, 1), cue.negated ? 'Negated' : '']
        .map(csvEscape)
        .join(',')
    );
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function buildTrackerHistoryCsv(entries: SavedPostEntry[]): string {
  const header = [
    'Date',
    'Platform',
    'Domain',
    'Demo',
    'Overall Sentiment',
    'Sentiment Label',
    'Net Score',
    'Confidence (%)',
    'Dominant Emotion',
    'Aspects',
    'Text',
  ];

  const lines = [header.map(csvEscape).join(',')];

  for (const entry of entries) {
    const aspectsSummary =
      entry.result.aspects.length > 0
        ? entry.result.aspects
            .map((a) => `${a.aspect}: ${a.sentiment} (${formatSignedDecimal(a.score, 2)})`)
            .join('; ')
        : 'General sentiment';

    lines.push(
      [
        formatEnglishDateTime(entry.createdAt),
        entry.result.platform,
        entry.result.domain ?? 'General',
        entry.isDemo ? 'Yes' : 'No',
        entry.result.overallSentiment,
        entry.result.overallSentimentLabel,
        formatSignedDecimal(entry.result.score, 2),
        entry.result.confidence,
        entry.result.dominantEmotion ?? 'Mild / Neutral',
        aspectsSummary,
        entry.result.text,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Normalizes text to printable WinAnsi/ASCII characters for standard TypeScript PDF Type1 Helvetica font.
 * Replaces common emojis with readable text tags so PDF output stays clean and legible.
 */
function toPdfSafeText(input: string): string {
  const emojiMap: Record<string, string> = {
    '😍': '[heart-eyes]',
    '🥰': '[smiling-heart]',
    '❤️': '[heart]',
    '❤': '[heart]',
    '💖': '[sparkling-heart]',
    '🎉': '[party]',
    '🥳': '[celebrate]',
    '😊': '[smile]',
    '😄': '[grin]',
    '😁': '[beam]',
    '🙌': '[hands]',
    '👍': '[thumbs-up]',
    '🔥': '[fire]',
    '✨': '[sparkles]',
    '🤩': '[star-struck]',
    '😮': '[surprised]',
    '😲': '[astonished]',
    '🤯': '[mind-blown]',
    '😒': '[unamused]',
    '🙄': '[eye-roll]',
    '😞': '[disappointed]',
    '😔': '[sad]',
    '😢': '[crying]',
    '😭': '[sobbing]',
    '💔': '[broken-heart]',
    '😡': '[angry]',
    '🤬': '[furious]',
    '😠': '[angry]',
    '😤': '[frustrated]',
    '🤢': '[nauseated]',
    '🤮': '[disgusted]',
    '😨': '[fearful]',
    '😰': '[anxious]',
    '😱': '[shocked]',
    '👎': '[thumbs-down]',
    '💩': '[poop]',
    '¬': 'NOT-',
    '—': '-',
    '–': '-',
    '·': '-',
    '“': '"',
    '”': '"',
    '‘': "'",
    '’': "'",
  };

  let out = input;
  for (const [k, v] of Object.entries(emojiMap)) {
    if (out.includes(k)) {
      out = out.split(k).join(` ${v} `);
    }
  }

  return out
    .replace(/\p{Extended_Pictographic}/gu, '[emoji]')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pdfEscape(text: string): string {
  return toPdfSafeText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toPdfSafeText(text);
  if (!clean) return [''];
  const rawWords = clean.split(' ');
  const words: string[] = [];
  for (const raw of rawWords) {
    if (raw.length <= maxChars) {
      words.push(raw);
    } else {
      for (let i = 0; i < raw.length; i += maxChars) {
        words.push(raw.slice(i, i + maxChars));
      }
    }
  }
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface PdfLine {
  text: string;
  bold?: boolean;
  size?: number;
  spaceAfter?: number;
}

/**
 * Builds a valid multi-page PDF 1.4 document using built-in Helvetica / Helvetica-Bold fonts.
 */
export function buildPdfDocument(title: string, lines: PdfLine[]): Uint8Array {
  const PAGE_W = 595;
  const PAGE_H = 842;
  const MARGIN_X = 48;
  const TOP_Y = 794;
  const BOTTOM_Y = 52;

  const pages: string[][] = [];
  let currentOps: string[] = [];
  let y = TOP_Y;

  const pushTitleHeader = () => {
    currentOps.push(`BT /F2 16 Tf ${MARGIN_X} ${y} Td (${pdfEscape(title)}) Tj ET`);
    y -= 24;
    currentOps.push(
      `BT /F1 9 Tf ${MARGIN_X} ${y} Td (Generated ${pdfEscape(
        formatEnglishDateTime(new Date().toISOString())
      )}) Tj ET`
    );
    y -= 18;
  };

  pushTitleHeader();

  for (const item of lines) {
    const fontSize = item.size ?? 10.5;
    const fontTag = item.bold ? '/F2' : '/F1';
    const maxChars = Math.max(40, Math.floor(498 / (fontSize * 0.52)));
    const wrapped = wrapText(item.text, maxChars);

    for (const wLine of wrapped) {
      if (y < BOTTOM_Y) {
        pages.push(currentOps);
        currentOps = [];
        y = TOP_Y;
      }
      currentOps.push(
        `BT ${fontTag} ${fontSize} Tf ${MARGIN_X} ${y} Td (${pdfEscape(wLine)}) Tj ET`
      );
      y -= fontSize + 4.5;
    }
    if (item.spaceAfter) {
      y -= item.spaceAfter;
    }
  }
  if (currentOps.length > 0) {
    pages.push(currentOps);
  }

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageObjNumbers: number[] = [];
  let nextObjId = 5;
  const pageContentsAndObjs: string[] = [];

  for (const ops of pages) {
    const pageObjId = nextObjId++;
    const contentObjId = nextObjId++;
    pageObjNumbers.push(pageObjId);

    const streamBody = ops.join('\n');
    pageContentsAndObjs.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );
    pageContentsAndObjs.push(
      `${contentObjId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream\nendobj\n`
    );
  }

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNumbers.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjNumbers.length} >>\nendobj\n`
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  );
  objects.push(...pageContentsAndObjs);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function buildSingleAnalysisPdfBytes(
  result: SentimentAnalysisResult
): Uint8Array {
  const lines: PdfLine[] = [
    { text: `Platform: ${result.platform}  |  Domain: ${result.domain}`, size: 10, spaceAfter: 4 },
    { text: 'Analyzed Text', bold: true, size: 11 },
    { text: result.text, size: 10.5, spaceAfter: 6 },
    { text: 'Overall Sentiment', bold: true, size: 11 },
    {
      text: `${result.overallSentimentLabel} | Score: ${formatSignedDecimal(
        result.score,
        2
      )} | Confidence: ${result.confidence}%`,
      size: 10.5,
    },
    {
      text: `Breakdown: Positive ${result.breakdown.positive}%, Neutral ${result.breakdown.neutral}%, Mixed ${result.breakdown.mixed}%, Negative ${result.breakdown.negative}%`,
      size: 10,
      spaceAfter: 6,
    },
    { text: 'Emotions (Normalized to 100%)', bold: true, size: 11 },
    { text: result.emotionSummary, size: 10 },
    {
      text: result.emotions.map((e) => `${e.label}: ${e.percentage}%`).join(' | '),
      size: 10,
      spaceAfter: 6,
    },
    { text: 'Aspects', bold: true, size: 11 },
  ];

  if (result.aspects.length === 0) {
    lines.push({
      text: `General sentiment - no ${result.domain} aspect keywords matched in this post.`,
      size: 10,
      spaceAfter: 6,
    });
  } else {
    for (const asp of result.aspects) {
      lines.push({
        text: `${asp.aspect}: ${asp.sentiment} (${formatSignedDecimal(asp.score, 2)})${
          asp.evidence.length > 0 ? ` - cues: ${asp.evidence.join(', ')}` : ''
        }`,
        size: 10,
      });
    }
  }

  if (result.drivingCues.length > 0) {
    lines.push({ text: 'Driving Words & Emojis', bold: true, size: 11, spaceAfter: 2 });
    lines.push({
      text: result.drivingCues
        .map((c) => `${c.display} (${formatSignedDecimal(c.contribution, 1)})`)
        .join(', '),
      size: 10,
    });
  }

  return buildPdfDocument('Aspect-Based Sentiment and Emotion Report', lines);
}

export function buildTrackerHistoryPdfBytes(
  entries: SavedPostEntry[],
  summary: CollectionAggregate
): Uint8Array {
  const lines: PdfLine[] = [
    {
      text: `Tracked Posts: ${summary.total}  |  Net Feed Score: ${formatSignedDecimal(
        summary.avgScore,
        2
      )} (${summary.overallSentiment})  |  Top Aspect: ${
        summary.topRepeatedAspect
          ? `${summary.topRepeatedAspect.aspect} (${summary.topRepeatedAspect.mentions}x)`
          : 'No repeated aspect yet'
      }`,
      size: 10,
      spaceAfter: 4,
    },
    {
      text: `Average Emotion Profile: ${summary.emotions
        .map((e) => `${e.label} ${e.percentage}%`)
        .join(' | ')}`,
      size: 9.5,
      spaceAfter: 8,
    },
    { text: 'Saved Feed Entries', bold: true, size: 11, spaceAfter: 4 },
  ];

  for (const entry of entries) {
    const aspects =
      entry.result.aspects.length > 0
        ? entry.result.aspects
            .map((a) => `${a.aspect}: ${a.sentiment}`)
            .join(', ')
        : 'General sentiment';
    lines.push({
      text: `${formatEnglishDateTime(entry.createdAt)} | ${entry.result.platform} | ${
        entry.result.domain ?? 'General'
      }${entry.isDemo ? ' | Demo data' : ''} | ${entry.result.overallSentimentLabel} (${formatSignedDecimal(
        entry.result.score,
        2
      )})`,
      bold: true,
      size: 9.5,
    });
    lines.push({ text: entry.result.text, size: 9.5 });
    lines.push({ text: `Aspects: ${aspects}`, size: 9, spaceAfter: 5 });
  }

  return buildPdfDocument('Tracker Sentiment & Emotion History', lines);
}

export function triggerFileDownload(
  filename: string,
  content: string | Uint8Array,
  mimeType: string
): void {
  const blobPart: BlobPart =
    typeof content === 'string'
      ? content
      : new Uint8Array(content.buffer, content.byteOffset, content.byteLength) as unknown as ArrayBuffer;
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
