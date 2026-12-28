"use client";

import { AnswerFeelContext } from "@zoonk/learn/_components/answer-feel";
import { checksEachPair } from "@zoonk/learn/_components/match-board-state";
import { QuestionSourceContext } from "@zoonk/learn/_components/question-pages";
import { RevealWhenShown } from "@zoonk/learn/_components/reveal-when-shown";
import { playSound } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { useLayoutEffect, useMemo } from "react";
import { SCREEN_TURN_CLASS, type ScreenTurn } from "../components/screen-turn";
import {
  FILL_FOR_ENDINGS_CLASS,
  FILL_FOR_WORD_BANK_CLASS,
  PlayerContentFrame,
} from "../components/step-layouts";
import { LessonCitation, LessonCitationLine } from "./_components/lesson-citation";
import { UpcomingPictures } from "./_components/lesson-pictures";
import { OrientationStrip } from "./_components/orientation-strip";
import { isDrawnBoard } from "./_utils/drawn-steps";
import { LESSON_CONTENT_ID } from "./_utils/lesson-focus";
import { hasWordBank, isLanguageStep } from "./_utils/lesson-steps";
import { BoardMissesContext } from "./feedback/board-misses";
import { LessonSpokenWords, localTake } from "./feedback/lesson-spoken-words";
import { isHeardStep } from "./heard/heard-step";
import { LessonRecapRow } from "./lesson-aside";
import { LessonNotice } from "./lesson-notice";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
import { type LessonPlayerState } from "./lesson-player-state";
import { type LessonStepResult, type PlayableLibraryStep } from "./lesson-player-types";
import { usePresentedStep } from "./lesson-prompt";
import { ScreenArrivalContext, useArrivalOf, useScreenArrival } from "./screen-arrival";
import { LessonStepView } from "./steps/lesson-step-view";

const PICTURES_AHEAD = 2;

function screenLayout(step?: PlayableLibraryStep) {
  if (isHeardStep(step)) {
    return "flex-1";
  }

  if (isDrawnBoard(step)) {
    return FILL_FOR_ENDINGS_CLASS;
  }

  return step && hasWordBank(step) ? FILL_FOR_WORD_BANK_CLASS : undefined;
}

/** The next turn of a conversation doesn't slide in: its thread moves up instead. */
export function LessonScreenFrame({
  children,
  turn: screenTurn,
}: {
  children: React.ReactNode;
  turn: ScreenTurn | null;
}) {
  const layout = screenLayout(usePresentedStep());
  const turn = useScreenArrival().continues ? null : screenTurn;

  useLayoutEffect(() => {
    document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTo({ top: 0 });
  }, []);

  return (
    <div
      className={cn("flex w-full flex-col", layout, turn && SCREEN_TURN_CLASS[turn])}
      data-slot="lesson-screen"
      data-turn={turn ?? undefined}
    >
      {children}
    </div>
  );
}

function showsSortedBoard(step: PlayableLibraryStep) {
  return (
    checksEachPair(step) ||
    (step.kind === "activity" && step.content.template === "categorize" && !isDrawnBoard(step))
  );
}

/** A lesson that's heard is short and has nothing but its pictures, so all of them are here if the signal goes. */
function getUpcomingSteps(state: LessonPlayerState) {
  const ahead = isHeardStep(state.steps[state.queue[state.position] ?? ""])
    ? state.queue.length
    : PICTURES_AHEAD;

  return state.queue
    .slice(state.position + 1, state.position + 1 + ahead)
    .flatMap((id) => state.steps[id] ?? []);
}

/** The words heard in an answer said out loud. */
function WordsHeard({
  isFreshCheck,
  result: { dispute, disputed, heard },
  step,
}: {
  isFreshCheck: boolean;
  result: LessonStepResult;
  step: PlayableLibraryStep;
}) {
  return heard && step.kind === "spokenAnswer" && !disputed ? (
    <PlayerContentFrame className="pb-6">
      <LessonSpokenWords
        heard={heard}
        key={dispute?.takeId}
        language={step.content.language}
        take={localTake(dispute, isFreshCheck)}
      />
    </PlayerContentFrame>
  ) : null;
}

/** A tool the learner is still trying isn't checked: it shows its own try. */
function getShownResult({
  isShown,
  state,
  step,
}: {
  isShown: boolean;
  state: LessonPlayerState;
  step: PlayableLibraryStep;
}) {
  const missedTry = isShown && step.kind !== "activity" ? state.missedTry : null;
  return state.results[step.id] ?? missedTry ?? undefined;
}

/**
 * A check adds nothing under the question: its verdict is the bottom bar's. What the check judged
 * is marked where the learner answered: on a first miss they fix themselves too, and on the words
 * heard in an answer said out loud, until the learner disputes that take.
 */
export function LessonStage({
  isShown,
  onBoardMisses,
  step,
  turn,
}: {
  isShown: boolean;
  /** Takes the pairs a match board's learner first confused, for Explain. */
  onBoardMisses: (misses: React.ReactNode) => void;
  step: PlayableLibraryStep;
  turn: ScreenTurn | null;
}) {
  const presented = usePresentedStep() ?? step;
  const { actions, state } = useLessonPlayer();
  const { soundsEnabled } = useLessonPlayerConfig();
  const result = getShownResult({ isShown, state, step });
  const isChecked = isShown && state.phase === "feedback" && step.id in state.results;

  const isFreshCheck = isChecked && !state.reviewing;
  const checkedBoard = isFreshCheck && showsSortedBoard(step);

  const arrival = useArrivalOf({ isShown, step, turn });

  const feel = useMemo(
    () => ({
      arrives: isShown && !state.reviewing,
      onPick: () => playSound("select", { silent: !soundsEnabled }),
    }),
    [isShown, soundsEnabled, state.reviewing],
  );

  const citation =
    isShown && !isChecked && !isLanguageStep(presented) && !isHeardStep(presented)
      ? (presented.citation ?? null)
      : null;

  const source = citation && <LessonCitationLine citation={citation} />;

  const stepView = (
    <LessonStepView
      answer={state.answers[step.id]}
      isLocked={isShown && state.phase !== "playing"}
      onAnswer={(answer) => actions.selectAnswer(step.id, answer)}
      recap={<LessonRecapRow />}
      result={result}
      step={step}
    />
  );

  return (
    <div className={cn("flex w-full flex-col", screenLayout(presented))} data-slot="lesson-stage">
      {!isHeardStep(presented) && <OrientationStrip step={presented} />}
      {isShown && <LessonNotice />}

      <ScreenArrivalContext value={arrival}>
        <LessonScreenFrame turn={turn}>
          {checkedBoard && <RevealWhenShown fromTop />}
          <AnswerFeelContext value={feel}>
            <BoardMissesContext value={onBoardMisses}>
              <QuestionSourceContext value={source}>{stepView}</QuestionSourceContext>
            </BoardMissesContext>
          </AnswerFeelContext>
        </LessonScreenFrame>
      </ScreenArrivalContext>

      {result && <WordsHeard isFreshCheck={isFreshCheck} result={result} step={step} />}

      {isShown && (
        <>
          <LessonCitation citation={citation} />
          <UpcomingPictures steps={getUpcomingSteps(state)} />
        </>
      )}
    </div>
  );
}
