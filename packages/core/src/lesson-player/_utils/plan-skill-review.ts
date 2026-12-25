import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { applyAnswerToLearnerSkill } from "../../learner/_utils/update-learner-skill";
import { gradeLessonAnswers } from "../../learner/answer-rating";
import { loadExamWritingSkillIdsForLearner } from "../../learner/writing-skills";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { lessonStepAnswerSchema } from "../contract";
import { isAnswerableStep, playedTurns } from "../lesson-run";
import { type CompletionStep } from "./load-playable-steps";
import { type loadPlayedLesson } from "./load-played-lesson";

/** Include answers from every unfinished sitting, not only the current run. */
export async function loadLessonAttempts({
  sittings,
  steps,
  userId,
}: {
  sittings: Awaited<ReturnType<typeof loadPlayedLesson>>["sittings"];
  steps: CompletionStep[];
  userId: string;
}) {
  const answerable = steps.filter((step) => isAnswerableStep(step)).map((step) => step.id);

  const boards = new Set(steps.filter((step) => step.isMatch).map((step) => step.id));

  const since = sittings[0]?.startedAt;

  const attempts = await db.query.attempts.findMany({
    columns: {
      answer: true,
      answeredAt: true,
      id: true,
      isCorrect: true,
      itemId: true,
      score: true,
      skillId: true,
      stepId: true,
    },
    orderBy: { answeredAt: "asc" },
    where: {
      ...NOT_MISTAKE_PRACTICE,
      ...(since && { answeredAt: { gte: since } }),
      stepId: { in: [...answerable] },
      userId,
    },
  });

  return attempts.map(({ answer, ...attempt }) => ({
    ...attempt,
    inTurns: playedTurns(lessonStepAnswerSchema.safeParse(answer).data) !== null,
    isMatch: attempt.stepId !== null && boards.has(attempt.stepId),
  }));
}

/** Input answers are oldest first. */
type RunAnswer = {
  isCorrect: boolean;
  isMatch: boolean;
  score: number | null;
  skillId: string | null;
  stepId: string | null;
};

function toFirstAnswers(answers: readonly RunAnswer[]) {
  const screens = answers.flatMap((answer) =>
    answer.stepId ? [[answer.stepId, answer] as const] : [],
  );

  return [...new Map(screens.toReversed()).values()];
}

/** Direct retrieval still trains its skill. Never infer it from another answer after exploration or reveal. */
export function fallbackSkillIds({
  steps,
  firstSkillId,
  completedStepIds,
  planSkillIds,
}: {
  steps: CompletionStep[];
  firstSkillId: string | undefined;
  completedStepIds: ReadonlySet<string>;
  planSkillIds: readonly string[];
}) {
  const unscored = steps.filter((step) => step.explore || completedStepIds.has(step.id));
  const excluded = new Set(unscored.map((step) => step.skillId ?? firstSkillId));
  return planSkillIds.filter((id) => !excluded.has(id));
}

function getSkillsToReview({
  answers,
  planSkillIds,
}: {
  answers: readonly RunAnswer[];
  planSkillIds: readonly string[];
}): string[] {
  const trained = new Set(answers.map((answer) => answer.skillId));
  return planSkillIds.filter((skillId) => !trained.has(skillId));
}

/** Review a plan skill once per finished lesson, not per screen, so a long lesson cannot simulate multiple recall days. */
export async function reviewLessonPlanSkills({
  answers,
  planSkillIds,
  reviewedAt,
  timeZone,
  transaction,
  userId,
}: {
  answers: readonly RunAnswer[];
  planSkillIds: readonly string[];
  reviewedAt: Date;
  timeZone: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<boolean> {
  const grade = gradeLessonAnswers(toFirstAnswers(answers));
  const candidates = getSkillsToReview({ answers, planSkillIds });

  const written = await loadExamWritingSkillIdsForLearner({
    skillIds: candidates,
    tx: transaction,
    userId,
  });

  const skillIds = candidates.filter((id) => !written.has(id));

  if (!grade || skillIds.length === 0) {
    return false;
  }

  for (const skillId of skillIds.toSorted()) {
    // oxlint-disable-next-line no-await-in-loop -- Keep a deterministic skill lock order after the run lock.
    await applyAnswerToLearnerSkill(
      { answer: grade, learning: true, reviewedAt, skillId, timeZone, userId },
      transaction,
    );
  }

  return true;
}
