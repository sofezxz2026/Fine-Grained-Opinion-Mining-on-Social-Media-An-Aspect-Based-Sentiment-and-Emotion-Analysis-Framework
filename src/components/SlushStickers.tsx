import { useState } from 'react';
import { Check, Download, Rocket, Sparkles, Wallet } from 'lucide-react';
import arcRibbonUrl from '../assets/images/slush_ribbon_arc_cutout.webp';
import heroRibbonUrl from '../assets/images/slush_ribbon_hero_cutout.webp';
import StrokeText from './StrokeText';
import TextLoop from './TextLoop';

export function SlushMarquee() {
  return (
    <div
      aria-label="Capabilities announcement"
      className="w-full bg-[#dceeff] border-b border-[#000000] overflow-hidden select-none"
    >
      <TextLoop
        text="ASPECT SENTIMENT · VADER + ROBERTA + LIME · LIVE SOCIAL"
        shape="wave"
        speed={75}
        direction="forward"
        separator="✦"
        curviness={4}
        tilt={0}
        fontSize={21}
        fontWeight={800}
        letterSpacing={1.5}
        uppercase
        ribbon={false}
        ribbonColor="#000000"
        ribbonWidth={39}
        color="#000000"
        edgeFade={0}
        cross={false}
        draggable
        scrollBoost={0}
        outline={false}
        pauseOnHover
        viewHeight={64}
        preserveAspectRatio="xMidYMid slice"
        className="text-loop--compact"
      />
    </div>
  );
}

export function SlushLogoMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#000000] bg-[#ffffff] font-lateral text-[18px] text-[#000000] shrink-0"
    >
      A
    </span>
  );
}

function StickerRocket({ className = 'inline-flex' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`h-12 w-12 xl:h-14 xl:w-14 items-center justify-center rounded-[20px] border border-[#000000] bg-[#fb4903] text-[#ffffff] pointer-events-none select-none ${className}`}
    >
      <Rocket className="h-6 w-6 xl:h-7 xl:w-7 stroke-[2.2]" />
    </div>
  );
}

function StickerCoin({ className = 'inline-flex' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`h-12 w-12 xl:h-14 xl:w-14 items-center justify-center rounded-full border border-[#000000] bg-[#ffd731] text-[#000000] pointer-events-none select-none ${className}`}
    >
      <Sparkles className="h-6 w-6 xl:h-7 xl:w-7 stroke-[2.2]" />
    </div>
  );
}

function StickerCheck({ className = 'inline-flex' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`h-11 w-11 xl:h-13 xl:w-13 items-center justify-center rounded-[20px] border border-[#000000] bg-[#55db9c] text-[#000000] pointer-events-none select-none ${className}`}
    >
      <Check className="h-6 w-6 stroke-[2.75]" />
    </div>
  );
}

function StickerWallet({ className = 'inline-flex' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`h-11 w-11 xl:h-13 xl:w-13 items-center justify-center rounded-[16px] border border-[#000000] bg-[#5c4ade] text-[#ffffff] pointer-events-none select-none ${className}`}
    >
      <Wallet className="h-5 w-5 xl:h-6 xl:w-6 stroke-[2.2]" />
    </div>
  );
}

interface SlushHeroBandProps {
  activeTab: string;
  onJumpToAnalyze: () => void;
  onJumpToImport: () => void;
}

