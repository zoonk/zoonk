import "server-only";
import { prisma } from "@zoonk/db";
import { findRuleMistake } from "../language/patterns/mistake-rules";
import { findSavedAttempt, getAnswerAttemptId } from "../learner/_utils/answer-once";
import { type LearnerScope, getLearnerScope } from "../learner/_utils/learner-scope";
import { saveDayBeforeActivity } from "../sessions/save-day-before-activity";
import { answerItemMistake } from "./_utils/answer-item-mistake";
import { answerLessonMistake } from "./_utils/answer-lesson-mistake";
import { getPracticeAnswerScope } from "./_utils/practice-answer-scope";
import { finishPracticeAnswer, readPracticeFeedback } from "./_utils/practice-feedback";
import { retryNotebookPractice } from "./_utils/practice-return";
import { startPracticeRound } from "./_utils/start-practice-round";
import { mistakesOf, visibleMistakeWhere } from "./_utils/visible-mistake";
import { type MistakePracticeAnswerInput } from "./contract";
import { getDrillKind } from "./mistake-drills";
import { isMistakeShowing } from "./mistake-item";
import { type MistakeReplay, loadMistakeReplay } from "./mistake-replay";
import { type MistakePracticeFeedback } from "./practice-feedback";

export type MistakePracticeAnswerResult =
  | { feedback: MistakePracticeFeedback; status: "ready" }
  | { status: "invalidItem" | "notFound" | "unauthorized" | "retryable" };

function matchesQuestion({
  input,
  mistakeId,
  replay,
}: {
  input: MistakePracticeAnswerInput;
  mistakeId: string;
  replay: MistakeReplay;
}) {
  return replay.kind === "item"
    ? "itemId" in input &&
        input.itemId === replay.item.id &&
        isMistakeShowing({ mistakeId, showing: input.showing })
    : "stepId" in input && input.stepId === replay.lesson.step.id;
}

/** A new answer must target the exact saved source of an open entry, in an order that entry showed. */
export function answerMistakePractice(input: {
  input: Extract<MistakePracticeAnswerInput, { itemId: string }>;
  mistakeId: string;
}): Promise<
  | Exclude<MistakePracticeAnswerResult, { status: "ready" }>
  | { status: "ready"; feedback: MistakePracticeFeedback & { answerId: string } }
>;
export function answerMistakePractice(input: {
  input: MistakePracticeAnswerInput;
  mistakeId: string;
}): Promise<MistakePracticeAnswerResult>;
export async function answerMistakePractice({
  input,
  mistakeId,
}: {
  input: MistakePracticeAnswerInput;
  mistakeId: string;
}): Promise<MistakePracticeAnswerResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  if ("stepId" in input && input.practiceRetry) {
    const result = await retryNotebookPractice({ input, learner, mistakeId });
    return result ? { feedback: result, status: "ready" } : { status: "invalidItem" };
  }

  return recordPracticeAnswer(input, mistakeId, learner);
}

async function recordPracticeAnswer(
  input: MistakePracticeAnswerInput,
  mistakeId: string,
  learner: LearnerScope,
): Promise<MistakePracticeAnswerResult> {
  const { userId } = learner;

  const missed = await prisma.orm.public.Mistake.where(visibleMistakeWhere)
    .where(mistakesOf(learner))
    .where({ id: mistakeId })
    .first();

  const ruleQuestion = missed ? null : await findRuleMistake({ learner, questionId: mistakeId });
  const mistake = missed ?? ruleQuestion;

  if (!mistake) {
    return { status: "notFound" };
  }

  const attemptId = getAnswerAttemptId({
    key: input.attemptId ?? crypto.randomUUID(),
    questionId: mistake.id,
    userId,
  });

  const [saved, scope] = await Promise.all([
    findSavedAttempt({ attemptId, userId }),
    getPracticeAnswerScope({ ...input.run, learner, mistakeId, timeZone: input.timeZone }),
  ]);

  if (!scope) {
    return { status: "notFound" };
  }

  const { goalId, timeZone } = scope;
  const feedback = saved && readPracticeFeedback(saved);

  if (feedback) {
    return {
      feedback: await finishPracticeAnswer({
        attempt: saved,
        feedback,
        input,
        mistakeId,
        replayed: true,
      }),
      status: "ready",
    };
  }

  if (!saved && mistake.status !== "open") {
    return { status: "invalidItem" };
  }

  const replay = ruleQuestion?.replay ?? (await loadMistakeReplay({ mistake, userId }));

  if (!replay || !matchesQuestion({ input, mistakeId: mistake.id, replay })) {
    return { status: "invalidItem" };
  }

  const kind = getDrillKind(mistake.cause);

  if (!saved) {
    if (!(await startPracticeRound({ attemptId, mistakeId, run: input.run, timeZone, userId }))) {
      return { status: "invalidItem" };
    }

    await saveDayBeforeActivity({ goalId, timeZone, userId });
  }

  if (replay.kind === "item" && "itemId" in input) {
    return answerItemMistake({
      attemptId,
      goalId,
      input,
      kind,
      mistake,
      replay,
      saved,
      timeZone,
      userId,
    });
  }

  if (replay.kind !== "lesson" || !("stepId" in input)) {
    return { status: "invalidItem" };
  }

  return answerLessonMistake({ attemptId, input, kind, mistake, replay, saved, timeZone, userId });
}
