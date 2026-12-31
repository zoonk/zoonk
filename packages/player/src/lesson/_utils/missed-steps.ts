import { awaitsReturn, comesBackAfterMiss } from "@zoonk/core/lesson-player/lesson-run";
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

/** What a missed line asks when it comes back: one said from memory is built, and one read is heard. */
function readReturn(step: PlayableLibraryStep): string | null {
  const { kind, sentence } =
    step.kind === "spokenAnswer"
      ? { kind: step.fromMemory ? "reading" : "listening", sentence: step.listening?.sentence }
      : { kind: step.kind, sentence: "exercise" in step ? step.exercise.sentence : null };

  return sentence && (kind === "reading" || kind === "listening")
    ? `${kind}: ${sentence.sentence}`
    : null;
}

/** A line missed both built and said would come back as one question asked twice in a row. */
export function returnsAs(
  step: PlayableLibraryStep,
  others: readonly (PlayableLibraryStep | undefined)[],
): boolean {
  const asked = readReturn(step);
  return asked !== null && others.some((other) => other && readReturn(other) === asked);
}

/**
 * Whether a missed screen has already been asked again, or null for one that never is. `answers`:
 * the ones the run has for it, oldest first.
 */
export function readSecondTurn({
  answers,
  step,
  targetLanguage,
}: Lesson & { answers: LessonRunAnswers; step: PlayableLibraryStep }): "owed" | "played" | null {
  const tries = answers.filter((answer) => !answer.result.disputed);
  const [first] = tries;

  // Working through a practice without a score is no miss.
  const isMiss =
    first &&
    (first.counted ?? first.result.checked) &&
    !first.isCorrect &&
    !(step.kind === "activity" && first.result.isCorrect);

  if (!isMiss || !comesBack({ answer: first.answer, step, targetLanguage })) {
    return null;
  }

  return awaitsReturn(
    tries.map(({ answer, isCorrect }) => ({ ...readGiven({ answer, step }), isCorrect })),
  )
    ? "owed"
    : "played";
}
