import "server-only";
import { DbNull } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { oweNextUnit } from "../content/owe-content";
import { toDate, toDay } from "../day/day-date";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { type SharedPlan } from "../library/library-contract";
import { getSharedPlan } from "../library/shared-items";
import {
  type PlanPlace,
  aboutPlan,
  gradeKeySchema,
  holdSession,
  lockPlan,
  meetsAt,
  onPlan,
  placeSchema,
  readPlannedClass,
} from "./plan-place";

const MOST_AT_ONCE = 40;

const plannedSchema = placeSchema.extend({
  itemId: uuidSchema(),
  /** The shared version on the page. Null while nobody has written one. */
  planId: uuidSchema().nullable(),
});

type Planned = z.output<typeof plannedSchema>;

/** A plan is read before the school's records open, and counts only for an item it answers. */
async function loadPlans(plans: readonly Planned[]): Promise<Map<string, SharedPlan>> {
  const ids = [...new Set(plans.flatMap(({ planId }) => planId ?? []))];
  const found = await Promise.all(ids.map((id) => getSharedPlan(id)));
  return new Map(found.flatMap((plan) => (plan ? [[plan.id, plan]] : [])));
}

async function checkItems({
  db,
  gradeKeys,
  itemIds,
}: {
  db: SchoolsDb;
  gradeKeys: readonly string[];
  itemIds: readonly string[];
}): Promise<void> {
  const asked = [...new Set(itemIds)];

  const found = await db.curriculumItem.count({
    where: { gradeKeys: { hasSome: [...gradeKeys] }, id: { in: asked }, isTeachable: true },
  });

  if (found !== asked.length) {
    refuse("notThere");
  }
}

/** What nobody has written is owed from the moment somebody plans it. */
async function oweWriting({ db, now, plan }: { db: SchoolsDb; now: Date; plan: Planned }) {
  await (plan.planId === null
    ? oweSchoolWork(db, { dueAt: now, kind: "writeItem", rowId: plan.itemId })
    : finishSchoolWork(db, { kind: "writeItem", rowId: plan.itemId }));
}

/**
 * Plans classes on days they really meet. A time that already has another plan is refused, so nothing
 * somebody wrote is ever replaced by a tap. Planning the same again changes nothing.
 */
export const savePlans = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    gradeKey: gradeKeySchema,
    plans: z.array(plannedSchema).min(1).max(MOST_AT_ONCE),
  }),
  load: ({ plans }) => loadPlans(plans),
  name: "savePlans",
  output: z.object({ sessionIds: z.array(uuidSchema()) }),
  run: async ({ actor, db, loaded, now }, { classSubjectId, gradeKey, plans }) => {
    const { classDays, gradeKeys, subject } = await readPlannedClass({ classSubjectId, db });
    const grades = gradeKey === null ? gradeKeys : [gradeKey];

    const fits = plans.every(
      ({ itemId, planId, ...place }) =>
        meetsAt({ classDays, meets: subject.meets, place }) &&
        (planId === null || loaded.get(planId)?.itemIds.includes(itemId)),
    );

    if (!fits || !grades.every((key) => gradeKeys.includes(key))) {
      return refuse("notThere");
    }

    await checkItems({ db, gradeKeys: grades, itemIds: plans.map(({ itemId }) => itemId) });
    const sessionIds: string[] = [];

    // One transaction has one connection, and each time is held in the order it was sent.
    for (const plan of plans) {
      const { day, itemId, planId, slot } = plan;
      // oxlint-disable-next-line no-await-in-loop -- See above.
      const row = await holdSession({ classSubjectId, db, gradeKey, place: { day, slot } });
      const isSame = row.itemIds.includes(itemId);

      if (row.state === "taught" || (row.itemIds.length > 0 && !isSame)) {
        return refuse("taken");
      }

      if (!isSame) {
        const data = {
          itemIds: [itemId],
          planId,
          plannedById: actor.personId,
          state: "planned" as const,
        };

        // oxlint-disable-next-line no-await-in-loop -- See above.
        await db.classSession.update({
          // Taken out and put back, it's the copy its teacher had.
          data:
            planId !== null && row.planId === planId
              ? data
              : { ...data, ownPlan: DbNull, review: DbNull, seenPlanId: planId },
          where: { id: row.id },
        });
      }

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await oweWriting({ db, now, plan });
      sessionIds.push(row.id);
    }

    await oweNextUnit(db, { classSubjectId, now });

    return {
      after: { days: plans.map(({ day }) => day), items: plans.map(({ itemId }) => itemId) },
      before: null,
      output: { sessionIds },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * Takes a plan off its day. Its copy waits there, so putting it back is whole. What was said about it goes:
 * whatever comes next is read again.
 */
export const removePlan = defineSchoolChange({
  area: "teaching",
  input: onPlan,
  name: "removePlan",
  output: z.object({}),
  run: async ({ db }, { sessionId }) => {
    const { day, itemIds } = await lockPlan(db, sessionId);

    await db.classSession.update({
      data: { itemIds: [], review: DbNull },
      where: { id: sessionId },
    });

    const [itemId = ""] = itemIds;

    const others = await db.classSession.count({
      where: { itemIds: { has: itemId }, planId: null },
    });

    if (others === 0) {
      await finishSchoolWork(db, { kind: "writeItem", rowId: itemId });
    }

    return { after: { items: [] }, before: { days: [toDay(day)], items: itemIds }, output: {} };
  },
  target: aboutPlan,
});

/** Where a row waits while another takes its place: before any class of the day. */
const NOWHERE = 0;

/** Moves a plan to another of its class's times. A plan that's already there comes to this one's. */
export const movePlan = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend({ to: placeSchema }),
  name: "movePlan",
  output: z.object({}),
  run: async ({ db, now, school }, { sessionId, to }) => {
    const { classSubjectId, day, gradeKey, slot } = await lockPlan(db, sessionId);
    const { classDays, subject } = await readPlannedClass({ classSubjectId, db });
    const from: PlanPlace = { day: toDay(day), slot };

    if (from.day === to.day && from.slot === to.slot) {
      return { after: { ...to }, before: { ...from }, output: {} };
    }

    if (
      toDate(to.day) < getSchoolDay({ now, timeZone: school.timeZone }) ||
      !meetsAt({ classDays, meets: subject.meets, place: to })
    ) {
      return refuse("notThere");
    }

    const other = await holdSession({ classSubjectId, db, gradeKey, place: to });

    if (other.state === "taught") {
      return refuse("taken");
    }

    const settle = (id: string, place: PlanPlace) =>
      db.classSession.update({ data: { day: toDate(place.day), slot: place.slot }, where: { id } });

    // The place is unique, so one steps aside for the other.
    await settle(sessionId, { day: to.day, slot: NOWHERE });
    await settle(other.id, from);
    await settle(sessionId, to);

    // Moved off a day it was skipped on, it's planned again.
    await db.classSession.update({ data: { state: "planned" }, where: { id: sessionId } });

    return { after: { ...to }, before: { ...from }, output: {} };
  },
  target: aboutPlan,
});
