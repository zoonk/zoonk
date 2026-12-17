"use client";

import { AnswerDiffFix, AnswerDiffStruck } from "@zoonk/learn/_components/answer-diff-parts";
import {
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarCount,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarSave,
  VerdictBarVerdict,
} from "@zoonk/learn/_components/verdict-bar";
import { VerdictExplainRow } from "@zoonk/learn/_components/verdict-explain";
import { AHEAD, BEFORE, type Shot } from "./verdict-shots";

function Written({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-border text-reading rounded-xl border px-4 py-3 leading-relaxed">
      {children}
    </p>
  );
}

/** Answers the learner writes, builds or sorts: the bar says what an option's mark can't. */
export const WRITTEN_SHOTS: Readonly<Record<string, Shot>> = {
  count: {
    band: (
      <VerdictBar tone="wrong">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="incorrect" />
          <VerdictBarCount>4 of 5</VerdictBarCount>
        </VerdictBarHeader>
        <VerdictBarReason>
          Radiating while circling is the planet picture&apos;s problem. It is the reason that
          picture fails.
        </VerdictBarReason>
      </VerdictBar>
    ),
    body: <Written>Five statements, sorted into two pictures of the atom.</Written>,
    question: "Sort each statement into its picture of the atom",
    segments: [...BEFORE, "wrong", ...AHEAD],
    tone: "wrong",
  },
  listening: {
    band: (
      <VerdictBar tone="wrong">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="incorrect" />
          <VerdictBarSave save="saved" />
        </VerdictBarHeader>
        <VerdictBarAnswer lang="pt">
          Quero dois <AnswerDiffStruck>pão</AnswerDiffStruck> <AnswerDiffFix>pães</AnswerDiffFix>,
          por favor.
        </VerdictBarAnswer>
        <VerdictExplainRow />
      </VerdictBar>
    ),
    body: <Written>Quero dois pão por favor</Written>,
    question: "Tap what you hear",
    segments: [...BEFORE, "wrong", ...AHEAD, "returns"],
    sound: true,
    tone: "wrong",
  },
  long: {
    band: (
      <VerdictBar tone="almost">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="almost" />
          <VerdictBarSave save="saved" />
        </VerdictBarHeader>
        <VerdictBarAnswer missing>
          Squeezing it closer makes it jitter more, and that jitter is energy the electron would
          have to gain from somewhere before it could sit any nearer to the nucleus than it does in
          its lowest state, which nothing in an undisturbed atom can give it
        </VerdictBarAnswer>
        <VerdictBarReason>
          The tighter the electron is held, the faster it must move, and that motion is energy. A
          smaller cloud would cost more energy than falling closer pays back, so the electron
          settles at the size where the two balance. That size is the atom, and it is why matter
          takes up room at all instead of shrinking to a point.
        </VerdictBarReason>
        <VerdictExplainRow />
      </VerdictBar>
    ),
    body: (
      <Written>
        Because it is already in the lowest energy it can have, so it can&apos;t lose more energy.
      </Written>
    ),
    question: "In your own words: why doesn't the electron fall into the nucleus?",
    segments: [...BEFORE, "almost", ...AHEAD],
    tone: "almost",
  },
  neutral: {
    band: (
      <VerdictBar tone="neutral">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="unchecked" />
        </VerdictBarHeader>
        <VerdictBarReason>Your answer is saved. Compare it with a good one.</VerdictBarReason>
        <VerdictExplainRow />
      </VerdictBar>
    ),
    body: <Written>Because it has nowhere lower to go.</Written>,
    question: "In your own words: why doesn't the electron fall into the nucleus?",
    segments: [...BEFORE, "done", ...AHEAD],
    tone: "neutral",
  },
  retry: {
    action: "check",
    actionLabel: "Try again",
    band: (
      <VerdictBar tone="wrong">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="incorrect" />
        </VerdictBarHeader>
      </VerdictBar>
    ),
    body: <Written>Eu quero dois pão, por favor.</Written>,
    question: "Complete the sentence",
    segments: [...BEFORE, "current", ...AHEAD],
    tone: "wrong",
  },
  typed: {
    band: (
      <VerdictBar tone="wrong">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="incorrect" />
          <VerdictBarSave save="saved" />
        </VerdictBarHeader>
        <VerdictBarAnswer lang="pt">
          Dois <AnswerDiffStruck>pão</AnswerDiffStruck> <AnswerDiffFix>pães</AnswerDiffFix>, por
          favor.
        </VerdictBarAnswer>
        <VerdictBarReason>
          After <b>dois</b> the noun is plural.
        </VerdictBarReason>
        <VerdictExplainRow />
      </VerdictBar>
    ),
    body: (
      <>
        <p className="text-reading">Two rolls, please.</p>
        <Written>Dois pão, por favor.</Written>
      </>
    ),
    question: "Write it in Portuguese",
    segments: [...BEFORE, "wrong", ...AHEAD, "returns"],
    tone: "wrong",
  },
};
