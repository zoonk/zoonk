import { type Goal, type ProfileQuestion, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { loadProfileQuestionState } from "../../profile/questions/_utils/profile-question-state";
import {
  AUDIENCE_GOALS,
  hasAudienceQuestions,
  supportsGoalAudience,
} from "./goal-audience-evidence";

const GOAL_PAGE_SIZE = 50;

const AUDIENCE_PAGE_SELECT = {
  audienceBuildStartedAt: true,
  details: true,
  id: true,
  kind: true,
  language: true,
  planRevealedAt: true,
  replacesGoalId: true,
} as const;

type AudiencePageGoal = Pick<Goal, keyof typeof AUDIENCE_PAGE_SELECT>;

export function changesAudienceAnswers(questions: readonly ProfileQuestion[]): boolean {
  return questions.includes("work") || questions.includes("studies");
}

async function forEachAudienceGoalPage({
  afterId,
  onPage,
  tx,
  userId,
  waitingAt,
}: {
  afterId?: string;
  onPage: (goals: AudiencePageGoal[]) => Promise<void>;
  tx: TransactionClient;
  userId: string;
  waitingAt?: Date;
}): Promise<void> {
  const goals = await tx.goal.findMany({
    orderBy: { id: "asc" },
    select: AUDIENCE_PAGE_SELECT,
    take: GOAL_PAGE_SIZE,
    where: {
      ...AUDIENCE_GOALS,
      AND: [
        {
          OR: [
            { audienceBuildStartedAt: { not: null } },
            { planRevealedAt: { not: null } },
            ...(waitingAt
              ? [{ audienceWaitReleasedAt: null, audienceWaitUntil: { gt: waitingAt } }]
              : []),
          ],
        },
      ],
      audienceChoice: null,
      ...(afterId && { id: { gt: afterId } }),
      userId,
    },
  });

  const last = goals.at(-1);

  if (!last) {
    return;
  }

  await onPage(goals.filter((goal) => supportsGoalAudience(goal)));

  if (goals.length === GOAL_PAGE_SIZE) {
    await forEachAudienceGoalPage({ afterId: last.id, onPage, tx, userId, waitingAt });
  }
}

export async function releaseGoalAudienceWaits({
  tx,
  userId,
}: {
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  const state = await loadProfileQuestionState({ client: tx, userId });

  if (state.profile?.memoryEnabled === false) {
    return;
  }

  const now = new Date();

  await forEachAudienceGoalPage({
    onPage: async (goals) => {
      const ready = goals.filter((goal) => !hasAudienceQuestions({ goal, state }));

      if (ready.length > 0) {
        await tx.goal.updateMany({
          data: { audienceWaitReleasedAt: now },
          where: {
            audienceWaitReleasedAt: null,
            audienceWaitUntil: { gt: now },
            id: { in: ready.map(({ id }) => id) },
          },
        });
      }

      await oweFollowUps({
        db: tx,
        followUps: ready.flatMap((goal) =>
          goal.audienceBuildStartedAt || goal.planRevealedAt
            ? [{ input: { goalId: goal.id }, kind: "judgeGoalAudience" as const }]
            : [],
        ),
        userId,
      });
    },
    tx,
    userId,
    waitingAt: now,
  });
}

export async function releaseGoalAudienceWaitsForMemoryOff({
  tx,
  userId,
}: {
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  const now = new Date();

  await tx.goal.updateMany({
    data: { audienceWaitReleasedAt: now },
    where: { audienceWaitReleasedAt: null, audienceWaitUntil: { gt: now }, userId },
  });

  await tx.goal.updateMany({
    data: { audienceClaimId: null },
    where: { audienceClaimId: { not: null }, userId },
  });

  await oweAudienceBackgroundReview({ tx, userId });
}

export async function oweAudienceBackgroundReview({
  tx,
  userId,
}: {
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  await forEachAudienceGoalPage({
    onPage: (goals) =>
      oweFollowUps({
        db: tx,
        followUps: goals.map(({ id }) => ({ input: { goalId: id }, kind: "judgeGoalAudience" })),
        userId,
      }),
    tx,
    userId,
  });
}
