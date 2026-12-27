"use client";

import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { SlideIntoPlace } from "@zoonk/learn/_components/slide-into-place";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { playSound } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import {
  ACTIVITY_CARD_CLASS,
  ACTIVITY_LINE_CLASS,
  ACTIVITY_PRESS_CLASS,
  ActivityCanvas,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ToolHand } from "../_components/tool-hand";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { shuffleSteps } from "./process-order-model";
import { ProcessStepIcon } from "./process-step-icon";

type ProcessOrderProps = ActivityRendererProps<"processOrder">;
type ProcessStep = ProcessOrderProps["content"]["fields"]["steps"][number];

const ROW_CLASS = cn(ACTIVITY_CARD_CLASS, "flex w-full items-center gap-3 text-sm leading-snug");
const placedSchema = z.int().nonnegative();

/** Down the steps, so none stands out. */
const HAND_WAY = [
  { x: 0, y: 60 },
  { x: 0, y: 116 },
] as const;

function Place({ number }: { number: number }) {
  return (
    <span
      aria-hidden="true"
      className="text-compact bg-foreground text-background flex size-7 shrink-0 items-center justify-center rounded-full font-semibold tabular-nums"
    >
      {number}
    </span>
  );
}

/** A step already in its place, with why it comes there where the screen only explains. */
function PlacedStep({
  isDone = false,
  number,
  showsWhy = false,
  step,
}: {
  isDone?: boolean;
  number: number;
  showsWhy?: boolean;
  step: ProcessStep;
}) {
  return (
    <div className={cn(ROW_CLASS, "min-h-13", isDone && ACTIVITY_LINE_CLASS.right)}>
      <Place number={number} />
      <ProcessStepIcon icon={step.icon} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-medium">
          <LessonRichText text={step.text} />
        </p>
        {showsWhy && step.why && <p className="text-muted-foreground">{step.why}</p>}
      </div>
    </div>
  );
}

/** A step to tap when it comes next. */
function WaitingStep({
  isMissed,
  number,
  onPick,
  step,
}: {
  isMissed: boolean;
  number: number;
  onPick: () => void;
  step: ProcessStep;
}) {
  const t = useExtracted();

  return (
    <button
      aria-label={t("Step {number}: {text}", { number: String(number), text: step.text })}
      className={cn(
        ROW_CLASS,
        ACTIVITY_PRESS_CLASS,
        "press hover:bg-accent min-h-13 cursor-pointer",
        isMissed && cn(ACTIVITY_LINE_CLASS.wrong, "bg-destructive/10"),
      )}
      onClick={onPick}
      type="button"
    >
      <ProcessStepIcon icon={step.icon} />
      <span className="min-w-0 flex-1 font-medium">
        <LessonRichText text={step.text} />
      </span>
    </button>
  );
}

/**
 * The steps of something, out of order. The learner taps what comes next: a right one goes to its
 * place, and one that comes later says what it needs first.
 */
export function ProcessOrderActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: ProcessOrderProps) {
  const t = useExtracted();
  const { onPick } = useAnswerFeel();
  const { soundsEnabled } = useLessonPlayerConfig();
  const { steps } = content.fields;
  const check = useCheckWhenAnswered(answer);
  const [kept, setKept] = usePracticeState("placed", placedSchema, 0);
  const [missedId, setMissedId] = useState<string | null>(null);
  const placed = phase === "answering" ? kept : steps.length;
  const missed = steps.find(({ id }) => id === missedId);
  usePracticeProgress(placed, missedId !== null);

  const waiting = new Set(steps.slice(placed).map(({ id }) => id));

  const left = shuffleSteps(
    steps,
    `${content.prompt}:${steps.map((step) => step.id).join(",")}`,
  ).filter(({ id }) => waiting.has(id));

  function pick(step: ProcessStep) {
    if (step.id !== steps[placed]?.id) {
      setMissedId(step.id);
      playSound("miss", { silent: !soundsEnabled });
      return;
    }

    onPick();
    setMissedId(null);

    // With one left, there's nothing to choose.
    const isWhole = placed + 2 >= steps.length;
    setKept(isWhole ? steps.length : placed + 1);

    if (isWhole) {
      onAnswerChange({ ids: steps.map(({ id }) => id), kind: "order" });
      check();
    }
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <SlideIntoPlace arrangement={placed}>
        <ol className="relative flex flex-col gap-2">
          {steps.slice(0, placed).map((step, index) => (
            <li data-slides={step.id} key={step.id}>
              <PlacedStep
                isDone={phase !== "explore"}
                number={index + 1}
                showsWhy={phase === "explore"}
                step={step}
              />
            </li>
          ))}

          {left.map((step) => (
            <li data-slides={step.id} key={step.id}>
              <WaitingStep
                isMissed={step.id === missedId}
                number={placed + 1}
                onPick={() => pick(step)}
                step={step}
              />
            </li>
          ))}
          {placed === 0 && !missedId && (
            <li aria-hidden="true" className="absolute top-7 left-2/3">
              <ToolHand isChoice through={HAND_WAY} />
            </li>
          )}
        </ol>
      </SlideIntoPlace>

      {phase === "answering" && missed && (
        <TryResult
          line={missed.why ?? content.practice?.hints.at(-1)?.text}
          word={t({
            description:
              "Said when the learner picked a step of a process too early: other steps come before it.",
            message: "Something comes first",
          })}
        />
      )}

      <ActivityTextAlternative aria-live="polite">
        {t("{count, plural, one {# step} other {# steps}} to put in order.", {
          count: steps.length - placed,
        })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
