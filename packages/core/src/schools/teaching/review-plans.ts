import "server-only";
import { asc, eq, foundRow, jsonAt, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineSchoolChange, defineSchoolList, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { nameClassmates } from "../day/shown-name";
import { listItemNames } from "../library/shared-items";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { toJson } from "../work/to-json";
import { readOwnPlan } from "./own-plan";
import { aboutPlan, lockSession, onPlan } from "./plan-place";
import { type PlanReview, readReview } from "./plan-review";
import { seePlan } from "./see-plan";

const MOST_WORDS = 1000;
const MOST_AT_ONCE = 40;
const MOST_TO_READ = 60;

const wordsSchema = z.string().trim().max(MOST_WORDS);

async function saveReview({
  db,
  review,
  sessionId,
}: {
  db: SchoolsDb;
  review: PlanReview;
  sessionId: string;
}): Promise<void> {
  foundRow(
    await db
      .update(tables.classSessions)
      .set({ review: toJson(review) })
      .where(eq(tables.classSessions.id, sessionId))
      .returning({ id: tables.classSessions.id }),
  );
}

/** A teacher's plans go to whoever reads them before class. One sent again keeps what was said about it. */
export const sendPlans = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    sessionIds: z.array(uuidSchema()).min(1).max(MOST_AT_ONCE),
  }),
  name: "sendPlans",
  needsLessons: true,
  output: z.object({ sent: z.int() }),
  run: async ({ db, now, school }, { classSubjectId, sessionIds }) => {
    if (!school.settings.readsPlans) {
      return refuse("notThere");
    }

    const mine = await db.query.classSessions.findMany({
      columns: { id: true },
      orderBy: { id: "asc" },
      where: { classSubjectId, id: { in: sessionIds }, itemIds: { ne: [] }, state: "planned" },
    });

    for (const { id } of mine) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { review: before } = await lockSession(db, id);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await saveReview({
        db,
        review: {
          read: null,
          sentAt: now.toISOString(),
          state: "sent",
          words: readReview(before)?.words ?? [],
        },
        sessionId: id,
      });
    }

    return { after: { sent: mine.length }, before: null, output: { sent: mine.length } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * What whoever looks after the classes says about a plan: that it looks good, or what to change. Whoever
 * teaches the class writes back beside it.
 */
export const answerPlan = defineSchoolChange({
  area: "teaching",
  input: onPlan.extend({
    /** What was on their page, so nobody says yes to what they never read. */
    read: z.strictObject({ planId: uuidSchema().nullable(), revision: z.int().min(0) }),
    /** Null only writes. */
    state: z.enum(["approved", "asked"]).nullable(),
    words: wordsSchema,
  }),
  name: "answerPlan",
  needsLessons: true,
  output: z.object({}),
  run: async ({ actor, db, may, now }, { read, sessionId, state, words }) => {
    const { ownPlan, planId, plannedById, review: saved } = await lockSession(db, sessionId);
    const review = readReview(saved);

    // Nobody says their own plan looks good.
    const mayRead = may("change", "classes") && actor.personId !== plannedById;

    if (!review || (state !== null && !mayRead)) {
      return refuse("notThere");
    }

    const { revision } = readOwnPlan(ownPlan);

    if (state !== null && (read.planId !== planId || read.revision !== revision)) {
      return refuse("changedElsewhere");
    }

    if (words === "" && state !== "approved") {
      return refuse("empty");
    }

    await saveReview({
      db,
      review: {
        ...review,
        ...(state && { read, state }),
        words: words
          ? [...review.words, { at: now.toISOString(), byId: actor.personId, text: words }]
          : review.words,
      },
      sessionId,
    });

    return { after: { state: state ?? review.state, words }, before: null, output: {} };
  },
  target: aboutPlan,
  whenChanged: {
    ask: ({ sessionId }) => ({ sessionId }),
    reason: "changedElsewhere",
    see: seePlan,
  },
});

const toReadSchema = z.object({
  plans: z.array(
    z.object({
      className: z.string(),
      day: z.iso.date(),
      id: z.string(),
      itemIds: z.array(z.string()),
      languages: z.array(z.string()),
      picture: lessonIconSchema,
      subjectKey: z.string(),
      subjectName: localizedSchema,
      teacher: z.string().nullable(),
      title: z.string(),
    }),
  ),
});

/** The plans sent to whoever looks after a school's classes, the soonest class first. */
export const listPlansToRead = defineSchoolList({
  area: "classes",
  complete: async ({ plans }) => {
    const topics = await listItemNames(toIdKey(plans.map(({ itemIds }) => itemIds[0])));

    return {
      plans: plans.map((plan) => {
        const topic = topics.find(({ id }) => id === plan.itemIds[0]);
        return { ...plan, picture: topic?.picture ?? null, title: topic?.title ?? "" };
      }),
    };
  },
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listPlansToRead",
  needsLessons: true,
  output: toReadSchema,
  run: async ({ now, personIds, reach, schools }) => {
    const [school] = schools;

    if (!school?.settings.readsPlans) {
      return { plans: [] };
    }

    const rows = await reach.classSessions.findMany({
      columns: { board: false, ownPlan: false },
      limit: MOST_TO_READ,
      orderBy: (row) => [asc(row.day), asc(row.slot)],
      where: {
        RAW: (row) => jsonAt(row.review, ["state"]).eq("sent"),
        day: { gte: getSchoolDay({ now, timeZone: school.timeZone }) },
        itemIds: { ne: [] },
        plannedById: { notIn: [...personIds] },
      },
      with: { classSubject: { with: { schoolClass: { with: { year: true } } } } },
    });

    const teachers = await reach.schoolPeople.findMany({
      where: { id: { in: rows.flatMap(({ plannedById }) => plannedById ?? []) } },
    });

    const nameOf = nameClassmates(teachers);

    return {
      plans: rows.map(
        ({ classSubject: { schoolClass, subjectKey }, day, id, itemIds, plannedById }) => {
          const { languages, subjects } = yearRulesSchema.parse(schoolClass.year.rules);
          const teacher = teachers.find((one) => one.id === plannedById);

          return {
            className: schoolClass.name,
            day: toIsoDay(day),
            id,
            itemIds,
            languages,
            picture: null,
            subjectKey,
            subjectName: subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
            teacher: teacher ? nameOf(teacher).full : null,
            title: "",
          };
        },
      ),
    };
  },
});
