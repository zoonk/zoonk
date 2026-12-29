import {
  comesBackAfterMiss,
  owesReturn as owesScreenReturn,
} from "@zoonk/core/lesson-player/lesson-run";
import {
  type LessonPlayerAnswer,
  type LessonRunAnswers,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { isDrawnBoard } from "./drawn-steps";
import { hasWordBank } from "./lesson-steps";

type Given = { answer: LessonPlayerAnswer | null | undefined; step: PlayableLibraryStep };

function readGiven({ answer, step }: Given) {
  return {
    answerKind: answer?.kind ?? (hasWordBank(step) ? step.kind : null),
    fromMemory: step.kind === "spokenAnswer" && step.fromMemory !== undefined,
  };
}

type Lesson = { targetLanguage: string | null };

/** The learner has already put a drawn board right, so nothing asks it again. */
export function comesBack({ targetLanguage, ...given }: Given & Lesson): boolean {
  return (
    !isDrawnBoard(given.step) &&
    comesBackAfterMiss({ ...readGiven(given), kind: given.step.kind, targetLanguage })
  );
}

/** `answers`: the ones the run has for this screen, oldest first. */
export function owesReturn({
  answers,
  step,
  targetLanguage,
}: Lesson & { answers: LessonRunAnswers; step: PlayableLibraryStep }): boolean {
  const tries = answers.filter((answer) => !answer.result.disputed);
  const [first] = tries;

  if (!first || !(first.counted ?? first.result.checked) || isDrawnBoard(step)) {
    return false;
  }

  // Working through a practice without a score is no miss.
  if (step.kind === "activity" && first.result.isCorrect) {
    return false;
  }

  return owesScreenReturn({
    kind: step.kind,
    targetLanguage,
    tries: tries.map(({ answer, isCorrect }) => ({ ...readGiven({ answer, step }), isCorrect })),
  });
}
