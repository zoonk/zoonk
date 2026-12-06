import { type ProfileQuestion, type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { loadProfileQuestionState } from "../../profile/questions/_utils/profile-question-state";
import { AUDIENCE_GOALS, hasAudienceQuestions } from "./goal-audience-evidence";

export function changesAudienceAnswers(questions: readonly ProfileQuestion[]): boolean {
  return questions.includes("work") || questions.includes("studies");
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

  const goals = await tx.goal.findMany({
    where: {
      ...AUDIENCE_GOALS,
      AND: [
        {
          OR: [
            { audienceBuildStartedAt: { not: null } },
            { audienceWaitUntil: { not: null } },
            { planRevealedAt: { not: null } },
          ],
        },
      ],
      audienceChoice: null,
      userId,
    },
  });

  const ready = goals.filter((goal) => !hasAudienceQuestions({ goal, state }));
  const now = new Date();

  const released = ready.filter(
    (goal) =>
      goal.audienceWaitUntil && goal.audienceWaitUntil > now && !goal.audienceWaitReleasedAt,
  );

  if (released.length > 0) {
    await tx.goal.updateMany({
      data: { audienceWaitReleasedAt: now },
      where: { id: { in: released.map(({ id }) => id) } },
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
}

export async function oweAudienceBackgroundReview({
  tx,
  userId,
}: {
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  const goals = await tx.goal.findMany({
    select: { id: true },
    where: {
      ...AUDIENCE_GOALS,
      AND: [{ OR: [{ audienceBuildStartedAt: { not: null } }, { planRevealedAt: { not: null } }] }],
      audienceChoice: null,
      userId,
    },
  });

  await oweFollowUps({
    db: tx,
    followUps: goals.map(({ id }) => ({ input: { goalId: id }, kind: "judgeGoalAudience" })),
    userId,
  });
}
