import {
  type Filter,
  type PlanItem,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { after } from "next/server";
import { awardCourseCertificates } from "../../certificates/_utils/award-course-certificate";
import { awardLanguageLevelCertificates } from "../../certificates/_utils/award-language-certificates";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { oweOpeningLessons } from "../../follow-ups/owe-goal-lessons";
import { trackLessonCanDos } from "../../language/units/can-do-events";

type SettledItem = Pick<PlanItem, "id" | "kind" | "planId">;

async function awardPlanCertificates(tx: TransactionClient, finished: readonly SettledItem[]) {
  const input = { attributableIds: finished.map(({ id }) => id), finished };
  const language = await awardLanguageLevelCertificates(tx, input);
  const course = await awardCourseCertificates(tx, input);
  return [...language, ...course];
}

/**
 * Finishes what closes a block, one passed over or lost before included. Only owned items change; a
 * finished one, and one a test covered, keep their status and date. `wasTodo` is whether it was
 * still owed.
 */
export async function completePlanItem(
  tx: TransactionClient,
  { now, planItemId, userId }: { now: Date; planItemId: string; userId: string },
) {
  const item = await tx.query.planItems.findFirst({
    columns: { id: true, kind: true, planId: true, status: true },
    where: { id: planItemId, plan: { goal: { userId } }, status: { in: ["todo", "skipped"] } },
  });

  if (!item) {
    return { certificateCodes: [], completed: false, wasTodo: false };
  }

  foundRow(
    await tx
      .update(tables.planItems)
      .set({ completedAt: now, status: "done" })
      .where(eq(tables.planItems.id, planItemId))
      .returning({ id: tables.planItems.id }),
  );

  return {
    certificateCodes: await awardPlanCertificates(tx, [item]),
    completed: true,
    wasTodo: item.status === "todo",
  };
}

/** A lost fight no longer holds the path: it stays open to win. Whether it was still owed. */
export async function passOverPlanItem(
  tx: TransactionClient,
  { planItemId, userId }: { planItemId: string; userId: string },
): Promise<boolean> {
  const count =
    (
      await tx
        .update(tables.planItems)
        .set({ status: "skipped" })
        .where(matching.planItems({ id: planItemId, plan: { goal: { userId } }, status: "todo" }))
    ).rowCount ?? 0;

  return count > 0;
}

export type CheckedLanguageGoal = { id: string };

export type CompletedLessonItems = {
  certificateCodes: string[];
  languageGoals: CheckedLanguageGoal[];
  planItemIds: string[];
  /** Of these, the ones the learner's paths still owed. */
  wasTodoIds: string[];
};

/** The learner's own goals, and a company's only for a lesson started with that company. */
export function creditedGoals({
  runOrganizationId,
  userId,
}: {
  runOrganizationId: string | null;
  userId: string;
}) {
  return {
    OR: [
      { organizationId: { isNull: true } },
      ...(runOrganizationId ? [{ organizationId: runOrganizationId }] : []),
    ],
    userId,
  } satisfies Filter<"goals">;
}

/** Completes every plan occurrence of the lesson in the goals it's credited to, skipped ones included, since the learner studied it; scheduleLessonCanDos must run after commit for returned language goals. */
export async function completeLessonPlanItems(
  tx: TransactionClient,
  {
    lessonId,
    now,
    runOrganizationId,
    userId,
  }: { lessonId: string; now: Date; runOrganizationId: string | null; userId: string },
): Promise<CompletedLessonItems> {
  const goal = creditedGoals({ runOrganizationId, userId });

  const provisional = (
    await tx.execute<{ id: string }>(sql`
    SELECT i.id FROM plan_items i JOIN plans p ON p.id = i.plan_id JOIN goals g ON g.id = p.goal_id
    WHERE i.lesson_id = ${lessonId}::uuid AND g.user_id = ${userId}::uuid AND i.status = 'tested_out'
    AND (g.organization_id IS NULL OR g.organization_id = ${runOrganizationId}::uuid)
    AND EXISTS (SELECT 1 FROM plan_changes c WHERE c.plan_id = p.id AND c.kind = 'testedOut'
      AND c.status = 'applied' AND c.payload ? 'startedPastSkillIds' AND (c.payload->'planItemIds') ? i.id::text)
  `)
  ).rows;

  const open = await tx.query.planItems.findMany({
    columns: { id: true, status: true },
    where: { lessonId, plan: { goal }, status: { in: ["todo", "skipped"] } },
    with: { plan: { columns: { goalId: true } } },
  });

  const owed = open.filter((item) => item.status === "todo");

  const returned = new Set(
    open.flatMap((item) => (item.status === "skipped" ? item.plan.goalId : [])),
  );

  const checked = await tx
    .update(tables.planItems)
    .set({ completedAt: now, status: "done" })
    .where(
      matching.planItems({
        OR: [
          { status: { in: ["todo", "skipped"] } },
          { id: { in: provisional.map((item) => item.id) }, status: "testedOut" },
        ],
        lessonId,
        plan: { goal },
      }),
    )
    .returning({
      id: tables.planItems.id,
      kind: tables.planItems.kind,
      planId: tables.planItems.planId,
    });

  if (checked.length === 0) {
    return { certificateCodes: [], languageGoals: [], planItemIds: [], wasTodoIds: [] };
  }

  // A skipped lesson studied anyway puts its stage back on the path, and with it the stage's fight.
  await oweFollowUps({
    db: tx,
    followUps: [...returned].map((goalId) => ({ input: { goalId }, kind: "refreshPath" })),
    userId,
  });

  const certificateCodes = await awardPlanCertificates(tx, checked);

  await oweOpeningLessons(tx, {
    lessonId,
    planIds: [...new Set(checked.map((item) => item.planId))],
  });

  const languageGoals = await tx.query.goals.findMany({
    columns: { id: true },
    where: { kind: "language", plan: { id: { in: checked.map((item) => item.planId) } } },
  });

  return {
    certificateCodes,
    languageGoals,
    planItemIds: checked.map((item) => item.id),
    wasTodoIds: owed.map((item) => item.id),
  };
}

/** Call after the completion transaction commits so the checks see its plan items. */
export function scheduleLessonCanDos({
  goals,
  lessonId,
  userId,
}: {
  goals: readonly CheckedLanguageGoal[];
  lessonId: string;
  userId: string;
}): void {
  if (goals.length > 0) {
    after(() => trackLessonCanDos({ goals, lessonId, userId }));
  }
}
