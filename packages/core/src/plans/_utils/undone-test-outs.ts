import "server-only";
import { type TransactionClient, and, param, preparedRead, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type ClaimEvent } from "../../learner/_utils/skill-claims";
import { parsePlanChangePayload } from "./plan-change-payload";

const readUndoneChanges = preparedRead({ goalId: param.uuid }, (values) =>
  prisma.orm.public.PlanChange.where((row) =>
    and(
      row.kind.in(["testedOut", "relearn"]),
      row.plan.some((entry) => entry.goalId.eq(values.goalId)),
      row.status.eq("undone"),
    ),
  )
    .select("createdAt", "payload")
    .prepared.all(),
);

/** Every skill the goal's undone test-outs touched, whichever skills the caller asks about. */
export async function loadUndoneTestOuts(
  goalId: string,
  { timeZone = "UTC", tx = prisma }: { timeZone?: string; tx?: TransactionClient } = {},
): Promise<ClaimEvent[]> {
  const changes = await readUndoneChanges({ goalId }, tx);

  const reclaim = changes.flatMap((change) => {
    const { livingPlanDay, recheckedSkillIds, undoneAt } = parsePlanChangePayload(change.payload);

    return livingPlanDay && undoneAt
      ? recheckedSkillIds.map((skillId): ClaimEvent => ({
          at: new Date(undoneAt),
          kind: "claim",
          skillId,
        }))
      : [];
  });

  const undone = changes.flatMap((change) => {
    const { planItemIds, startedPastSkillIds, undoneAt } = parsePlanChangePayload(change.payload);

    if (startedPastSkillIds) {
      return [];
    }

    const at = undoneAt ? new Date(undoneAt) : change.createdAt;
    const localDate = undoneAt ? getDateInTimeZone({ date: at, timeZone }) : undefined;
    return planItemIds.map((itemId) => ({ at, itemId, localDate }));
  });

  if (undone.length === 0) {
    return reclaim;
  }

  const items = await tx.orm.public.PlanItem.where((row) =>
    row.id.in(undone.map((entry) => entry.itemId)),
  )
    .select("id", "skillId")
    .include("lesson", (lesson) =>
      lesson.select("id").include("skills", (skills) => skills.select("skillId")),
    )
    .all();

  const skillsOf = new Map(
    items.map((item) => [
      item.id,
      [
        ...new Set([
          ...(item.skillId ? [item.skillId] : []),
          ...(item.lesson?.skills ?? []).map((row) => row.skillId),
        ]),
      ],
    ]),
  );

  return [
    ...reclaim,
    ...undone.flatMap(({ at, itemId, localDate }) =>
      (skillsOf.get(itemId) ?? []).map((skillId): ClaimEvent => ({
        at,
        kind: "undone",
        localDate,
        skillId,
      })),
    ),
  ];
}
