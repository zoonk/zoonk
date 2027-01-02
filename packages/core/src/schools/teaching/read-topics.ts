import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { readSharedLibrary } from "../access/shared-library";
import { nameItems } from "../library/name-items";
import { IS_READY } from "../library/plan-content";
import { listTrackItems } from "../library/teaching-tracks";
import { type TeachingTrack } from "./list-teaching";

/** What each class's curriculum asks, in the order of the classes, and what stands for everything they planned. */
export async function readTopics(tracks: readonly TeachingTrack[]) {
  const [items, names] = await Promise.all([
    Promise.all(tracks.map((track) => listTrackItems(track))),
    nameItems(
      tracks.flatMap(({ planned }) =>
        planned.flatMap(({ itemIds, taughtItemIds }) => [...itemIds, ...taughtItemIds]),
      ),
    ),
  ]);

  return { items, names };
}

async function listPlanAudiences(itemIds: string[]) {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  return itemIds.length === 0
    ? []
    : readSharedLibrary((db) =>
        db.query.teachingPlans.findMany({
          columns: { itemIds: true, language: true, stage: true },
          where: { ...IS_READY, itemIds: { arrayOverlaps: itemIds }, schoolId: SHARED_LIBRARY },
        }),
      );
}

export async function readComingTopics(tracks: readonly TeachingTrack[]) {
  const upcoming = tracks.map(({ times, planned }) =>
    times.filter(
      ({ day, isOver, slot }) =>
        !isOver &&
        !planned.some((plan) => plan.day === day && plan.slot === slot && plan.state !== "planned"),
    ),
  );

  const unpinned = tracks.flatMap(({ planned }, index) =>
    planned.flatMap(({ day, itemIds, planId }) =>
      day === upcoming[index]?.[0]?.day && !planId ? itemIds : [],
    ),
  );

  const [topics, available] = await Promise.all([
    readTopics(tracks),
    listPlanAudiences([...new Set(unpinned)].toSorted()),
  ]);

  return { ...topics, available, upcoming };
}
