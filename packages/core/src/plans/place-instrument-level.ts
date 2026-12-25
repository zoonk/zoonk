import "server-only";
import { asc, db } from "@zoonk/db";
import { countKnownChapters } from "../goals/instrument-level";
import { getOwnLevel } from "../learner/placement/placement-contract";
import { type ContextPlanItem, type PlanContext } from "./_utils/plan-context";

function placeItem({
  item,
  known,
  now,
}: {
  item: ContextPlanItem;
  known: ReadonlySet<string>;
  now: Date;
}): ContextPlanItem {
  const isKnown = item.chapterId !== null && known.has(item.chapterId);

  if (item.kind !== "lesson") {
    return item;
  }

  if (isKnown && item.status === "todo") {
    return { ...item, completedAt: now, status: "testedOut" };
  }

  return !isKnown && item.status === "testedOut"
    ? { ...item, completedAt: null, status: "todo" }
    : item;
}

/**
 * Starts an instrument's plan where the learner says they already play: the chapters before it
 * read as known and stay on the path, and a lower answer brings them back. Other plans keep their
 * items.
 */
export async function placeInstrumentLevel(
  context: PlanContext,
): Promise<{ items?: ContextPlanItem[] }> {
  const outline = context.state.graph.courseOutline;

  if (!outline?.instrument) {
    return {};
  }

  const chapters = await db.query.courseChapters.findMany({
    columns: { chapterId: true },
    limit: countKnownChapters(getOwnLevel({ goal: context.goal })),
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId: outline.courseId },
  });

  const known = new Set(chapters.map((chapter) => chapter.chapterId));
  const now = new Date();
  return { items: context.items.map((item) => placeItem({ item, known, now })) };
}
