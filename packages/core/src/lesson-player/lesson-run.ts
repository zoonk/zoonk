import { type StepKind } from "@zoonk/db";
import { sumOf } from "@zoonk/utils/number";
import { type PlayableLibraryStep } from "./playable-lesson";

const READ_ONLY_KINDS = new Set<StepKind>([
  "alphabet",
  "explanation",
  "hook",
  "summary",
  "vocabulary",
  "workedExample",
]);

/** Every answerable step is required to finish unless an explicit completion exception applies. */
export function isAnswerableStep(step: { kind: StepKind }): boolean {
  return !READ_ONLY_KINDS.has(step.kind);
}

/** The lines a language lesson asks for. A match board isn't one: it's put right as it's played. */
const LINE_KINDS = new Set<StepKind>([
  "fillBlank",
  "listening",
  "multipleChoice",
  "reading",
  "reply",
  "spokenAnswer",
  "translation",
  "typedAnswer",
]);

/** The answers made of tiles: a first miss is put right in place, on the same screen. */
const TILE_ANSWERS = new Set<string>(["fillBlank", "listening", "reading", "reply"]);

function isTileAnswer(answerKind: string | null | undefined): boolean {
  return TILE_ANSWERS.has(answerKind ?? "");
}

type AskedScreen = { kind: StepKind; targetLanguage: string | null };

/** Whether missing this kind of screen can bring it back at the lesson's end. */
export function canComeBack({ kind, targetLanguage }: AskedScreen): boolean {
  return (
    kind === "activity" || kind === "check" || (targetLanguage !== null && LINE_KINDS.has(kind))
  );
}

/** `answerKind` is null for a recording. `fromMemory`: it was said with its line covered. */
type GivenAnswer = { answerKind: string | null; fromMemory: boolean };

/** Saying a line again while reading it asks nothing new, so only one said from memory comes back. */
export function comesBackAfterMiss({
  answerKind,
  fromMemory,
  ...screen
}: AskedScreen & GivenAnswer): boolean {
  const readAloud = screen.kind === "spokenAnswer" && !fromMemory && !isTileAnswer(answerKind);
  return canComeBack(screen) && !readAloud;
}

export type ScreenTry = GivenAnswer & { isCorrect: boolean };

/** Whether a missed screen hasn't been asked again since, from its answers, oldest first. */
export function awaitsReturn(tries: readonly Omit<ScreenTry, "fromMemory">[]): boolean {
  const [first] = tries;

  if (!first || first.isCorrect) {
    return false;
  }

  return tries.length <= (isTileAnswer(first.answerKind) ? 2 : 1);
}

/** Whether the end of the lesson still has this screen to ask again. */
export function owesReturn({
  tries,
  ...screen
}: AskedScreen & { tries: readonly ScreenTry[] }): boolean {
  const [first] = tries;
  return first !== undefined && awaitsReturn(tries) && comesBackAfterMiss({ ...screen, ...first });
}

export type RunAttempt = { isCorrect: boolean; score?: number | null; stepId: string | null };

type RunStep = Pick<PlayableLibraryStep, "id" | "kind"> & { asked?: number };

type StepAttempt = Omit<RunAttempt, "stepId"> & { stepId: string };

export type LessonRunTally = {
  correctCount: number;
  incorrectCount: number;
  /** Every answerable screen was answered, or "I know this" passed every check. */
  isComplete: boolean;
  mistakesFixed: number;
};

function isStepAttempt(attempt: RunAttempt): attempt is StepAttempt {
  return attempt.stepId !== null;
}

/** Passing every check permits I know this to skip the other screens. */
function passedEveryCheck({
  attempts,
  steps,
}: {
  attempts: StepAttempt[];
  steps: RunStep[];
}): boolean {
  const rightStepIds = new Set(
    attempts.filter((attempt) => attempt.isCorrect).map((attempt) => attempt.stepId),
  );

  const checks = steps.filter((step) => step.kind === "check");

  return checks.length > 0 && checks.every((step) => rightStepIds.has(step.id));
}

/** A screen that asks several questions counts each, by the share its first answer got right. */
function countRight({ attempt, asked }: { asked: number; attempt: StepAttempt }): number {
  if (attempt.isCorrect) {
    return asked;
  }

  return asked === 1 ? 0 : Math.round((attempt.score ?? 0) * asked);
}

/** Attempts must be oldest first; count each screen's first answer once. Optional screens count when answered but never block completion. */
export function tallyLessonRun({
  attempts,
  optionalStepIds = new Set(),
  completedStepIds = new Set(),
  steps,
}: {
  attempts: RunAttempt[];
  optionalStepIds?: ReadonlySet<string>;
  completedStepIds?: ReadonlySet<string>;
  steps: RunStep[];
}): LessonRunTally {
  const answerable = steps.filter((step) => isAnswerableStep(step)).map((step) => step.id);
  const answerableIds = new Set(answerable);
  const required = steps.filter((step) => !optionalStepIds.has(step.id));

  const counted = attempts
    .filter((attempt) => isStepAttempt(attempt))
    .filter((attempt) => answerableIds.has(attempt.stepId));

  const firstAnswers = new Map<string, StepAttempt>();
  const fixed = new Set<string>();

  for (const attempt of counted) {
    const { isCorrect, stepId } = attempt;

    if (!firstAnswers.has(stepId)) {
      firstAnswers.set(stepId, attempt);
    } else if (isCorrect && !firstAnswers.get(stepId)?.isCorrect) {
      fixed.add(stepId);
    }
  }

  const askedBy = new Map(steps.map(({ asked = 1, id }) => [id, asked]));

  const results = [...firstAnswers.values()].map((attempt) => {
    const asked = askedBy.get(attempt.stepId) ?? 1;
    const right = countRight({ asked, attempt });
    return { right, wrong: asked - right };
  });

  return {
    correctCount: sumOf(results.map(({ right }) => right)),
    incorrectCount: sumOf(results.map(({ wrong }) => wrong)),
    isComplete:
      answerable.every(
        (stepId) =>
          optionalStepIds.has(stepId) || completedStepIds.has(stepId) || firstAnswers.has(stepId),
      ) || passedEveryCheck({ attempts: counted, steps: required }),
    mistakesFixed: fixed.size,
  };
}
