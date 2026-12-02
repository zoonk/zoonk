"use client";

import { type QuestionAction } from "@zoonk/learn/_components/question-actions";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import {
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarCount,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarSave,
  VerdictBarStreak,
  VerdictBarVerdict,
  type VerdictTone,
} from "@zoonk/learn/_components/verdict-bar";
import { VerdictExplainRow } from "@zoonk/learn/_components/verdict-explain";
import { TricksterActor } from "@zoonk/ui/components/trickster-actor";

type Option = { label: string; picked?: boolean; result?: "right" | "wrong" };

export type Shot = {
  action?: QuestionAction;
  actionLabel?: string;
  back?: boolean;
  band?: React.ReactNode;
  body?: React.ReactNode;
  buddy?: boolean;
  onPick?: (index: number) => void;
  onPress?: () => void;
  options?: readonly Option[];
  question: string;
  segments: readonly TaskSegment[];
  /** The step's own control in the bar: a listening step's replay. */
  sound?: boolean;
  tone?: VerdictTone;
};

export const AHEAD: readonly TaskSegment[] = ["ahead", "ahead", "ahead", "ahead"];
export const BEFORE: readonly TaskSegment[] = ["right", "right", "right", "right", "right"];

const PHOTONS: readonly Option[] = [
  { label: "A red photon", picked: true, result: "wrong" },
  { label: "A green photon" },
  { label: "A violet photon", result: "right" },
  { label: "A radio photon" },
];

const GROUND_STATE = [
  "The state with the electron at rest",
  "The lowest energy the atom can have",
  "The state closest to the nucleus",
  "Any state that lasts a long time",
] as const;

export const VERDICT_SHOTS: Readonly<Record<string, Shot>> = {
  almost: {
    band: (
      <VerdictBar tone="almost">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="almost" />
          <VerdictBarCount>2 of 3</VerdictBarCount>
        </VerdictBarHeader>
        <VerdictBarAnswer>Why each element has its own colors</VerdictBarAnswer>
        <VerdictBarReason>
          Each element&apos;s cloud has its own energy steps, and each step is a color.
        </VerdictBarReason>
      </VerdictBar>
    ),
    options: [
      { label: "Why atoms don't collapse", picked: true, result: "right" },
      { label: "Why each element has its own colors", result: "right" },
      { label: "Why the electron has no path", picked: true, result: "right" },
      { label: "Why the nucleus is positive" },
    ],
    question: "Which of these does the cloud picture explain?",
    segments: [...BEFORE, "almost", ...AHEAD],
    tone: "almost",
  },
  "duel-right": {
    back: false,
    band: (
      <VerdictBar tone="right">
        <VerdictBarHeader
          character={<TricksterActor className="size-full" cracks={2} expression="sly" />}
        >
          <VerdictBarVerdict verdict="correct" />
        </VerdictBarHeader>
      </VerdictBar>
    ),
    buddy: false,
    options: GROUND_STATE.map((label, index) =>
      index === 1 ? { label, picked: true, result: "right" } : { label },
    ),
    question: "An atom's ground state is…",
    segments: ["right", "right", "wrong", "right", ...AHEAD],
    tone: "right",
  },
  "duel-wrong": {
    back: false,
    band: (
      <VerdictBar tone="wrong">
        <VerdictBarHeader
          character={<TricksterActor className="size-full" cracks={1} expression="smug" />}
        >
          <VerdictBarVerdict verdict="incorrect" />
        </VerdictBarHeader>
      </VerdictBar>
    ),
    buddy: false,
    options: GROUND_STATE.map((label, index) =>
      index === 0 ? { label, picked: true, result: "wrong" } : { label },
    ),
    question: "An atom's ground state is…",
    segments: ["right", "wrong", "right", "wrong", ...AHEAD],
    tone: "wrong",
  },
  fixed: {
    back: false,
    band: (
      <VerdictBar tone="right">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="correct" />
          <VerdictBarSave save="fixed" />
        </VerdictBarHeader>
        <VerdictBarReason>
          The point moves four places to the right, so the power is negative four.
        </VerdictBarReason>
      </VerdictBar>
    ),
    options: [
      { label: "4.2 × 10⁴" },
      { label: "42 × 10⁻⁵" },
      { label: "4.2 × 10⁻⁴", picked: true, result: "right" },
      { label: "0.42 × 10⁻³" },
    ],
    question: "0.00042 in scientific notation is…",
    segments: ["right", "right", "right", "ahead", "ahead"],
    tone: "right",
  },
  question: {
    action: "check",
    options: PHOTONS.map(({ label, picked }) => ({ label, picked })),
    question: "Which single photon carries the most energy?",
    segments: [...BEFORE, "current", ...AHEAD],
  },
  right: {
    band: (
      <VerdictBar tone="right">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="correct" />
          <VerdictBarStreak count={3} />
        </VerdictBarHeader>
        <VerdictBarReason>
          The cloud is a map of chances: thick where finding the electron is likely, thin where
          it&apos;s rare.
        </VerdictBarReason>
      </VerdictBar>
    ),
    options: [
      { label: "The exact path the electron follows" },
      { label: "Where the electron is most likely to be found", picked: true, result: "right" },
      { label: "How fast the electron is moving" },
      { label: "The edge of the nucleus" },
    ],
    question: "What does the electron cloud show?",
    segments: [...BEFORE, "right", ...AHEAD],
    tone: "right",
  },
  wrong: {
    band: (
      <VerdictBar tone="wrong">
        <VerdictBarHeader>
          <VerdictBarVerdict verdict="incorrect" />
          <VerdictBarSave save="saved" />
        </VerdictBarHeader>
        <VerdictBarAnswer>A violet photon</VerdictBarAnswer>
        <VerdictBarReason>
          A photon&apos;s energy grows as its wavelength shrinks, and violet has the shortest waves
          of these.
        </VerdictBarReason>
        <VerdictExplainRow />
      </VerdictBar>
    ),
    options: PHOTONS,
    question: "Which single photon carries the most energy?",
    segments: [...BEFORE, "wrong", ...AHEAD, "returns"],
    tone: "wrong",
  },
};