export function SlushHeroBand({
  activeTab,
  onJumpToAnalyze,
  onJumpToImport,
}: SlushHeroBandProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <section
      aria-label="Aspect-Based Sentiment showcase"
      className="relative z-10 w-full bg-transparent overflow-hidden"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 relative">
        <div className="relative flex flex-col items-center justify-center text-center min-h-[155px] sm:min-h-[195px]">
          {/* Transparent-Cutout 3D Electric Blue Ribbon wrapping behind sculptural display typography */}
          {!heroImgFailed ? (
            <img
              src={heroRibbonUrl}
              alt=""
              aria-hidden="true"
              onError={() => setHeroImgFailed(true)}
              className="pointer-events-none select-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-[96%] max-w-[780px] h-[140px] sm:h-[205px] object-contain opacity-95"
            />
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 800 180"
              className="pointer-events-none select-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-[90%] max-w-[760px] h-[140px]"
            >
              <path
                d="M 40 120 C 160 20, 280 160, 410 75 C 530 -5, 650 155, 760 60"
                fill="none"
                stroke="#4da2ff"
                strokeWidth="44"
                strokeLinecap="round"
              />
            </svg>
          )}

          {/* Scattered Black-Outlined 2D Stickers (outer desktop gutters only so text/CTAs stay unobstructed) */}
          <StickerRocket className="hidden lg:inline-flex absolute left-6 xl:left-14 top-1 -rotate-12 z-20" />
          <StickerCoin className="hidden lg:inline-flex absolute right-6 xl:right-14 top-0 rotate-12 z-20" />
          <StickerCheck className="hidden lg:inline-flex absolute left-16 xl:left-28 bottom-1 rotate-6 z-20" />
          <StickerWallet className="hidden lg:inline-flex absolute right-16 xl:right-28 bottom-2 -rotate-12 z-20" />

          {/* Crushed Sculptural Display Headline */}
          <div className="relative z-10 w-full max-w-4xl mx-auto px-2">
            <StrokeText
              text="OPINION LAB"
              strokeColor="#000000"
              fillColor="#ffffff"
              strokeStyle="solid"
              strokeWidth={3.2}
              dashLength={10}
              drawDuration={1.4}
              fillDelay={0.15}
              stagger={0.05}
              ease="power2.out"
              trigger="mount"
              fillMode="wipe"
              wipeFrom="left"
              fontSize={98}
              fontWeight={400}
              fontFamily="'Bowlby One', ui-sans-serif, system-ui, sans-serif"
              letterSpacing={0}
              marching={false}
              hoverRedraw={true}
              shadow={true}
              shadowColor="#000000"
              className="select-none"
            />
            <p className="mt-2.5 sm:mt-3 inline-block rounded-full border border-[#000000] bg-[#e9ccff] px-3.5 sm:px-4 py-1 text-[12px] sm:text-[15px] font-bold tracking-[-0.01em] text-[#000000]">
              Aspect-Based Sentiment &amp; Emotion Intelligence across NLP Models
            </p>
          </div>

          <div className="relative z-10 mt-4 flex items-center justify-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onJumpToAnalyze}
              className={`rounded-full border border-[#000000] px-4 py-2 text-[12px] sm:text-[13px] font-bold uppercase tracking-[0.032em] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000] ${
                activeTab === 'analyze'
                  ? 'bg-[#000000] text-[#ffffff]'
                  : 'bg-[#ffffff] text-[#000000] hover:bg-[#ffd731]'
              }`}
            >
              Analyze Post
            </button>
            <button
              type="button"
              onClick={onJumpToImport}
              className="rounded-full border border-[#000000] bg-[#ffffff] px-4 py-2 text-[12px] sm:text-[13px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#e9ccff] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
            >
              Import Social URL
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

interface SlushFooterShowcaseBandProps {
  entriesCount: number;
  onOpenTracker: () => void;
  onOpenAbout: () => void;
}

export function SlushFooterShowcaseBand({
  entriesCount,
  onOpenTracker,
  onOpenAbout,
}: SlushFooterShowcaseBandProps) {
  const [arcImgFailed, setArcImgFailed] = useState(false);

  return (
    <footer className="w-full bg-[#cccccc] border-t border-[#000000] mt-10 overflow-hidden">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 relative">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Asymmetric Crushed Display + Mint Checkmark Sticker */}
          <div className="lg:col-span-5 relative z-10 flex items-start sm:items-center gap-3.5">
            <StickerCheck className="-rotate-12 shrink-0 hidden sm:inline-flex" />
            <div>
              <p
                aria-hidden="true"
                className="font-lateral text-[clamp(2.25rem,4.5vw,4.25rem)] uppercase text-[#000000] select-none"
              >
                ALL SIGNALS
              </p>
              <p className="mt-2.5 max-w-lg text-[14px] font-medium leading-[1.45] text-[#000000]">
                Combines an Aspect-Based Sentiment engine with NLTK (VADER + Brill POS), RoBERTa &amp; GoEmotions Transformers, TextBlob polarity/subjectivity, and LIME local perturbation explanations. History is stored in this browser only.
              </p>
            </div>
          </div>

          {/* Center: Clean Arcing 3D Blue Ribbon Sculpture in dedicated lane */}
          <div className="lg:col-span-3 hidden lg:flex items-center justify-center">
            {!arcImgFailed ? (
              <img
                src={arcRibbonUrl}
                alt=""
                aria-hidden="true"
                onError={() => setArcImgFailed(true)}
                className="pointer-events-none select-none w-full max-w-[290px] h-[160px] object-contain"
              />
            ) : (
              <svg
                aria-hidden="true"
                viewBox="0 0 320 160"
                className="pointer-events-none select-none w-full max-w-[260px] h-[140px]"
              >
                <path
                  d="M 24 125 C 100 145, 160 30, 296 50"
                  fill="none"
                  stroke="#4da2ff"
                  strokeWidth="36"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>

          {/* Right: Slush Split Voltage Violet Card + Wallet Sticker */}
          <div className="lg:col-span-4 relative z-10 flex items-center justify-start lg:justify-end gap-3.5">
            <div className="inline-flex items-stretch rounded-[20px] border border-[#000000] bg-[#5c4ade] overflow-hidden max-w-full">
              <div className="bg-[#ffffff] border-r border-[#000000] p-3 flex flex-col items-center justify-center min-w-[84px]">
                <span className="font-mono-num text-xl font-bold text-[#000000]">
                  {entriesCount}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-[0.032em] text-[#000000]">
                  Tracked
                </span>
              </div>
              <div className="p-3.5 flex flex-col justify-center gap-2">
                <span className="text-[12px] font-bold uppercase tracking-[0.032em] text-[#ffffff]">
                  TRENDS &amp; EXPORT
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={onOpenTracker}
                    className="inline-flex items-center gap-1 rounded-full border border-[#000000] bg-[#ffffff] px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.032em] text-[#000000] hover:bg-[#ffd731] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Tracker
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAbout}
                    className="rounded-full border border-[#ffffff] bg-[#000000] px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.032em] text-[#ffffff] hover:bg-[#222222] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Methodology
                  </button>
                </div>
              </div>
            </div>
            <StickerWallet className="rotate-12 shrink-0 hidden sm:inline-flex" />
          </div>
        </div>
      </div>
    </footer>
  );
}

