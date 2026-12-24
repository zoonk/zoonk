import { type Goal, type ProfileQuestion, type TransactionClient, and, or } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { loadProfileQuestionState } from "../../profile/questions/_utils/profile-question-state";
import {
  AUDIENCE_GOALS,
  hasAudienceQuestions,
  supportsGoalAudience,
} from "./goal-audience-evidence";

const GOAL_PAGE_SIZE = 50;

type AudiencePageGoal = Pick<
  Goal,
  "details" | "id" | "kind" | "language" | "planRevealedAt" | "replacesGoalId"
>;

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
  const goals = await tx.orm.public.Goal.where({ audienceChoice: null, userId })
    .where(AUDIENCE_GOALS)
    .where((goal) => or(goal.audienceBuildStartedAt.isNotNull(), goal.planRevealedAt.isNotNull()))
    .with((query) => afterId && query.where((goal) => goal.id.gt(afterId)))
    .orderBy((goal) => goal.id.asc())
    .limit(GOAL_PAGE_SIZE)
    .select("details", "id", "kind", "language", "planRevealedAt", "replacesGoalId")
    .all();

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
  await tx.orm.public.Goal.where((row) =>
    and(row.audienceClaimId.isNotNull(), row.userId.eq(userId)),
  ).updateAndCount({ audienceClaimId: null });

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
