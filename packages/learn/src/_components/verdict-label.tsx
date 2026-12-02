"use client";

import { SparklesIcon } from "lucide-react";
import { FeedbackVerdict } from "./feedback-panel";
import { VERDICT_TONE, type Verdict, useVerdictWord } from "./verdict-bar";

export type { Verdict } from "./verdict-bar";

export function VerdictLabel({ end, verdict }: { end?: React.ReactNode; verdict: Verdict }) {
  const word = useVerdictWord(verdict);

  return (
    <FeedbackVerdict
      end={end}
      icon={verdict === "guess" ? <SparklesIcon aria-hidden="true" /> : undefined}
      tone={VERDICT_TONE[verdict]}
    >
      {word}
    </FeedbackVerdict>
  );
}
