import { type PlanChange, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

const UNDOABLE_KINDS = new Set(["edited", "testedOut"]);

function toIsoDay(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

async function snapshotPlan(planId: string) {
  const plan = foundRow(
    await db.query.plans.findFirst({
      where: { id: planId },
      with: { goal: true, items: { orderBy: { position: "asc" } } },
    }),
  );

  return {
    inputsKey: plan.inputsKey,
    items: plan.items.map((item) => ({
      chapterId: item.chapterId,
      completedAt: item.completedAt?.toISOString() ?? null,
      facts: item.facts,
      id: item.id,
      kind: item.kind,
      lessonId: item.lessonId,
      lessons: item.lessons,
      minutes: item.minutes,
      skillId: item.skillId,
      stageId: item.stageId,
      status: item.status,
      titleSnapshot: item.titleSnapshot,
    })),
    sourceSkillIds: plan.sourceSkillIds,
    state: {
      goal: { targetDate: toIsoDay(plan.goal.targetDate) },
      graph: plan.graph,
      settings: plan.settings,
    },
    todaySession: null,
  };
}

export async function planChangeFixture(
  attrs: FixtureAttrs<PlanChange, "payload"> & Pick<PlanChange, "planId">,
) {
  const change = foundRow(
    await db
      .insert(tables.planChanges)
      .values({ kind: "addLesson", reason: "Test reason for the change", ...attrs })
      .returning(),
  );

  if (UNDOABLE_KINDS.has(change.kind) && change.status === "applied") {
    await db
      .insert(tables.planChangeSnapshots)
      .values({ changeId: change.id, plan: await snapshotPlan(change.planId) });
  }

  return change;
}
