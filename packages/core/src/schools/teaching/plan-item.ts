import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type z } from "zod";
import { askSchool, askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type LibraryItem } from "../library/library-contract";
import { listItemPlans, pickPlan } from "../library/shared-items";
import { readLibraryItem } from "../library/teaching-tracks";
import { gradeKeySchema, placeSchema } from "./plan-place";
import { savePlans } from "./save-plan";
import { type PlanClass, seeClassToPlan } from "./see-plan";
import { getTeachingLanguage } from "./teaching-days";

type PlanTime = PlanClass["times"][number];

/** The time they came from when it's still empty, or the class's next empty one. */
export function pickEmptyTime({
  asked,
  times,
}: {
  asked: { day?: string; slot?: number };
  times: readonly PlanTime[];
}): PlanTime | null {
  return (
    times.find(
      ({ day, itemId, slot }) =>
        itemId === null && (!asked.day || (day === asked.day && slot === (asked.slot ?? 1))),
    ) ?? null
  );
}

/** A class about to have a topic, for whoever has nothing of ours to look at first. */
export async function getClassToPlan({
  classSubjectId,
  gradeKey,
  itemId,
}: {
  classSubjectId: string;
  gradeKey: string | null;
  itemId: string;
}): Promise<SchoolAnswer<{ class: PlanClass; item: LibraryItem }>> {
  "use cache: private";

  const found = await askSchool(seeClassToPlan, { classSubjectId, gradeKey });

  if (found.status !== "ready") {
    return found;
  }

  const item = await readLibraryItem({ ask: askSchool, itemId, schoolId: found.data.school.id });

  return item.status === "ready"
    ? { data: { class: found.data, item: item.data }, status: "ready" }
    : item;
}

/** The time a class would have something else: the one asked for, or its next empty one. Null when none is. */
export async function getEmptyTime({
  asked,
  classSubjectId,
  gradeKey,
}: {
  asked: { day?: string; slot?: number };
  classSubjectId: string;
  gradeKey: string | null;
}): Promise<SchoolAnswer<PlanTime | null>> {
  "use cache: private";

  const found = await askSchool(seeClassToPlan, { classSubjectId, gradeKey });

  return found.status === "ready"
    ? { data: pickEmptyTime({ asked, times: found.data.times }), status: "ready" }
    : found;
}

export const itemToPlanSchema = placeSchema
  .partial()
  .extend({ classSubjectId: uuidSchema(), gradeKey: gradeKeySchema, itemId: uuidSchema() });

/**
 * Puts a topic on a class's time: the one somebody came from, or its next empty one. Everything else is read here,
 * so a button says only what and for whom: the version is the newest its students are old enough for, and with none,
 * it's written.
 */
export async function planItem({
  classSubjectId,
  day,
  gradeKey,
  itemId,
  slot,
}: z.output<typeof itemToPlanSchema>): Promise<
  SchoolAnswer<{ sessionId: string }> | { reason: "noTime" | "taken"; status: "refused" }
> {
  const found = await askSchoolNow(seeClassToPlan, { classSubjectId, gradeKey });

  if (found.status !== "ready") {
    return found;
  }

  const { age, hasLessons, languages, times } = found.data;
  // Pressed twice, it's the plan the first press made.
  const there = times.find(
    (time) => time.itemId === itemId && (!day || (time.day === day && time.slot === (slot ?? 1))),
  );

  const time = there ?? pickEmptyTime({ asked: { day, slot }, times });

  if (!time) {
    return { reason: day ? "taken" : "noTime", status: "refused" };
  }

  const shared = hasLessons
    ? pickPlan({
        age,
        language: getTeachingLanguage(languages),
        plans: await listItemPlans(itemId),
      })
    : null;

  const saved = await changeSchool(savePlans, {
    classSubjectId,
    gradeKey,
    plans: [{ day: time.day, itemId, planId: shared?.id ?? null, slot: time.slot }],
  });

  return saved.status === "ready"
    ? { data: { sessionId: saved.data.sessionIds[0] ?? "" }, status: "ready" }
    : saved;
}
