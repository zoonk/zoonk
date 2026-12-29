import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { type UpcomingChallengeQuestionsRequest } from "@zoonk/core/checkpoints/challenge-questions";
import { listListeningPartsToPrepare } from "@zoonk/core/exams/listening/prepare-listening-part";
import { requestLessonGenerationFor } from "@zoonk/core/lookahead/request-lesson-generation";
import {
  type GoalPreparationAccess,
  getGoalPreparationAccessFor,
} from "@zoonk/core/lookahead/session-preparation";
import { requestAheadQuestionsFor } from "@zoonk/core/stops/ahead-questions";
import { settleEach } from "../../_shared/workflow-report";
import { requestLiveLessonWriting } from "../../lessons/lesson-writing-request";
import { ensureExamWords } from "../../research/steps/exam-words-steps";

export type SessionPreparationRequest = {
  goalId: string;
  lessonsAskedAt: number | null;
  platform?: AnalyticsPlatform | null;
  userId: string;
};

type ChallengeQuestions = Extract<UpcomingChallengeQuestionsRequest, { status: "start" }>;

type Access = GoalPreparationAccess;

type ReadyAccess = Extract<Access, { goalId: string }>;

export type PreparationDecision =
  | { goalId: string; status: "guest" | "nothingToWrite" }
  | { status: "skipped" }
  | {
      challengeQuestions: ChallengeQuestions | null;
      goalId: string;
      listening: boolean;
      status: "ready";
    };

async function readChallengeQuestions(access: ReadyAccess): Promise<ChallengeQuestions | null> {
  "use step";
  const { goalId, userId } = access;
  const data = await requestAheadQuestionsFor({ goalId, userId });
  return data.status === "start" ? data : null;
}

async function hasListeningToPrepare({ goalId, userId }: ReadyAccess): Promise<boolean> {
  "use step";
  const toPrepare = await listListeningPartsToPrepare({ goalId, userId });
  return Boolean(toPrepare && toPrepare.parts.length > 0);
}

export async function requestGuestLessonStep({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<{ forExam: boolean } | null> {
  "use step";

  const writing = await requestLiveLessonWriting({
    lessonId,
    request: () => requestLessonGenerationFor({ lessonId, userId }),
  });

  return writing.status === "start" ? { forExam: writing.forExam } : null;
}

async function readAccessStep(request: SessionPreparationRequest): Promise<Access> {
  "use step";

  return getGoalPreparationAccessFor(request);
}

/**
 * Decides by the learner's id what their write left to prepare. Only a signed-in learner's
 * preparation writes the questions the upcoming fight and Reviews need.
 */
export async function decidePreparationStep(
  request: SessionPreparationRequest,
): Promise<PreparationDecision> {
  const access = await readAccessStep(request);

  if (access.status === "guest") {
    return { goalId: access.goalId, status: "guest" };
  }

  if (access.status === "nothingToWrite") {
    return { goalId: request.goalId, status: "nothingToWrite" };
  }

  if (access.status !== "ready") {
    return { status: "skipped" };
  }

  await ensureExamWords({ goalId: access.goalId, userId: access.userId });

  const [{ challengeQuestions }, listening] = await Promise.all([
    settleEach({ challengeQuestions: readChallengeQuestions(access) }),
    hasListeningToPrepare(access),
  ]);

  return {
    challengeQuestions: challengeQuestions ?? null,
    goalId: access.goalId,
    listening,
    status: "ready",
  };
}
