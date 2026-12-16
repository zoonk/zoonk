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
}: {
  afterId?: string;
  onPage: (goals: AudiencePageGoal[]) => Promise<void>;
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  const goals = await tx.goal.findMany({
    orderBy: { id: "asc" },
    select: AUDIENCE_PAGE_SELECT,
    take: GOAL_PAGE_SIZE,
    where: {
      ...AUDIENCE_GOALS,
      AND: [{ OR: [{ audienceBuildStartedAt: { not: null } }, { planRevealedAt: { not: null } }] }],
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
    await forEachAudienceGoalPage({ afterId: last.id, onPage, tx, userId });
  }
}

/**
 * A goal whose build already started reads a late work or studies answer here: one answer is
 * enough, since a learner who left for their first lesson may never reach the other.
 */
export async function oweAudienceJudgments({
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

  const answered = state.answers.some(
    ({ outcome, question }) => outcome === "answered" && changesAudienceAnswers([question]),
  );

  await forEachAudienceGoalPage({
    onPage: (goals) =>
      oweFollowUps({
        db: tx,
        followUps: goals
          .filter((goal) => answered || !hasAudienceQuestions({ goal, state }))
          .map(({ id }) => ({ input: { goalId: id }, kind: "judgeGoalAudience" })),
        userId,
      }),
    tx,
    userId,
  });
}

/** Memory turned off: a judgment under way can't save, and one already made is dropped. */
export async function dropAudienceJudgments({
  tx,
  userId,
}: {
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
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
