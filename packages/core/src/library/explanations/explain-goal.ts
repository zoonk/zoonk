import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";

export type ExplainGoal = {
  country: string | null;
  id: string;
  isGuest: boolean;
  language: string;
  question: string;
  /** The learner's own material the question is about; its explanation stays theirs. */
  sourceIds: string[];
  title: string;
  userId: string;
  answered: boolean;
  /** The question was too harmful to explain; its explanation says so instead. */
  declined: boolean;
};

/** Written only by the explanation's run: learners can't write `details.declined`. */
export function isDeclinedExplanation(details: Record<string, unknown>): boolean {
  return details.declined === true;
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export async function loadExplainGoal(goalId: string): Promise<ExplainGoal | null> {
  const goal = await prisma.goal.findUnique({
    include: {
      goalSources: { select: { sourceId: true }, where: { origin: "upload" } },
      plan: {
        select: {
          items: {
            select: { lesson: { select: { contentStatus: true } } },
            where: { kind: "lesson" },
          },
        },
      },
      user: { select: { isAnonymous: true } },
    },
    where: { id: goalId },
  });

  if (goal?.kind !== "explain") {
    return null;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};

  return {
    answered: (goal.plan?.items ?? []).some((item) => item.lesson?.contentStatus === "completed"),
    country: goal.contentCountry,
    declined: isDeclinedExplanation(details),
    id: goal.id,
    isGuest: goal.user.isAnonymous,
    language: goal.language,
    question:
      typeof details.question === "string" && details.question.trim()
        ? details.question
        : goal.prompt,
    sourceIds: goal.goalSources.map((source) => source.sourceId),
    title: goal.title,
    userId: goal.userId,
  };
}

/** A question too harmful to explain: nothing is written for it, and its explanation says why. */
export async function declineExplanation(goalId: string): Promise<void> {
  const [goal] = await prisma.$queryRaw<{ userId: string }[]>`
    UPDATE goals
    SET details = jsonb_set(details, '{declined}', 'true'::jsonb)
    WHERE id = ${goalId}::uuid AND kind = 'explain'
    RETURNING user_id AS "userId"
  `;

  if (goal) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
}
