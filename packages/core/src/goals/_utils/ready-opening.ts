import "server-only";
import { type Goal, type TransactionClient, asc, eq, foundRow, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { loadLanguageStart } from "../../language/levels/current-language-level";
import { getGoalStartLevel } from "../../library/curriculum/goal-course-level";
import { goalOpeningSkillSchema } from "../../library/curriculum/opening-graph";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { readCourseStart } from "../course-start-details";
import { type OpeningGoal, findOpening } from "../find-opening";

/** Once opened, no later plan replaces it. */
export function isOpeningStarted(goal: Pick<Goal, "openingStartedAt">): boolean {
  return goal.openingStartedAt !== null;
}

/**
 * The learner opened the goal's lesson 1 for this goal, in that start's write. A lesson tried before
 * the goal existed counts from the start that opens it again as the goal's lesson 1.
 */
export async function markOpeningStarted(
  tx: TransactionClient,
  { goalId, lessonId, now }: { goalId: string; lessonId: string; now: Date },
): Promise<boolean> {
  const { rowCount } = await tx
    .update(tables.goals)
    .set({ openingStartedAt: now })
    .where(
      matching.goals({ id: goalId, openingLessonId: lessonId, openingStartedAt: { isNull: true } }),
    );

  const count = rowCount ?? 0;

  return count > 0;
}

export async function resolveReadyOpening(tx: TransactionClient, goal: OpeningGoal) {
  const found = await findOpening(goal, tx);

  return found?.ready
    ? { openingLessonId: found.lesson.id, openingSkill: found.skill }
    : { openingLessonId: null, openingSkill: null };
}

/** Nothing once the plan exists: saving its path settles the first lesson. */
export async function refreshReadyOpening(tx: TransactionClient, goalId: string): Promise<void> {
  const goal = foundRow(
    await tx.query.goals.findFirst({
      where: { id: goalId },
      with: {
        goalSources: {
          columns: { sourceId: true },
          limit: 1,
          orderBy: (row) => [asc(row.goalId), asc(row.sourceId)],
          where: { origin: "upload" },
        },
        plan: { columns: { graph: true } },
      },
    }),
  );

  if (
    parsePlanGraph(goal.plan?.graph).skills.length > 0 ||
    goal.planRevealedAt ||
    isOpeningStarted(goal)
  ) {
    return;
  }

  const next = await resolveReadyOpening(tx, { ...goal, hasMaterial: goal.goalSources.length > 0 });

  if (next.openingLessonId === goal.openingLessonId) {
    return;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const saved = goalOpeningSkillSchema.safeParse(goal.openingSkill).data;

  const startsPastFirst =
    goal.kind === "language" && (await loadLanguageStart(goal, { db: tx })) === "A2";

  const fits =
    readCourseStart(details)?.chapterId ||
    (!startsPastFirst && saved?.skill.level === getGoalStartLevel({ details, kind: goal.kind }));

  if (next.openingLessonId || !fits) {
    foundRow(
      await tx
        .update(tables.goals)
        .set(next)
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id }),
    );
  }
}
