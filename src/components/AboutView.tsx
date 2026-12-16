export function AboutView() {
  return (
    <div className="space-y-6 max-w-[1040px]">
      <section
        aria-label="How the sentiment engine works"
        className="bg-[#ffffff] rounded-[30px] border border-[#000000] p-6 sm:p-7"
      >
        <div className="pb-3.5 border-b border-[#000000]">
          <h2 className="font-display text-lg font-bold text-[#000000]">
            How the Engine Works
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#000000]/80">
            The tracker pairs a transparent rule-based Aspect-Based Sentiment and Emotion engine with live NLP pipeline models (RoBERTa &amp; GoEmotions Transformers, NLTK VADER + Brill POS tagging, TextBlob, and LIME local feature attribution).
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-[20px] border border-[#000000] bg-[#dceeff] p-4">
            <h3 className="text-sm font-bold text-[#000000]">
              1. Word List &amp; Domain Aspects
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#000000]/85">
              Every word is checked against a curated sentiment and emotion lexicon (polarity from{' '}
              <span className="font-mono-num font-bold text-[#000000]">-3.1</span> to{' '}
              <span className="font-mono-num font-bold text-[#000000]">+2.7</span> across 8 emotion categories including Neutral) and matched to aspect keywords for the selected domain (Electronics, Restaurants, Services, Beauty, or General).
            </p>
          </div>

          <div className="rounded-[20px] border border-[#000000] bg-[#e9ccff] p-4">
            <h3 className="text-sm font-bold text-[#000000]">
              2. Negation Handling
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#000000]/85">
              Negation words (such as &ldquo;not&rdquo;, &ldquo;never&rdquo;, &ldquo;no&rdquo;, and &ldquo;can&apos;t&rdquo;) look ahead within the same clause to invert sentiment polarity—marked with <span className="font-mono-num font-bold text-[#000000]">¬</span>—while preserving idioms like &ldquo;can&apos;t stop crying&rdquo;.
            </p>
          </div>

          <div className="rounded-[20px] border border-[#000000] bg-[#ffffff] p-4">
            <h3 className="text-sm font-bold text-[#000000]">
              3. Intensity Modifiers
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#000000]/85">
              Amplifiers (&ldquo;extremely&rdquo;, &ldquo;super&rdquo;, &ldquo;very&rdquo;) scale cue weights upward, downtoners (&ldquo;slightly&rdquo;, &ldquo;barely&rdquo;) soften them, and repeated exclamation marks (&ldquo;!!&rdquo;) add a mild emphasis boost.
            </p>
          </div>

          <div className="rounded-[20px] border border-[#000000] bg-[#55db9c]/35 p-4">
            <h3 className="text-sm font-bold text-[#000000]">
              4. Emojis &amp; &ldquo;But&rdquo; Clauses
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#000000]/85">
              Expressive emojis (such as 😍, 😒, 😢, 😡) carry both polarity and emotion scores. Contrast conjunctions (&ldquo;but&rdquo;, &ldquo;however&rdquo;, &ldquo;though&rdquo;) split clauses and give stronger weighting to the clause after the contrast.
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Score and confidence definitions"
        className="bg-[#ffffff] rounded-[24px] border border-[#000000] p-6 sm:p-7"
      >
        <h2 className="font-display text-lg font-bold text-[#000000] pb-3 border-b border-[#000000]">
          Score &amp; Confidence Definitions
        </h2>

        <div className="mt-4 divide-y divide-[#000000]/15">
          <div className="pb-4">
            <h3 className="text-sm font-bold text-[#000000]">
              Net Sentiment Score (<span className="font-mono-num">-1.00</span> to{' '}
              <span className="font-mono-num">+1.00</span>)
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#000000]/80">
              Calculated from the net sum of positive and negative weighted cues normalized smoothly into the range <span className="font-mono-num font-bold text-[#000000]">-1.00</span> (strongly negative) to <span className="font-mono-num font-bold text-[#000000]">+1.00</span> (strongly positive), with <span className="font-mono-num font-bold text-[#000000]">0.00</span> representing neutral or evenly balanced cues. When detected aspects contain both positive and negative results, the label explicitly reads &ldquo;Mixed, leaning negative&rdquo; or &ldquo;Mixed, leaning positive&rdquo;.
            </p>
          </div>

          <div className="pt-4">
            <h3 className="text-sm font-bold text-[#000000]">
              Confidence Percentage (<span className="font-mono-num">0%</span> to{' '}
              <span className="font-mono-num">100%</span>)
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#000000]/80">
              Defined as the strength of the dominant sentiment signal compared with all positive and negative signals found in the text. Texts with strong agreement across cues score higher confidence than posts with competing positive and negative words.
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Engine limitations"
        className="bg-[#e9ccff] rounded-[24px] border border-[#000000] p-6 sm:p-7"
      >
        <h2 className="font-display text-lg font-bold text-[#000000] pb-3 border-b border-[#000000]">
          Limitations
        </h2>
        <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#000000] list-disc pl-5">
          <li>
            <strong className="font-bold">English only:</strong> Word lists, negation scopes, and domain aspect keywords only cover English social media text and emojis.
          </li>
          <li>
            <strong className="font-bold">Rule-based primary scoring:</strong> Aspect sentiment and highlight weights rely on explicit lexicon rules and clause boundaries rather than learned context (compare with the Transformer row for neural predictions).
          </li>
          <li>
            <strong className="font-bold">No sarcasm detection:</strong> Ironic or sarcastic remarks (for example, praising a crash or delay) are interpreted literally by the rule-based lexicon.
          </li>
          <li>
            <strong className="font-bold">History stored in this browser only:</strong> Saved posts, threads, and 30-day demo entries are stored locally in browser storage on this device and are not synced to an external database.
          </li>
        </ul>
      </section>
    </div>
  );
}
