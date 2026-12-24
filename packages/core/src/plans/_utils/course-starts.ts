import "server-only";
import { type TransactionClient, and, param, preparedRead, prisma } from "@zoonk/db";
import { parsePlanChangePayload } from "./plan-change-payload";

const readCourseStartChanges = preparedRead({ goalId: param.uuid }, (values) =>
  prisma.orm.public.PlanChange.where((row) =>
    and(
      row.kind.in(["testedOut", "relearn"]),
      row.plan.some((entry) => entry.goalId.eq(values.goalId)),
      row.status.eq("applied"),
    ),
  )
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .select("createdAt", "id", "kind", "payload")
    .prepared.all(),
);

export async function loadCourseStartFacts(goalId: string, tx: TransactionClient = prisma) {
  const changes = await readCourseStartChanges({ goalId }, tx);

  const starts = new Map<string, { at: Date; changeId: string }>();

  const itemLines = new Map<string, ReadonlySet<string>>();

  for (const change of changes) {
    const payload = parsePlanChangePayload(change.payload);

    if (change.kind === "relearn") {
      for (const id of payload.recheckedSkillIds) {
        starts.delete(id);
      }
    } else if (payload.startedPastSkillIds) {
      const line = new Set(payload.lineSkillIds ?? payload.startedPastSkillIds);

      for (const id of payload.planItemIds) {
        itemLines.set(id, line);
      }

      for (const id of payload.startedPastSkillIds ?? []) {
        starts.set(id, { at: change.createdAt, changeId: change.id });
      }
    }
  }

  return { itemLines, starts };
}

export async function loadCourseStarts(goalId: string, tx: TransactionClient = prisma) {
  const { starts } = await loadCourseStartFacts(goalId, tx);
  return starts;
}
