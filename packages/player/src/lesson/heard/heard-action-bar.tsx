"use client";

import { useCheckNote } from "@zoonk/learn/_components/check-note";
import { QuestionMainAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionBar } from "@zoonk/learn/_components/task-layout";
import { VERDICT_TONE } from "@zoonk/learn/_components/verdict-bar";
import { ArrowRightIcon, CheckIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LESSON_PRIMARY_ID, pressKeepingFocus } from "../_utils/lesson-focus";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonScreen } from "../lesson-player-screen";
import { LessonStepActions } from "../lesson-step-actions";
import { type HeardStep } from "./heard-step";

type Primary = NonNullable<LessonScreen["primary"]>;

const ICONS = { check: CheckIcon, continue: ArrowRightIcon, tryAgain: RotateCcwIcon } as const;

/** What a screen reader says of a button that shows a mark. */
function useActionName(): Record<keyof typeof ICONS, string> {
  const t = useExtracted();

  return { check: t("Check"), continue: t("Continue"), tryAgain: t("Try again") };
}

function toMark({ action }: Primary): keyof typeof ICONS {
  return action === "check" || action === "tryAgain" ? action : "continue";
}

/** The verdict in words, for whoever can't see the bar turn green and doesn't hear the voice. */
function SpokenVerdict({ step }: { step: HeardStep }) {
  const t = useExtracted();
  const { state } = useLessonPlayer();
  const result = state.results[step.id] ?? state.missedTry;
  const answer = state.answers[step.id];

  const picked =
    step.kind === "check" && answer?.kind === "check"
      ? step.content.options.find(({ id }) => id === answer.optionId)
      : null;

  return (
    <p className="sr-only" role="status">
      {result && picked && (
        <>
          {result.isCorrect ? t("Correct!") : t("Not quite")} {picked.reason}
        </>
      )}
    </p>
  );
}

/** The bar of a screen that's heard: marks instead of words, and the verdict as its color. */
export function HeardActionBar({
  onPress,
  primary,
  step,
}: {
  onPress: () => void;
  primary: Primary;
  step: HeardStep;
}) {
  const names = useActionName();
  const { actions, screen, state } = useLessonPlayer();
  const result = (state.phase === "feedback" ? state.results[step.id] : null) ?? state.missedTry;
  const mark = toMark(primary);
  const Icon = ICONS[mark];

  const note = useCheckNote({
    canResend: Boolean(state.failedTake),
    checking: state.phase === "checking",
    failed: state.checkFailed && !state.checkIssue,
  });

  return (
    <>
      <TaskActionBar
        arrives={!state.reviewing}
        note={note}
        tone={result ? VERDICT_TONE[result.isCorrect ? "correct" : "incorrect"] : undefined}
      >
        <LessonStepActions backEnabled={screen.canGoBack} onBack={actions.goBack} secondary={null}>
          <QuestionMainAction
            action={primary.label}
            aria-label={names[mark]}
            busy={primary.busy}
            disabled={primary.disabled}
            enter="host"
            id={LESSON_PRIMARY_ID}
            onClick={(event) => pressKeepingFocus(event, onPress)}
          >
            {/* Larger than a word, in the height of one, so the two buttons of the bar match. */}
            <Icon aria-hidden="true" className="-my-1 size-7" strokeWidth={2.5} />
          </QuestionMainAction>
        </LessonStepActions>
      </TaskActionBar>
      <SpokenVerdict step={step} />
    </>
  );
}
