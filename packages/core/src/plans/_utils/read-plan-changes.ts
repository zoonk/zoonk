import "server-only";
import { type PlanChange, and, prisma, related } from "@zoonk/db";

export type PlanChangeRow = Pick<
  PlanChange,
  "createdAt" | "id" | "kind" | "payload" | "reason" | "status"
>;

/** One statement, so a test's reschedule, which moves both versions together, is never seen half done. */
export async function readChangesWithUndo(
  input: { planId: string } | { changeId: string; goalId: string },
) {
  const changes = await prisma.orm.public.PlanChange.where((change) =>
    "changeId" in input
      ? and(change.id.eq(input.changeId), change.plan.some({ goalId: input.goalId }))
      : and(change.planId.eq(input.planId), change.status.in(["applied", "proposed"])),
  )
    .orderBy([(change) => change.createdAt.desc(), (change) => change.id.desc()])
    .include("plan", (plans) => plans.select("version"))
    .include("snapshot", (snapshots) => snapshots.select("changeId"))
    .include("tutorAnswers", (answers) => answers.count())
    .all();

  return changes.map((change) => ({ ...change, plan: related(change.plan) }));
}

export async function readChangeWithUndo(input: { changeId: string; goalId: string }) {
  const [change] = await readChangesWithUndo(input);
  return change ?? null;
}
