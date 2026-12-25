import {
  type Goal,
  type ProfileQuestion,
  type TransactionClient,
  matching,
  tables,
} from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { loadProfileQuestionState } from "../../profile/questions/_utils/profile-question-state";
import {
  AUDIENCE_GOALS,
  hasAudienceQuestions,
  supportsGoalAudience,
} from "./goal-audience-evidence";

const GOAL_PAGE_SIZE = 50;

const AUDIENCE_PAGE_COLUMNS = {
  details: true,
  id: true,
  kind: true,
  language: true,
  planRevealedAt: true,
  replacesGoalId: true,
} as const;

type AudiencePageGoal = Pick<Goal, keyof typeof AUDIENCE_PAGE_COLUMNS>;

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
  const goals = await tx.query.goals.findMany({
    columns: AUDIENCE_PAGE_COLUMNS,
    limit: GOAL_PAGE_SIZE,
    orderBy: { id: "asc" },
    where: {
      ...AUDIENCE_GOALS,
      AND: [
        {
          OR: [
            { audienceBuildStartedAt: { isNotNull: true } },
            { planRevealedAt: { isNotNull: true } },
          ],
        },
      ],
      audienceChoice: { isNull: true },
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

/** One answer is enough: a learner who left for their first lesson may never reach the other. */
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

export async function dropAudienceJudgments({
  tx,
  userId,
}: {
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  await tx
    .update(tables.goals)
    .set({ audienceClaimId: null })
    .where(matching.goals({ audienceClaimId: { isNotNull: true }, userId }));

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
