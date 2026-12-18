import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type PlayerLessonOrder } from "@zoonk/core/profile/lens/lens-contract";
import { lessonPlayerReducer } from "../lesson-player-reducer";
import {
  type LessonPlayerState,
  type SituationContexts,
  createInitialState,
} from "../lesson-player-state";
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
  optionalStepIds,
  order,
  place,
  resume,
  situationContexts,
}: {
  firstAnswer: LessonPlayerAnswer | string | null;
  lesson: PlayableLibraryLesson;
  optionalStepIds: readonly string[];
  order?: Pick<PlayerLessonOrder, "noticeOwed" | "value">;
  place?: LessonPlace;
  resume: LessonRunAnswers;
  situationContexts: SituationContexts;
}): LessonPlayerState {
  const first = lesson.steps[0];
  const answer = first && firstAnswer ? toFirstAnswer({ first, firstAnswer }) : null;

  const state = skipSteps(
    createInitialState({ ...lesson, hasMap: lesson.summary !== null, situationContexts }, order),
    optionalStepIds,
  );

  if (!first || !answer || place) {
    return resumeLesson(state, resume, place);
  }

  if (resume.some(({ stepId }) => stepId in state.steps)) {
    return resumeLesson(state, resume);
  }

  const picked = lessonPlayerReducer(state, { answer, stepId: first.id, type: "selectAnswer" });

  // A case's held pick waits on its first decision, for Check.
  const selected =
    first.kind === "challenge" ? lessonPlayerReducer(picked, { type: "continue" }) : picked;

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
