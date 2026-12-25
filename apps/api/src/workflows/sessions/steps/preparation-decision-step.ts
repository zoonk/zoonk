import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { type UpcomingChallengeQuestionsRequest } from "@zoonk/core/checkpoints/challenge-questions";
import { listListeningPartsToPrepare } from "@zoonk/core/exams/listening/prepare-listening-part";
import { requestClaimQuestionsFor } from "@zoonk/core/lookahead/claim-questions";
import { requestLessonGenerationFor } from "@zoonk/core/lookahead/request-lesson-generation";
import {
  type GoalPreparationAccess,
  getGoalPreparationAccessFor,
} from "@zoonk/core/lookahead/session-preparation";
import { requestFightQuestionsFor } from "@zoonk/core/stops/fight-questions";
import { settleEach } from "../../_shared/workflow-report";
import { type LessonContentInput } from "../../lessons/lesson-content-workflow";
import { requestLiveLessonWriting } from "../../lessons/lesson-writing-request";
import { ensureExamWords } from "../../research/steps/exam-words-steps";

export type SessionPreparationRequest = {
  goalId: string;
  lessonsAskedAt: number | null;
  platform?: AnalyticsPlatform | null;
  userId: string;
};

export type ClaimQuestions = { skillIds: string[] };

type ChallengeQuestions = Extract<UpcomingChallengeQuestionsRequest, { status: "start" }>;

type Access = GoalPreparationAccess;

type ReadyAccess = Extract<Access, { goalId: string }>;

export type PreparationDecision =
  | { goalId: string; status: "guest" }
  | { status: "skipped" }
  | {
      challengeQuestions: ChallengeQuestions | null;
      claimQuestions: ClaimQuestions | null;
      goalId: string;
      listening: boolean;
      status: "ready";
    };

async function readClaimQuestions(access: ReadyAccess): Promise<ClaimQuestions | null> {
  "use step";
  const { goalId, userId } = access;
  const data = await requestClaimQuestionsFor({ goalId, userId });
  return data.status === "start" ? { skillIds: data.skillIds } : null;
}

async function readChallengeQuestions(access: ReadyAccess): Promise<ChallengeQuestions | null> {
  "use step";
  const { goalId, userId } = access;
  const data = await requestFightQuestionsFor({ goalId, userId });
  return data.status === "start" ? data : null;
}

async function hasListeningToPrepare({ goalId, userId }: ReadyAccess): Promise<boolean> {
  "use step";
  const toPrepare = await listListeningPartsToPrepare({ goalId, userId });
  return Boolean(toPrepare && toPrepare.parts.length > 0);
}

export async function requestGuestLessonStep({
  lessonId,
  platform,
  userId,
}: {
  lessonId: string;
  platform: AnalyticsPlatform | null;
  userId: string;
}): Promise<LessonContentInput | null> {
  "use step";

  const writing = await requestLiveLessonWriting({
    lessonId,
    request: () => requestLessonGenerationFor({ lessonId, userId }),
  });

  return writing.status === "start"
    ? {
        analytics: { ...writing.analytics, platform },
        forExam: writing.forExam,
        lessonId,
        wait: "learner",
      }
    : null;
}

async function readAccessStep(request: SessionPreparationRequest): Promise<Access> {
  "use step";

  return getGoalPreparationAccessFor(request);
}

/**
 * Decides by the learner's id what their write left to prepare. Only a signed-in learner's
 * preparation writes the questions their claims and the upcoming challenges need.
 */
export async function decidePreparationStep(
  request: SessionPreparationRequest,
): Promise<PreparationDecision> {
  const access = await readAccessStep(request);

  if (access.status === "guest") {
    return { goalId: access.goalId, status: "guest" };
  }

  if (access.status !== "ready") {
    return { status: "skipped" };
  }

  await ensureExamWords({ goalId: access.goalId, userId: access.userId });

  const [{ claimQuestions, challengeQuestions }, listening] = await Promise.all([
    settleEach({
      challengeQuestions: readChallengeQuestions(access),
      claimQuestions: readClaimQuestions(access),
    }),
    hasListeningToPrepare(access),
  ]);

  return {
    challengeQuestions: challengeQuestions ?? null,
    claimQuestions: claimQuestions ?? null,
    goalId: access.goalId,
    listening,
    status: "ready",
  };
}
