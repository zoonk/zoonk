import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { isUuid } from "@zoonk/utils/uuid";
import { readSharedLibrary } from "../schools/access/shared-library";
import { getSharedItem, listItemPlans } from "../schools/library/shared-items";
import { getStaffActor } from "./get-staff-actor";
import { type StaffResult } from "./read";

/**
 * What every school gets for one official item, with the ids a content fix names: the item's own for its short
 * title, a link's for a lesson that doesn't teach it, and a class's for words that are wrong in it.
 */
export async function findSchoolContent(
  itemId: string | null,
): Promise<
  StaffResult<{
    classes: Awaited<ReturnType<typeof listItemPlans>>;
    item: NonNullable<Awaited<ReturnType<typeof getSharedItem>>>;
    lessons: { id: string; lessonId: string; parts: string[] }[];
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

  const [plans, lessons] = await Promise.all([
    listItemPlans(item.id),
    readSharedLibrary((db) =>
      db.curriculumItemLesson.findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, lessonId: true, parts: true },
        where: { checkedAt: { not: null }, itemId: item.id, schoolId: SHARED_LIBRARY },
      }),
    ),
  ]);

  const isNewest = (plan: (typeof plans)[number]) =>
    plans.find((one) => one.language === plan.language && one.stage === plan.stage) === plan;

  return { classes: plans.filter((plan) => isNewest(plan)), item, lessons, status: "ready" };
}
