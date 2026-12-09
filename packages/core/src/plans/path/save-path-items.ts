import "server-only";
import { DbNull, type TransactionClient } from "@zoonk/db";
import { type PlanContext } from "../_utils/plan-context";
import { findLessonFinishes } from "../_utils/save-plan-items";
import { type BuiltPathItem } from "./build-path";

function placePathItems({
  context,
  items,
  openKeys,
}: {
  context: PlanContext;
  items: readonly BuiltPathItem[];
  openKeys: readonly string[];
}) {
  const oldPositions = new Map(context.items.map(({ id, position }) => [id, position]));
  const open = new Set(openKeys);
  let next = 0;

  return items.map((item) => {
    const held = item.id && open.has(item.key) ? oldPositions.get(item.id) : undefined;
    const position = held ?? next;

    next = position + 1;

    return { ...item, position, titleSnapshot: item.title };
  });
}

async function syncOpenStops(
  tx: TransactionClient,
  goalId: string,
  path: readonly BuiltPathItem[],
) {
  const lessonIds = (status: BuiltPathItem["status"]) =>
    path.flatMap((item) => (item.lessonId && item.status === status ? [item.lessonId] : []));

  const set = { finishedAt: null, goalId };

  await tx.goalSetStop.updateMany({
    data: { status: "known" },
    where: { kind: "lesson", lessonId: { in: lessonIds("testedOut") }, set, status: "todo" },
  });

  await tx.goalSetStop.updateMany({
    data: { finishedAt: null, status: "todo" },
    where: { kind: "lesson", lessonId: { in: lessonIds("todo") }, set, status: "known" },
  });

  await tx.goalSetStop.updateMany({
    data: { status: "skipped" },
    where: { kind: "lesson", lessonId: { in: lessonIds("skipped") }, set, status: "todo" },
  });
}

export async function savePathItems({
  context,
  items,
  openKeys,
  tx,
}: {
  context: PlanContext;
  items: readonly BuiltPathItem[];
  openKeys: readonly string[];
  tx: TransactionClient;
}) {
  const planId = context.plan.id;
  const path = placePathItems({ context, items, openKeys });
  const existingIds = new Set(context.items.map((item) => item.id));

  const retained = path.filter((item): item is typeof item & { id: string } =>
    Boolean(item.id && existingIds.has(item.id)),
  );

  const created = path.filter((item) => !item.id || !existingIds.has(item.id));
  const kept = new Set(retained.map((item) => item.id));
  const removed = context.items.filter((item) => !kept.has(item.id)).map((item) => item.id);

  if (removed.length > 0) {
    await tx.planItem.deleteMany({ where: { id: { in: removed }, planId } });
  }

  if (retained.length > 0) {
    const oldPositions = new Map(context.items.map(({ id, position }) => [id, position]));

    const moving = new Set(
      retained.filter((item) => oldPositions.get(item.id) !== item.position).map((item) => item.id),
    );

    if (moving.size > 0) {
      const offset =
        Math.max(
          ...context.items.map((item) => item.position),
          ...path.map((item) => item.position),
        ) + 1;

      await tx.planItem.updateMany({
        data: { position: { increment: offset } },
        where: { id: { in: [...moving] }, planId },
      });
    }

    await tx.$executeRaw`
      UPDATE plan_items AS item
      SET chapter_id = value.chapter_id,
        completed_at = value.completed_at,
        facts = value.facts::jsonb,
        lessons = value.lessons,
        phase = value.phase,
        position = value.position,
        scheduled_for = NULL,
        skill_id = value.skill_id,
        status = value.status::"PlanItemStatus",
        title_snapshot = value.title_snapshot,
        updated_at = now()
      FROM unnest(
        ${retained.map((item) => item.id)}::uuid[],
        ${retained.map((item) => item.chapterId)}::uuid[],
        ${retained.map((item) => item.completedAt?.toISOString() ?? null)}::timestamptz[],
        ${retained.map((item) => (item.facts ? JSON.stringify(item.facts) : null))}::text[],
        ${retained.map((item) => item.lessons)}::smallint[],
        ${retained.map((item) => item.phase)}::smallint[],
        ${retained.map((item) => item.position)}::int[],
        ${retained.map((item) => item.skillId)}::uuid[],
        ${retained.map((item) => item.status)}::text[],
        ${retained.map((item) => item.titleSnapshot)}::text[]
      ) AS value(id, chapter_id, completed_at, facts, lessons, phase, position, skill_id, status, title_snapshot)
      WHERE item.plan_id = ${planId}::uuid AND item.id = value.id
    `;
  }

  if (created.length > 0) {
    const completed = await findLessonFinishes({
      lessonIds: created.flatMap((item) =>
        item.status === "todo" && item.lessonId ? [item.lessonId] : [],
      ),
      planId,
      tx,
    });

    await tx.planItem.createMany({
      data: created.map((item) => {
        const finish = completed.get(item.lessonId ?? "");

        return {
          chapterId: item.chapterId,
          completedAt: finish ?? item.completedAt,
          facts: item.facts ?? DbNull,
          id: item.id ?? undefined,
          kind: item.kind,
          lessonId: item.lessonId,
          lessons: item.lessons,
          phase: item.phase,
          planId,
          position: item.position,
          skillId: item.skillId,
          status: finish ? "done" : item.status,
          titleSnapshot: item.titleSnapshot,
        };
      }),
    });
  }

  await syncOpenStops(tx, context.goal.id, path);
}
