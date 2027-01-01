import "server-only";
import { type ClassSession, eq, foundRow, matching, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { oweNextUnit } from "../content/owe-content";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { startWritingLessons } from "../due/start-due-work";
import { type SharedPlan } from "../library/library-contract";
import { OWN_TOPIC } from "../library/own-topics";
import { getSharedPlan } from "../library/shared-items";
import { toJson } from "../work/to-json";
import { clearOwnPlan, moveOn, readOwnPlan } from "./own-plan";
import {
  type PlanPlace,
  aboutPlan,
  gradeKeySchema,
  holdHours,
  holdSession,
  lockPlan,
  meetsAt,
  onPlan,
  placeSchema,
  readPlannedClass,
  swapPlaces,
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

/** What a class can have: anything of its grades, and its own subject's topics of any other grade. */
async function checkItems({
  db,
  gradeKeys,
  itemIds,
  subjectKey,
}: {
  db: SchoolsDb;
  gradeKeys: readonly string[];
  itemIds: readonly string[];
  subjectKey: string;
}): Promise<void> {
  if (gradeKeys.length === 0) {
    refuse("notThere");
  }

  const asked = [...new Set(itemIds)];

  const found = await db.$count(
    tables.curriculumItems,
    matching.curriculumItems({
      AND: [
        // A teacher's own topic is in no list, and comes back when they put its plan back.
        { OR: [{ isTeachable: true }, { kind: OWN_TOPIC }] },
        {
          OR: [
            { gradeKeys: { arrayOverlaps: [...gradeKeys] } },
            { subjectKeys: { arrayOverlaps: [subjectKey] } },
          ],
        },
      ],
      id: { in: asked },
    }),
  );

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
  /** `revisions`: the count each one's next change names, in the same order. */
  output: z.object({ revisions: z.array(z.int()), sessionIds: z.array(uuidSchema()) }),
  run: async ({ actor, db, loaded, now }, { classSubjectId, gradeKey, plans }) => {
    await holdHours(db, classSubjectId);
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

    await checkItems({
      db,
      gradeKeys: grades,
      itemIds: plans.map(({ itemId }) => itemId),
      subjectKey: subject.subjectKey,
    });

    const saved: { revision: number; sessionId: string }[] = [];

    // One transaction has one connection, and each time is held in the order it was sent.
    for (const plan of plans) {
      const { day, itemId, planId, slot } = plan;
      // oxlint-disable-next-line no-await-in-loop -- See above.
      const row = await holdSession({ classSubjectId, db, gradeKey, place: { day, slot } });
      const isSame = row.itemIds.includes(itemId);
      // Taken out and put back, it's the copy its teacher had.
      const isBack = planId !== null && row.planId === planId;
      const before = readOwnPlan(row.ownPlan);
      const own = isSame || isBack ? before : clearOwnPlan(before);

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

        foundRow(
          // oxlint-disable-next-line no-await-in-loop -- See above.
          await db
            .update(tables.classSessions)
            .set(
              isBack ? data : { ...data, ownPlan: toJson(own), review: null, seenPlanId: planId },
            )
            .where(eq(tables.classSessions.id, row.id))
            .returning({ id: tables.classSessions.id }),
        );
      }

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await oweWriting({ db, now, plan });
      saved.push({ revision: own.revision, sessionId: row.id });
    }

    await oweNextUnit(db, { classSubjectId, now });

    return {
      after: { days: plans.map(({ day }) => day), items: plans.map(({ itemId }) => itemId) },
      before: null,
      output: {
        revisions: saved.map(({ revision }) => revision),
        sessionIds: saved.map(({ sessionId }) => sessionId),
      },
    };
  },
  starts: () => startWritingLessons(),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** The plan on the page, by what it's about: another may have taken its place since. */
const onItem = onPlan.extend({ itemId: uuidSchema() });

async function lockItem({
  db,
  itemId,
  sessionId,
}: { db: SchoolsDb } & z.output<typeof onItem>): Promise<ClassSession> {
  const session = await lockPlan(db, sessionId);
  return session.itemIds.includes(itemId) ? session : refuse("changedElsewhere");
}

/**
 * Takes a plan off its day. Its copy waits there, so putting it back is whole. What was said about it goes:
 * whatever comes next is read again.
 */
export const removePlan = defineSchoolChange({
  area: "teaching",
  input: onItem,
  name: "removePlan",
  output: z.object({}),
  run: async ({ db }, { itemId, sessionId }) => {
    const { day, itemIds, ownPlan } = await lockItem({ db, itemId, sessionId });

    foundRow(
      await db
        .update(tables.classSessions)
        .set({ itemIds: [], ownPlan: toJson(moveOn(readOwnPlan(ownPlan))), review: null })
        .where(eq(tables.classSessions.id, sessionId))
        .returning({ id: tables.classSessions.id }),
    );

    const others = await db.$count(
      tables.classSessions,
      matching.classSessions({ itemIds: { arrayContains: [itemId] }, planId: { isNull: true } }),
    );

    if (others === 0) {
      await finishSchoolWork(db, { kind: "writeItem", rowId: itemId });
    }

    return { after: { items: [] }, before: { days: [toIsoDay(day)], items: itemIds }, output: {} };
  },
  target: aboutPlan,
});

/** Moves a plan to another of its class's times. A plan that's already there comes to this one's. */
export const movePlan = defineSchoolChange({
  area: "teaching",
  input: onItem.extend({ to: placeSchema }),
  name: "movePlan",
  output: z.object({}),
  run: async ({ db, now, school }, { itemId, sessionId, to }) => {
    const { classSubjectId } = await db.query.classSessions
      .findFirst({ columns: { classSubjectId: true }, where: { id: sessionId } })
      .then(foundRow);

    await holdHours(db, classSubjectId);
    const { day, gradeKey, slot } = await lockItem({ db, itemId, sessionId });
    const { classDays, subject } = await readPlannedClass({ classSubjectId, db });
    const from: PlanPlace = { day: toIsoDay(day), slot };

    if (from.day === to.day && from.slot === to.slot) {
      return { after: { ...to }, before: { ...from }, output: {} };
    }

    if (
      parseIsoDay(to.day) < getSchoolDay({ now, timeZone: school.timeZone }) ||
      !meetsAt({ classDays, meets: subject.meets, place: to })
    ) {
      return refuse("notThere");
    }

    const other = await holdSession({ classSubjectId, db, gradeKey, place: to });

    if (other.state === "taught") {
      return refuse("taken");
    }

    await swapPlaces({ db, from, otherId: other.id, sessionId, to });

    // Moved off a day it was skipped on, it's planned again.
    foundRow(
      await db
        .update(tables.classSessions)
        .set({ state: "planned" })
        .where(eq(tables.classSessions.id, sessionId))
        .returning({ id: tables.classSessions.id }),
    );

    return { after: { ...to }, before: { ...from }, output: {} };
  },
  target: aboutPlan,
});
