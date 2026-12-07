import { type PlanItem, type StudyFreshStart, type TransactionClient, prisma } from "@zoonk/db";
import "server-only";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { LEARN_KINDS } from "../../plans/planner/plan-item-rules";
import { parsePlanSettings } from "../../plans/planner/plan-state";
import { DEFAULT_LESSON_MINUTES } from "../../plans/planner/plan-units";
import { readBlockPayload } from "../block-payload";
import { type PlannedLesson } from "../session-builder";
import { type DayBlockInput } from "./day-block-view";
import { loadPlanLessons } from "./load-plan-lessons";
import { type SessionPlanItem } from "./session-plan-item";
import { type CatchUpView } from "./session-view";

/** Bound optional catch-up to roughly one extra study day so returning learners do not create enormous queues. */
const CATCH_UP_DAY_SHARE = 1.25;

/** Returning from a pause is not falling behind: a later resume clears what missed days carried. */
export async function loadCarriedItemIds(
  goalId: string | null,
  db: TransactionClient = prisma,
): Promise<string[]> {
  if (!goalId) {
    return [];
  }

  const settled = await db.planChange.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: { kind: { in: ["missedDays", "resumed"] }, plan: { goalId } },
  });

  return settled?.kind === "missedDays"
    ? parsePlanChangePayload(settled.payload).carriedItemIds
    : [];
}

/** Unoutlined stand-ins aren't lessons to catch up yet. */
export function isCatchUpItem(item: Pick<PlanItem, "chapterId" | "kind" | "lessonId">): boolean {
  return LEARN_KINDS.has(item.kind) && (item.lessonId !== null || item.chapterId !== null);
}

export async function loadCatchUpItems(
  goalId: string | null,
  db: TransactionClient = prisma,
): Promise<PlanItem[]> {
  const carriedItemIds = await loadCarriedItemIds(goalId, db);

  if (carriedItemIds.length === 0) {
    return [];
  }

  const items = await db.planItem.findMany({
    orderBy: { position: "asc" },
    where: { id: { in: carriedItemIds }, status: "todo" },
  });

  return items.filter((item) => isCatchUpItem(item));
}

export function isCatchingUp({
  block,
  items,
}: {
  block: DayBlockInput;
  items: readonly SessionPlanItem[];
}): boolean {
  const { planItemId } = readBlockPayload(block);

  return (
    block.kind === "learn" &&
    items.some(
      (item) =>
        (item.id !== null && item.id === planItemId) ||
        (item.lessonId !== null && item.lessonId === block.lessonId),
    )
  );
}

function listLater<Item extends SessionPlanItem>({
  blocks,
  items,
}: {
  blocks: readonly DayBlockInput[];
  items: readonly Item[];
}): Item[] {
  return items.filter((item) => !blocks.some((block) => isCatchingUp({ block, items: [item] })));
}

export async function loadLaterCatchUp({
  blocks,
  goalId,
  tx,
}: {
  blocks: readonly DayBlockInput[];
  goalId: string | null;
  tx: TransactionClient;
}): Promise<{ items: PlanItem[]; lessons: PlannedLesson[] }> {
  const [items, plan] = await readDatabaseFacts(
    tx,
    () => loadCatchUpItems(goalId, tx),
    () => (goalId ? tx.plan.findUnique({ select: { settings: true }, where: { goalId } }) : null),
  );

  const later = listLater({ blocks, items });

  return {
    items,
    lessons: await loadPlanLessons({
      client: tx,
      items: later,
      paceFactor: parsePlanSettings(plan?.settings).pace?.factor,
    }),
  };
}

/** A long break leaves thousands of lessons for later: count and size them without loading them. */
async function sizeLessons(
  items: readonly Pick<SessionPlanItem, "lessonId">[],
): Promise<{ lessons: number; minutes: number }> {
  const ids = items.flatMap((item) => item.lessonId ?? []);

  if (ids.length === 0) {
    return { lessons: 0, minutes: 0 };
  }

  const where = { id: { in: ids }, setAsideAt: null };

  const [sized, unsized] = await Promise.all([
    prisma.lesson.aggregate({ _count: { id: true }, _sum: { estimatedMinutes: true }, where }),
    prisma.lesson.count({ where: { ...where, estimatedMinutes: { lte: 0 } } }),
  ]);

  return {
    lessons: sized._count.id,
    minutes: (sized._sum.estimatedMinutes ?? 0) + unsized * DEFAULT_LESSON_MINUTES,
  };
}

function fitsInADay({ dailyMinutes, minutes }: { dailyMinutes: number; minutes: number }) {
  return minutes > 0 && minutes <= dailyMinutes * CATCH_UP_DAY_SHARE;
}

function isQuietDay({
  examTomorrow,
  freshStart,
}: {
  examTomorrow: boolean;
  freshStart: StudyFreshStart | null;
}): boolean {
  return freshStart !== null && !examTomorrow;
}

/** Returns null when the learner is on pace. */
export async function loadCatchUpView({
  blocks,
  dailyMinutes,
  examTomorrow,
  freshStart,
  goalId,
  readItems,
  selectedItems,
}: {
  blocks: readonly DayBlockInput[];
  /** Use the goal's daily minutes to size the extra catch-up day. */
  dailyMinutes: number;
  examTomorrow: boolean;
  freshStart: StudyFreshStart | null;
  goalId: string | null;
  /** A GET's request-wide catch-up items; without it, they're read fresh. */
  readItems?: () => Promise<readonly SessionPlanItem[]>;
  selectedItems?: readonly SessionPlanItem[];
}): Promise<CatchUpView | null> {
  if (isQuietDay({ examTomorrow, freshStart })) {
    return null;
  }

  // A stale preview uses the selected work before persistence records its missed-day notice.
  const items: readonly SessionPlanItem[] =
    selectedItems ?? (await (readItems ? readItems() : loadCatchUpItems(goalId)));

  if (items.length === 0) {
    return null;
  }

  const later = await sizeLessons(listLater({ blocks, items }));
  const minutes = Math.round(later.minutes);

  return {
    blockIds: blocks
      .filter((block) => isCatchingUp({ block, items }))
      .flatMap((block) => block.id ?? []),
    later: { lessons: later.lessons, minutes, offered: fitsInADay({ dailyMinutes, minutes }) },
    lessonsLeft: items.length,
    positions: blocks
      .filter((block) => isCatchingUp({ block, items }))
      .map((block) => block.position),
  };
}
