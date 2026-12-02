"use client";

import { useCheckNote } from "@zoonk/learn/_components/check-note";
import {
  MainActionSlot,
  usePlacedMainActionNote,
  usePlacedSound,
} from "@zoonk/learn/_components/main-action-slot";
import {
  BackWithSecondAction,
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
import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef } from "react";
import { PromptAudioButton } from "../components/prompt-audio-button";
import { usePromptAudio } from "../player-audio-context";
import { TutorAskButton } from "../questions/tutor-dock";
import { useIsRequiredPictureDrawing } from "./_components/lesson-pictures";
import {
  LESSON_BACK_ID,
  LESSON_CONTENT_ID,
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
import {
  type LessonPlayerActions,
  useLessonPlayer,
  useLessonPlayerConfig,
} from "./lesson-player-context";
import { useLessonInteraction } from "./lesson-player-interaction";
import { type LessonScreen } from "./lesson-player-screen";

export function runPrimary({
  actions,
  screen,
}: {
  actions: LessonPlayerActions;
  screen: LessonScreen;
}): void {
  const { primary, step } = screen;

  if (primary?.action === "check") {
    actions.check();
  } else if (primary?.action === "tryAgain") {
    actions.tryAgain();
  } else if (primary?.action === "reveal" && step) {
    actions.dontKnow(step.id);
  } else {
    actions.continue();
  }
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

/** A written answer can be given up; one that has its explanation ahead offers that first instead. */
function DontKnow() {
  const { actions, screen, state } = useLessonPlayer();
  const { showWritingAlternatives = true } = useLessonPlayerConfig();
  const { step } = screen;

  const offered =
    step?.kind === "typedAnswer" &&
    state.phase === "playing" &&
    showWritingAlternatives &&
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
  const { setExplaining } = useLessonInteraction();
  const explain = useVerdictExplain();
  const primary = useLessonPrimary();

  if (!primary) {
    return null;
  }

  const press = () => {
    setExplaining(null);
    runPrimary({ actions, screen });
  };

  return (
    <QuestionActions>
      <BackWithSecondAction
        back={
          <QuestionBack
            disabled={!explain.open && !screen.canGoBack}
            id={sheet ? undefined : LESSON_BACK_ID}
            onClick={(event) =>
              explain.open ? explain.setOpen(false) : pressKeepingFocus(event, actions.goBack)
            }
          />
        }
      >
        <DontKnow />
      </BackWithSecondAction>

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

      <TutorAskButton suggestion={screen.struggleOffer ? "simpler" : undefined} />
    </QuestionActions>
  );
}

/** What the bar adds over the screen when it grows must not cover the answer the learner just gave. */
function useAnswerAboveBar() {
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = bar.current;
    const scroller = element?.closest(`#${LESSON_CONTENT_ID}`);

    if (!element || !scroller) {
      return;
    }

    const last = { height: element.offsetHeight };

    const observer = new ResizeObserver(() => {
      const height = element.offsetHeight;

      if (height > last.height) {
        scroller.scrollBy({ top: height - last.height });
      }

      last.height = height;
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return bar;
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

function getScreenName(screen: LessonScreen, position: number): string {
  return `${position}:${screen.step?.id ?? ""}`;
}

/**
 * After a check the bar is the verdict: it grows upward in the verdict's tone, with the right
 * answer, one reason and the row that opens Explain. `boardMisses` are the pairs a match board's
 * learner first confused, which Explain lists.
 */
export function LessonActionBar({ boardMisses }: { boardMisses?: React.ReactNode }) {
  const { screen, state } = useLessonPlayer();
  const { lesson, track } = useLessonPlayerConfig();
  const { explaining, setExplaining } = useLessonInteraction();
  const primary = useLessonPrimary();
  const checkNote = useLessonCheckNote();
  const placedNote = usePlacedMainActionNote();
  const shown = useShownVerdict();
  const explains = useExplains({ boardMisses, shown });
  const bar = useAnswerAboveBar();
  const name = getScreenName(screen, state.position);

  if (!primary) {
    return null;
  }

  const openExplain = (open: boolean) => {
    setExplaining(open ? name : null);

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
    <VerdictExplain onOpenChange={openExplain} open={explains && explaining === name}>
      <TaskActionBar
        arrives={!state.reviewing}
        band={shown && <LessonVerdict explains={explains} shown={shown} />}
        note={checkNote ?? placedNote}
        ref={bar}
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
