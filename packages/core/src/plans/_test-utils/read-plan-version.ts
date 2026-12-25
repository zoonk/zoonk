import { db, foundRow } from "@zoonk/db";

/** The version a learner's change must move, or leave alone when it changes nothing the plan reads. */
export async function readPlanVersion({ plan }: { plan: { id: string } }) {
  return foundRow(
    await db.query.plans.findFirst({ columns: { inputVersion: true }, where: { id: plan.id } }),
  );
}
