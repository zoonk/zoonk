import "server-only";
import { type TransactionClient, matching, sql, tables } from "@zoonk/db";
import { type PlanContext } from "../_utils/plan-context";
import { type PathItem } from "./path-item";
import { listStageGroups, listStageRows, listStages } from "./stages";

/**
 * The release before `stage_id` marks a fight's lessons and the fight with one `stage`, the id of the
 * stage the fight follows. It can still read this plan while a release rolls out.
 */
function listOldStages(items: readonly PathItem[]): ReadonlyMap<PathItem, number | null> {
  return new Map(
    listStageGroups(listStages(items)).flatMap(({ stages }) => {
      const id = stages.at(-1)?.id ?? null;
      return stages.flatMap((stage) => listStageRows(stage).map((item) => [item, id] as const));
    }),
  );
}

export async function savePathItems({
  context,
  items,
  tx,
}: {
  context: PlanContext;
  items: readonly PathItem[];
  tx: TransactionClient;
}) {
  const planId = context.plan.id;
  const oldStages = listOldStages(items);

  const path = items.map((item, position) => ({
    ...item,
    position,
    stage: oldStages.get(item) ?? null,
    titleSnapshot: item.title,
  }));

  const existingIds = new Set(context.items.map((item) => item.id));

  const retained = path.filter((item): item is typeof item & { id: string } =>
    Boolean(item.id && existingIds.has(item.id)),
  );

  const created = path.filter((item) => !item.id || !existingIds.has(item.id));
  const kept = new Set(retained.map((item) => item.id));
  const removed = context.items.filter((item) => !kept.has(item.id)).map((item) => item.id);

  if (removed.length > 0) {
    await tx
      .delete(tables.planItems)
      .where(matching.planItems({ id: { in: [...removed] }, planId }));
  }

  if (retained.length > 0) {
    const oldPositions = new Map(context.items.map(({ id, position }) => [id, position]));

    const moving = new Set(
      retained.filter((item) => oldPositions.get(item.id) !== item.position).map((item) => item.id),
    );

    if (moving.size > 0) {
      const taken = [...context.items, ...path].map((item) => item.position);
      // Past every position in use, even for a lesson placed before the first one, at -1.
      const offset = Math.max(...taken) - Math.min(...taken) + 1;

      await tx
        .update(tables.planItems)
        .set({ position: sql`${tables.planItems.position} + ${offset}` })
        .where(matching.planItems({ id: { in: [...moving] }, planId }));
    }

    await tx.execute(sql`
      UPDATE plan_items AS item
      SET chapter_id = value.chapter_id,
        completed_at = value.completed_at,
        facts = value.facts::jsonb,
        kind = value.kind::"PlanItemKind",
        lessons = value.lessons,
        position = value.position,
        skill_id = value.skill_id,
        stage = value.stage,
        stage_id = value.stage_id,
        status = value.status::"PlanItemStatus",
        title_snapshot = value.title_snapshot,
        updated_at = now()
      FROM unnest(
        ${sql.param(retained.map((item) => item.id))}::uuid[],
        ${sql.param(retained.map((item) => item.chapterId))}::uuid[],
        ${sql.param(retained.map((item) => item.completedAt?.toISOString() ?? null))}::timestamp[],
        ${sql.param(retained.map((item) => (item.facts ? JSON.stringify(item.facts) : null)))}::text[],
        ${sql.param(retained.map((item) => item.kind))}::text[],
        ${sql.param(retained.map((item) => item.lessons))}::smallint[],
        ${sql.param(retained.map((item) => item.position))}::int[],
        ${sql.param(retained.map((item) => item.skillId))}::uuid[],
        ${sql.param(retained.map((item) => item.stage))}::smallint[],
        ${sql.param(retained.map((item) => item.stageId))}::smallint[],
        ${sql.param(retained.map(({ status }) => (status === "testedOut" ? "tested_out" : status)))}::text[],
        ${sql.param(retained.map((item) => item.titleSnapshot))}::text[]
      ) AS value(id, chapter_id, completed_at, facts, kind, lessons, position, skill_id, stage, stage_id, status, title_snapshot)
      WHERE item.plan_id = ${planId}::uuid AND item.id = value.id
    `);
  }

  if (created.length > 0) {
    await tx
      .insert(tables.planItems)
      .values(
        created.map((item) => ({
          chapterId: item.chapterId,
          completedAt: item.completedAt,
          facts: item.facts ?? null,
          id: item.id ?? undefined,
          kind: item.kind,
          lessonId: item.lessonId,
          lessons: item.lessons,
          planId,
          position: item.position,
          skillId: item.skillId,
          stage: item.stage,
          stageId: item.stageId,
          status: item.status,
          titleSnapshot: item.titleSnapshot,
        })),
      );
  }
}
