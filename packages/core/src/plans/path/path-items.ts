import "server-only";
import { type PlanItem, type TransactionClient, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readUnitCallFact } from "../_utils/unit-call-fact";
import { type PathItem, type PathItemKind, getItemKey } from "./path-item";

export { type PathItem, getItemKey } from "./path-item";

type SavedItem = Pick<
  PlanItem,
  | "chapterId"
  | "facts"
  | "id"
  | "kind"
  | "lessonId"
  | "lessons"
  | "phase"
  | "skillId"
  | "status"
  | "titleSnapshot"
>;

/** Mocks, reviews and weekly challenges were placed on days, so a saved one isn't on the path. */
function getPathKind({ facts, kind }: Pick<SavedItem, "facts" | "kind">): PathItemKind | null {
  if (kind === "mock" || kind === "review") {
    return null;
  }

  return kind === "checkpoint" && !readUnitCallFact(facts) ? null : kind;
}

/**
 * A lesson left out for time was saved as `skipped`, as one withdrawn for its quality is, so only
 * the withdrawn lesson stays out of what's left to study.
 */
function getPathStatus({
  item,
  withdrawnLessonIds,
}: {
  item: SavedItem;
  withdrawnLessonIds: ReadonlySet<string>;
}): PathItem["status"] {
  const isLesson = item.kind === "lesson" || item.kind === "chapter";
  const isWithdrawn = item.lessonId !== null && withdrawnLessonIds.has(item.lessonId);

  return item.status === "skipped" && isLesson && !isWithdrawn ? "todo" : item.status;
}

export function toPathItems({
  items,
  withdrawnLessonIds,
}: {
  items: readonly SavedItem[];
  withdrawnLessonIds: ReadonlySet<string>;
}): PathItem[] {
  return items.flatMap((item) => {
    const kind = getPathKind(item);

    if (!kind) {
      return [];
    }

    const { chapterId, id, lessonId, lessons, phase, skillId, titleSnapshot: title } = item;
    const status = getPathStatus({ item, withdrawnLessonIds });
    const identity = { chapterId, id, kind, lessonId, phase, skillId };

    return [{ ...identity, key: getItemKey(identity), lessons, status, title }];
  });
}

async function loadWithdrawnLessonIds({
  client,
  items,
}: {
  client: Pick<TransactionClient, "lesson">;
  items: readonly SavedItem[];
}): Promise<ReadonlySet<string>> {
  const skipped = items.flatMap(({ lessonId, status }) =>
    status === "skipped" && lessonId ? [lessonId] : [],
  );

  const withdrawn =
    skipped.length > 0
      ? await client.lesson.findMany({
          select: { id: true },
          where: { id: { in: skipped }, setAsideAt: { not: null } },
        })
      : [];

  return new Set(withdrawn.map((lesson) => lesson.id));
}

/** A goal's saved path in order, read fresh for writes and workflow steps; null without a plan. */
export async function loadPathItems({
  client = prisma,
  goalId,
}: {
  client?: Pick<TransactionClient, "lesson" | "plan">;
  goalId: string;
}): Promise<PathItem[] | null> {
  const plan = await client.plan.findUnique({
    select: {
      items: {
        omit: { createdAt: true, planId: true, updatedAt: true },
        orderBy: { position: "asc" },
      },
    },
    where: { goalId },
  });

  return (
    plan &&
    toPathItems({
      items: plan.items,
      withdrawnLessonIds: await loadWithdrawnLessonIds({ client, items: plan.items }),
    })
  );
}

/** The GET read of `loadPathItems`, after ownership is authorized. */
export async function readPathItems(userId: string, goalId: string): Promise<PathItem[] | null> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const plan = await readSavedPlan(userId, goalId);

  return (
    plan &&
    toPathItems({
      items: plan.items,
      withdrawnLessonIds: await loadWithdrawnLessonIds({ client: prisma, items: plan.items }),
    })
  );
}
