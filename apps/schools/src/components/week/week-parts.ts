import { type Week, type WeekClass } from "@zoonk/core/schools/teaching/get-week";

/** One class of the week on screen, by its place, which is also where another may be dropped. */
export function toPlaceKey({ time, track }: Pick<WeekClass, "time" | "track">): string {
  return `${track}:${time.day}:${time.slot}`;
}

/** Something that can be kept, moved or opened: a plan, or what's suggested. */
export function hasTopic({ itemIds }: Pick<WeekClass, "itemIds">): boolean {
  return itemIds.length > 0;
}

/** A class that's over with nothing planned has nothing to say. */
export function isShown(one: WeekClass): boolean {
  return hasTopic(one) || one.planned !== null || !one.time.isOver;
}

/** Whether it can still move: planned or suggested, and nobody said it's over. */
export function canMove({ itemIds, planned, time }: WeekClass): boolean {
  return itemIds.length > 0 && !time.isOver && (planned?.state ?? "planned") === "planned";
}

/** Whether another of the same class's plans may land here. */
export function takes({ from, to }: { from: WeekClass; to: WeekClass }): boolean {
  return (
    from.track === to.track &&
    toPlaceKey(from) !== toPlaceKey(to) &&
    !to.time.isOver &&
    to.planned?.state !== "taught"
  );
}

/** What each class would keep of what's suggested, one change for each class. */
export function listToKeep({ classes, tracks }: Pick<Week, "classes" | "tracks">) {
  const suggested = classes.filter(
    ({ itemIds, planned, time }) => planned === null && itemIds.length > 0 && !time.isOver,
  );

  return [...Map.groupBy(suggested, ({ track }) => track)].flatMap(([index, own]) => {
    const track = tracks[index];

    return track
      ? [
          {
            classSubjectId: track.classSubjectId,
            gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
            plans: own.map(({ itemIds, suggestedPlanId, time }) => ({
              day: time.day,
              itemId: itemIds[0] ?? "",
              planId: suggestedPlanId,
              slot: time.slot,
            })),
          },
        ]
      : [];
  });
}

/** The plans nobody sent yet, by class, in schools where somebody reads them first. */
export function listToSend({
  classes,
  schools,
  tracks,
}: Pick<Week, "classes" | "schools" | "tracks">) {
  const waiting = classes.filter(({ planned, time, track }) => {
    const school = schools.find(({ id }) => id === tracks[track]?.schoolId);

    return Boolean(
      school?.readsPlans &&
      planned?.state === "planned" &&
      planned.planId &&
      !planned.review &&
      !time.isOver,
    );
  });

  return [...Map.groupBy(waiting, ({ track }) => track)].flatMap(([index, own]) => {
    const track = tracks[index];

    return track
      ? [
          {
            classSubjectId: track.classSubjectId,
            sessionIds: own.flatMap(({ planned }) => planned?.id ?? []),
          },
        ]
      : [];
  });
}
