"use client";

import { useCheckNote } from "@zoonk/learn/_components/check-note";
import {
  MainActionSlot,
  usePlacedMainActionNote,
  usePlacedSound,
} from "@zoonk/learn/_components/main-action-slot";
import {
  QuestionDontKnow,
  QuestionMainAction,
  QuestionSecondAction,
} from "@zoonk/learn/_components/question-actions";
import { TaskActionBar } from "@zoonk/learn/_components/task-layout";
import {
  VerdictExplain,
  VerdictExplainPanel,
  useVerdictExplain,
} from "@zoonk/learn/_components/verdict-explain";
import { useSpokenDisputeNote } from "@zoonk/learn/speech/spoken-dispute";
import { useExtracted } from "next-intl";
import { useDeferOption } from "../activities/sketch/use-defer-option";
import { PromptAudioButton } from "../components/prompt-audio-button";
import { usePromptAudio } from "../player-audio-context";
import { useIsRequiredPictureDrawing } from "./_components/lesson-pictures";
import {
  LESSON_EXPLAIN_PRIMARY_ID,
  LESSON_PRIMARY_ID,
  focusLessonAfterTurn,
  pressKeepingFocus,
} from "./_utils/lesson-focus";
import { isReadStep } from "./_utils/lesson-steps";
import { isNumberAnswer } from "./_utils/number-answer";
import { LessonExplain, useExplains } from "./feedback/lesson-explain";
import {
  LessonVerdict,
  getVerdict,
  getVerdictTone,
  useShownVerdict,
} from "./feedback/lesson-verdict";
import { heardParts } from "./heard/heard-parts";
import { type HeardStep, isHeardStep } from "./heard/heard-step";
import {
  useLessonPlayer,
  useLessonPlayerConfig,
  useShowsWritingAlternatives,
} from "./lesson-player-context";
import { useLessonInteraction } from "./lesson-player-interaction";
import { type LessonScreen } from "./lesson-player-screen";
import { type LessonPlayerState } from "./lesson-player-state";
import { LessonStepActions, PracticeActionBar } from "./lesson-step-actions";

/** The bar's main action, from its button or the Enter key: it leaves Explain behind. */
export function useRunPrimary(): () => void {
  const { actions, screen } = useLessonPlayer();
  const { setExplaining } = useLessonInteraction();

  return () => {
    const { primary, step } = screen;

    setExplaining(false);

    if (primary?.action === "startPractice") {
      actions.startPractice();
    } else if (primary?.action === "check") {
      actions.check();
    } else if (primary?.action === "tryAgain") {
      actions.tryAgain();
    } else if (primary?.action === "reveal" && step) {
      actions.dontKnow(step.id);
    } else {
      actions.continue();
    }
  };
}

/** A question's answer stays hidden while the numbered picture it asks about is drawing, as its options are locked. */
export function useLessonPrimary(): LessonScreen["primary"] {
  const { screen } = useLessonPlayer();
  const isPictureDrawing = useIsRequiredPictureDrawing(screen.step);
  const { primary } = screen;

  return primary && isPictureDrawing && primary.action !== "continue"
    ? { ...primary, disabled: true }
    : primary;
}

function PromptAudio() {
  const { screen } = useLessonPlayer();
  const audio = usePromptAudio();
  const placed = usePlacedSound();

  if (placed) {
    return placed;
  }

  if (!audio || !screen.step || !isReadStep(screen.step)) {
    return null;
  }

  return <PromptAudioButton audio={audio} variant="icon" />;
}

function sketchExercise(screen: ReturnType<typeof useLessonPlayer>["screen"]) {
  const { step } = screen;

  return step?.kind === "activity" &&
    step.content.template === "sketch" &&
    screen.practice?.view === "exercise" &&
    !screen.notebook
    ? step.id
    : null;
}

/** What came out right has nothing to try again. */
function isSolved(state: LessonPlayerState, step: LessonScreen["step"]) {
  const result = step ? state.results[step.id] : undefined;
  return Boolean(result?.checked && result.isCorrect);
}

function LessonSecondAction({ sheet }: { sheet: boolean }) {
  const t = useExtracted();
  const { actions, screen, state } = useLessonPlayer();
  const showsAlternatives = useShowsWritingAlternatives();
  const { slots } = useLessonPlayerConfig();
  const { step } = screen;
  const take = state.failedTake;

  if (screen.isLast) {
    return slots.productNext;
  }

  if (take && take.stepId === step?.id) {
    return (
      <QuestionSecondAction
        onClick={(event) => pressKeepingFocus(event, () => actions.submitSpokenAnswer(take))}
      >
        {t("Try sending again")}
      </QuestionSecondAction>
    );
  }

  if (!sheet && !screen.notebook && screen.practice?.view === "debrief" && !isSolved(state, step)) {
    return (
      <QuestionSecondAction onClick={(event) => pressKeepingFocus(event, actions.tryAgain)}>
        {t("Try again")}
      </QuestionSecondAction>
    );
  }

  const sketch = sketchExercise(screen);

  if (sketch) {
    return <DeferSketch stepId={sketch} />;
  }

  const offered =
    step?.kind === "typedAnswer" &&
    state.phase === "playing" &&
    showsAlternatives &&
    !screen.canExplainFirst &&
    !isNumberAnswer(step.content.acceptedAnswers);

  if (!offered) {
    return null;
  }

  return (
    <QuestionDontKnow
      onPress={() => {
        actions.dontKnow(step.id);
        focusLessonAfterTurn();
      }}
    />
  );
}

