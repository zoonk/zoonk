import { db, matching, tables } from "@zoonk/db";

/** Review and practice scenarios have already taken the fight that ends each stage. */
export async function finishFightsFixture(planId: string) {
  const items = await db.query.planItems.findMany({ where: { planId } });
  const won = new Set(items.flatMap((item) => (item.kind === "boss" ? [item.stage] : [])));
  const stages = new Set(items.map((item) => item.stage)).difference(won);
  const position = Math.max(-1, ...items.map((item) => item.position)) + 1;

  await db
    .update(tables.planItems)
    .set({ status: "done" })
    .where(matching.planItems({ kind: "boss", planId }));

  if (stages.size === 0) {
    return;
  }

  await db
    .insert(tables.planItems)
    .values(
      [...stages].map((stage, index) => ({
        kind: "boss" as const,
        planId,
        position: position + index,
        stage,
        stageId: stage,
        status: "done" as const,
        titleSnapshot: "",
      })),
    );
}
