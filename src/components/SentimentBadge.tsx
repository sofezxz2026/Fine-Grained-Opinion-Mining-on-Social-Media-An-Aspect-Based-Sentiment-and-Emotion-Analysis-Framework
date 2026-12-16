import type { SentimentLabel } from '../utils/lexicon';

interface SentimentBadgeProps {
  sentiment: SentimentLabel;
  size?: 'sm' | 'md';
}

export function SentimentBadge({ sentiment, size = 'sm' }: SentimentBadgeProps) {
  const styles: Record<SentimentLabel, string> = {
    Positive: 'bg-[#DCFCE7] text-[#14532D] border-[#000000]',
    Negative: 'bg-[#FEE2E2] text-[#7F1D1D] border-[#000000]',
    Neutral: 'bg-[#e9e9e9] text-[#000000] border-[#000000]',
    Mixed: 'bg-[#FEF3C7] text-[#78350F] border-[#000000]',
  };

  const sizeClass =
    size === 'md'
      ? 'px-3 py-1 text-xs font-bold tracking-[0.032em]'
      : 'px-2.5 py-0.5 text-[11px] font-bold tracking-[0.03em]';

  return (
    <span
      className={`inline-flex items-center rounded-full border whitespace-nowrap shrink-0 uppercase ${sizeClass} ${styles[sentiment]}`}
    >
      {sentiment}
    </span>
  );
}

export function sentimentTextColor(sentiment: SentimentLabel): string {
  switch (sentiment) {
    case 'Positive':
      return 'text-[#14532D]';
    case 'Negative':
      return 'text-[#B43426]';
    case 'Mixed':
      return 'text-[#92400E]';
    default:
      return 'text-[#000000]';
  }
}
