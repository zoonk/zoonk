import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { lessonPlayerReducer } from "../lesson-player-reducer";
import { type LessonPlayerState, createInitialState } from "../lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonRunAnswers,
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { skipSteps } from "./lesson-flow";
import { revealGuess } from "./lesson-results";
import { resumeLesson } from "./lesson-resume";

function getOptionIds(step: PlayableLibraryStep): string[] {
  if (step.kind === "check") {
    return step.content.options.map((option) => option.id);
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    return step.content.options.map((option) => option.id);
  }

  return [];
}

function toFirstAnswer({
  first,
  firstAnswer,
}: {
  first: PlayableLibraryStep;
  firstAnswer: LessonPlayerAnswer | string;
}): LessonPlayerAnswer | null {
  if (typeof firstAnswer !== "string") {
    return firstAnswer;
  }

  if (!getOptionIds(first).includes(firstAnswer)) {
    return null;
  }

  return first.kind === "hook"
    ? { kind: "hook", optionId: firstAnswer }
    : { kind: "check", optionId: firstAnswer };
}

export function createStartingState({
  firstAnswer,
  lesson,
  openers,
  optionalStepIds,
  place,
  resume,
}: {
  firstAnswer: LessonPlayerAnswer | string | null;
  lesson: PlayableLibraryLesson;
  openers: readonly PlayableLibraryStep[];
  optionalStepIds: readonly string[];
  place?: LessonPlace;
  resume: LessonRunAnswers;
}): LessonPlayerState {
  const first = lesson.steps[0];
  const answer = first && firstAnswer ? toFirstAnswer({ first, firstAnswer }) : null;

  const state = skipSteps(
    createInitialState({
      ...lesson,
      hasMap: lesson.summary !== null,
      openers: answer ? [] : openers,
    }),
    optionalStepIds,
  );

  if (!first || !answer || place) {
    return resumeLesson(state, resume, place);
  }

  if (resume.some(({ stepId }) => stepId in state.steps)) {
    return resumeLesson(state, resume);
  }

  const answering =
    first.kind === "activity" && first.content.practice
      ? lessonPlayerReducer(state, { type: "practiceStarted" })
      : state;

  const selected = lessonPlayerReducer(answering, {
    answer,
    stepId: first.id,
    type: "selectAnswer",
  });

  const result =
    answer.kind === "hook" ? revealGuess({ optionId: answer.optionId, step: first }) : null;

  return result
    ? lessonPlayerReducer(selected, {
        counts: false,
        result,
        stepId: first.id,
        type: "checkResolved",
      })
    : selected;
}