/** A check that names its own problem (no words heard, a limit) says it where the learner answers. */
function useLessonCheckNote(): React.ReactNode {
  const { state } = useLessonPlayer();

  return useCheckNote({
    canResend: Boolean(state.failedTake),
    checking: state.phase === "checking",
    failed: state.checkFailed && !state.checkIssue,
  });
}

function DeferSketch({ stepId }: { stepId: string }) {
  const { actions, state, screen } = useLessonPlayer();

  useDeferOption(
    state.phase === "playing"
      ? () => (screen.practicingAgain ? actions.goBack() : actions.deferPractice?.(stepId))
      : null,
  );

  return null;
}

function LessonActions({ sheet = false }: { sheet?: boolean }) {
  const { actions, screen } = useLessonPlayer();
  const explain = useVerdictExplain();
  const primary = useLessonPrimary();
  const press = useRunPrimary();

  if (!primary) {
    return null;
  }

  return (
    <LessonStepActions
      sheet={sheet}
      backEnabled={explain.open || screen.canGoBack}
      onBack={explain.open ? () => explain.setOpen(false) : actions.goBack}
      secondary={<LessonSecondAction sheet={sheet} />}
    >
      <PromptAudio />

      <MainActionSlot>
        {!screen.isLast && (
          <QuestionMainAction
            action={primary.label}
            busy={primary.busy}
            className="[body:has([data-code-run-field]:focus)_&_[data-shortcut]]:invisible"
            disabled={primary.disabled}
            enter="host"
            id={sheet ? LESSON_EXPLAIN_PRIMARY_ID : LESSON_PRIMARY_ID}
            onClick={(event) => pressKeepingFocus(event, press)}
          />
        )}
      </MainActionSlot>
    </LessonStepActions>
  );
}

/**
 * A first miss's verdict leaves when the learner presses Try again or changes the answer, which a
 * screen reader can't see: it hears this once, and Check is back.
 */
function AnswerOpenAgain() {
  const t = useExtracted();
  const { screen, state } = useLessonPlayer();
  const { step } = screen;

  const open =
    step !== null &&
    state.phase === "playing" &&
    !state.missedTry &&
    state.selfCorrected.includes(step.id);

  return (
    <p className="sr-only" role="status">
      {open && t("Change your answer, then check it again.")}
    </p>
  );
}

function HeardBar(props: {
  onPress: () => void;
  primary: NonNullable<LessonScreen["primary"]>;
  step: HeardStep;
}) {
  const { HeardActionBar } = heardParts.useRequiredModule();
  return <HeardActionBar {...props} />;
}

/**
 * After a check the bar is the verdict: it grows upward in the verdict's tone, with the right
 * answer, one reason and the row that opens Explain. `boardMisses` are the pairs a match board's
 * learner first confused, which Explain lists.
 */
export function LessonActionBar({ boardMisses }: { boardMisses?: React.ReactNode }) {
  const { state, screen } = useLessonPlayer();
  const press = useRunPrimary();
  const { lesson, track } = useLessonPlayerConfig();
  const { explaining, setExplaining } = useLessonInteraction();
  const primary = useLessonPrimary();
  const checkNote = useLessonCheckNote();
  const placedNote = usePlacedMainActionNote();
  const shown = useShownVerdict();
  const disputeNote = useSpokenDisputeNote(shown?.result.dispute);
  const explains = useExplains({ boardMisses, shown });

  if (!primary) {
    return null;
  }

  const { step } = screen;

  if (
    state.phase === "feedback" &&
    step?.kind === "activity" &&
    step.content.template === "sketch"
  ) {
    return (
      <PracticeActionBar
        content={step.content}
        readings={state.results[step.id]?.readings}
        onContinue={press}
      >
        <LessonActions />
      </PracticeActionBar>
    );
  }

  if (isHeardStep(step)) {
    return <HeardBar onPress={press} primary={primary} step={step} />;
  }

  const openExplain = (open: boolean) => {
    setExplaining(open);

    if (open && shown) {
      track({
        name: "Answer Explained",
        properties: {
          lesson_id: lesson.id,
          step_kind: shown.step.kind,
          verdict: getVerdict(shown),
        },
      });
    }
  };

  return (
    <VerdictExplain onOpenChange={openExplain} open={explains && explaining}>
      <TaskActionBar
        arrives={!state.reviewing}
        band={shown && <LessonVerdict explains={explains} shown={shown} />}
        note={checkNote ?? disputeNote ?? placedNote}
        tone={shown ? getVerdictTone(shown) : undefined}
      >
        <LessonActions />
      </TaskActionBar>

      <AnswerOpenAgain />

      {shown && explains && (
        <VerdictExplainPanel bar={<LessonActions sheet />}>
          <LessonExplain boardMisses={boardMisses} shown={shown} />
        </VerdictExplainPanel>
      )}
    </VerdictExplain>
  );
}
