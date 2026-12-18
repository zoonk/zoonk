"use client";

import { useCheckNote } from "@zoonk/learn/_components/check-note";
import {
  MainActionSlot,
  usePlacedMainActionNote,
  usePlacedSound,
} from "@zoonk/learn/_components/main-action-slot";
import {
  QuestionActions,
  QuestionBack,
  QuestionDontKnow,
  QuestionMainAction,
} from "@zoonk/learn/_components/question-actions";
import { TaskActionBar } from "@zoonk/learn/_components/task-layout";
import {
  VerdictExplain,
  VerdictExplainPanel,
  useVerdictExplain,
} from "@zoonk/learn/_components/verdict-explain";
import { useSpokenDisputeNote } from "@zoonk/learn/speech/spoken-dispute";
import { useExtracted } from "next-intl";
import { PromptAudioButton } from "../components/prompt-audio-button";
import { usePromptAudio } from "../player-audio-context";
import { TutorAskButton } from "../questions/tutor-dock";
import { useIsRequiredPictureDrawing } from "./_components/lesson-pictures";
import {
  LESSON_EXPLAIN_PRIMARY_ID,
  LESSON_PRIMARY_ID,
  focusLessonAfterTurn,
  pressKeepingFocus,
} from "./_utils/lesson-focus";
import { isReadStep } from "./_utils/lesson-steps";
import { isNumberAnswer } from "./_utils/number-answer";
import {
  ChallengeVerdict,
  getChallengeVerdictTone,
  useChallengeVerdict,
} from "./feedback/challenge-verdict";
import { LessonExplain, useExplains } from "./feedback/lesson-explain";
import {
  LessonVerdict,
  getVerdict,
  getVerdictTone,
  useShownVerdict,
} from "./feedback/lesson-verdict";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
import { useLessonInteraction } from "./lesson-player-interaction";
import { type LessonScreen } from "./lesson-player-screen";
import { isSimulationStep } from "./steps/simulation/simulation-progress";
import { canKeep, useSituationHost } from "./steps/simulation/situation-host";
import { useSituationLeave } from "./steps/simulation/use-situation-leave";

/** The bar's main action, from its button or the Enter key: it leaves Explain behind. */
export function useRunPrimary(): () => void {
  const { actions, screen, state } = useLessonPlayer();
  const { setExplaining } = useLessonInteraction();
  const leaveSituation = useSituationLeave(state);

  return () => {
    const { primary, step } = screen;

    setExplaining(false);

    if (primary?.action === "check") {
      actions.check();
    } else if (primary?.action === "tryAgain") {
      actions.tryAgain();
    } else if (primary?.action === "reveal" && step) {
      actions.dontKnow(step.id);
    } else {
      leaveSituation();
      actions.continue();
    }
  };
}

/**
 * A question's answer stays hidden while the numbered picture it asks about is drawing, as its
 * options are locked. A rule with nowhere to save (a guest, no goal, no world) just continues.
 */
export function useLessonPrimary(): LessonScreen["primary"] {
  const { screen } = useLessonPlayer();
  const isPictureDrawing = useIsRequiredPictureDrawing(screen.step);
  const host = useSituationHost();
  const { primary, step } = screen;

  if (
    primary?.label === "saveRule" &&
    isSimulationStep(step) &&
    !canKeep(host, step.content.situation)
  ) {
    return { ...primary, label: "continue" };
  }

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

function DontKnow() {
  const { actions, screen, state } = useLessonPlayer();
  const { showWritingAlternatives = true } = useLessonPlayerConfig();
  const { step } = screen;

  const offered =
    step?.kind === "typedAnswer" &&
    state.phase === "playing" &&
    showWritingAlternatives &&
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

/**
 * The bar's row, which is also the foot of Explain's sheet on a phone (`sheet`): there the way back
 * closes Explain, and every control keeps its place.
 */
function LessonActions({ sheet = false }: { sheet?: boolean }) {
  const { actions, screen } = useLessonPlayer();
  const explain = useVerdictExplain();
  const primary = useLessonPrimary();
  const press = useRunPrimary();

  if (!primary) {
    return null;
  }

  return (
    <QuestionActions
      ask={<TutorAskButton offer={screen.struggleOffer ? "simpler" : undefined} />}
      back={
        <QuestionBack
          disabled={!explain.open && !screen.canGoBack}
          data-lesson-back={sheet ? undefined : true}
          onClick={(event) =>
            explain.open ? explain.setOpen(false) : pressKeepingFocus(event, actions.goBack)
          }
        />
      }
      secondary={<DontKnow />}
    >
      <PromptAudio />

      <MainActionSlot>
        <QuestionMainAction
          action={primary.label}
          busy={primary.busy}
          className="[body:has([data-code-run-field]:focus)_&_[data-slot=shortcut-kbd]]:invisible"
          disabled={primary.disabled}
          enter="host"
          id={sheet ? LESSON_EXPLAIN_PRIMARY_ID : LESSON_PRIMARY_ID}
          onClick={(event) => pressKeepingFocus(event, press)}
        />
      </MainActionSlot>
    </QuestionActions>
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

/**
 * After a check the bar is the verdict: it grows upward in the verdict's tone, with the right
 * answer, one reason and the row that opens Explain. `boardMisses` are the pairs a match board's
 * learner first confused, which Explain lists.
 */
export function LessonActionBar({ boardMisses }: { boardMisses?: React.ReactNode }) {
  const { state } = useLessonPlayer();
  const { lesson, track } = useLessonPlayerConfig();
  const { explaining, setExplaining } = useLessonInteraction();
  const primary = useLessonPrimary();
  const checkNote = useLessonCheckNote();
  const placedNote = usePlacedMainActionNote();
  const shown = useShownVerdict();
  const pick = useChallengeVerdict();
  const disputeNote = useSpokenDisputeNote(shown?.result.dispute);
  const explains = useExplains({ boardMisses, shown });

  if (!primary) {
    return null;
  }

  const getBand = () => {
    if (shown) {
      return <LessonVerdict explains={explains} shown={shown} />;
    }

    return pick && <ChallengeVerdict pick={pick} />;
  };

  const getTone = () => {
    if (shown) {
      return getVerdictTone(shown);
    }

    return pick ? getChallengeVerdictTone(pick) : undefined;
  };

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
        band={getBand()}
        note={checkNote ?? disputeNote ?? placedNote}
        tone={getTone()}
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
