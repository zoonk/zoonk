import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { isUuid } from "@zoonk/utils/uuid";
import { readSharedLibrary } from "../schools/access/shared-library";
import { getSharedItem, listItemPlans } from "../schools/library/shared-items";
import { listItemTasks } from "../schools/library/shared-tasks";
import { getStaffActor } from "./get-staff-actor";
import { type StaffResult } from "./read";

/** The first of each language and age, since they come with the newest first. */
function keepNewest<Version extends { language: string; stage: string | null }>(
  versions: readonly Version[],
): Version[] {
  return versions.filter(
    (one) =>
      versions.find(({ language, stage }) => language === one.language && stage === one.stage) ===
      one,
  );
}

/**
 * What every school gets for one official item, with the ids a content fix names: the item's own for its short
 * title, a link's for a lesson that doesn't teach it, and a class's or a writing task's for words that are wrong
 * in it.
 */
export async function findSchoolContent(
  itemId: string | null,
): Promise<
  StaffResult<{
    classes: Awaited<ReturnType<typeof listItemPlans>>;
    item: NonNullable<Awaited<ReturnType<typeof getSharedItem>>>;
    lessons: { id: string; lessonId: string; parts: string[] }[];
    writingTasks: Awaited<ReturnType<typeof listItemTasks>>;
  }>
> {
  const actor = await getStaffActor();

  if (actor.status !== "ready") {
    return { status: actor.status === "unauthorized" ? "unauthorized" : "forbidden" };
  }

  const item = itemId && isUuid(itemId) ? await getSharedItem(itemId) : null;

  if (!item) {
    return { message: "No official item of ours with that id.", status: "notFound" };
  }

  const [plans, tasks, lessons] = await Promise.all([
    listItemPlans(item.id),
    listItemTasks(item.id),
    readSharedLibrary((db) =>
      db.query.curriculumItemLessons.findMany({
        columns: { id: true, lessonId: true, parts: true },
        orderBy: { createdAt: "asc" },
        where: { checkedAt: { isNotNull: true }, itemId: item.id, schoolId: SHARED_LIBRARY },
      }),
    ),
  ]);

  return {
    classes: keepNewest(plans),
    item,
    lessons,
    status: "ready",
    writingTasks: keepNewest(tasks),
  };
}
