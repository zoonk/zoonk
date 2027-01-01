import "server-only";
import { foundRow, matching, sameAs, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { takesBoardPhotos } from "../access/lets-in";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { isAiToolOn } from "../ai/ai-tools";
import { inClassOn, readInClassNow } from "../attendance/expected-students";
import { roomSchema, roomThingSchema } from "../classes/class-shape";
import { nameCourse } from "../classes/name-courses";
import { listMeetings } from "../day/class-meets";
import { isClassOver } from "../day/school-time";
import { nameClassmates } from "../day/shown-name";
import { localizedSchema } from "../places/place-schema";
import { hasLessons } from "../plans/school-plan";
import { classStateSchema, planReviewStateSchema } from "./class-state";
import { getDayAhead } from "./day-ahead";
import { type OwnPlan, getOwnWords, ownClassSchema, readOwnPlan } from "./own-plan";
import { aboutPlan, gradeKeySchema, onPlan, placeSchema, readPlannedClass } from "./plan-place";
import { type PlanReview, readReview } from "./plan-review";

/** How far ahead a plan may be moved from its own page. */
const DAYS_AHEAD = 21;
const MOST_TIMES = 12;
const LATEST = 3;

const timeSchema = placeSchema.extend({
  ends: z.string().nullable(),
  /** What another plan there is about. Null for a free time. */
  itemId: z.string().nullable(),
  starts: z.string().nullable(),
});

export const classSchema = z
  .object({
    age: z.int().nullable(),
    /** Whether their school lets them ask AI to change a plan. */
    asksAi: z.boolean(),
    classId: z.string(),
    className: z.string(),
    classSubjectId: z.string(),
    gradeKey: z.string(),
    gradeName: localizedSchema,
    /** The school has our plans and lessons. Without them a class has its topic, its day and what was taught. */
    hasLessons: z.boolean(),
    languages: z.array(z.string()),
    /** Somebody who was away can see the board's photos. */
    letsStudentsIn: z.boolean(),
    place: z.string(),
    readsPlans: z.boolean(),
    room: z.array(roomThingSchema),
    school: z.object({ crestUrl: z.string().nullable(), id: z.string(), name: z.string() }),
    /** How many it's given to: the class, or one grade of it. */
    students: z.int(),
    subjectKey: z.string(),
    subjectName: localizedSchema,
    /** The last things the class was taught in it, the latest last. */
    taughtItemIds: z.array(z.string()),
    /** The class's next times, its own included. */
    times: z.array(timeSchema),
    today: z.iso.date(),
    /** Whether they may have lessons written from a file of their own. */
    writesFromFiles: z.boolean(),
  })
  .meta({ id: "PlanClass" });
export type PlanClass = z.output<typeof classSchema>;

async function readPlanClass({
  classSubjectId,
  db,
  gradeKey,
  now,
  on = null,
  school,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  gradeKey: string | null;
  now: Date;
  /** The day it's planned for, whose students it's counted for. Today's when it has none. */
  on?: Date | null;
  school: SchoolFacts;
}): Promise<z.input<typeof classSchema>> {
  const {
    classDays: { calendar, name, rules },
    gradeKeys,
    subject,
  } = await readPlannedClass({ classSubjectId, db });

  const { room } = foundRow(
    await db.query.schoolClasses.findFirst({
      columns: { room: true },
      where: { id: subject.classId },
    }),
  );

  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const today = toIsoDay(day);
  const until = getDayAhead({ days: DAYS_AHEAD, starts: rules.starts, today });

  const planned = await db.query.classSessions.findMany({
    columns: { board: false, ownPlan: false },
    where: { classSubjectId, day: { gte: day }, gradeKey: sameAs(gradeKey), itemIds: { ne: [] } },
  });

  const taught = await db.query.classSessions.findMany({
    columns: { taughtItemIds: true },
    limit: LATEST,
    orderBy: { day: "desc" },
    where: { classSubjectId, taughtItemIds: { ne: [] } },
  });

  const key = gradeKey ?? gradeKeys[0] ?? "";

  const grade = rules.stages.flatMap(({ grades }) => grades).find((one) => one.key === key);

  return {
    age: grade?.age ?? null,
    asksAi: isAiToolOn(school, "plansAndTests"),
    classId: subject.classId,
    className: name,
    classSubjectId,
    gradeKey: key,
    gradeName: grade?.name ?? { en: key },
    hasLessons: hasLessons(school.plan),
    languages: rules.languages,
    letsStudentsIn: takesBoardPhotos(school),
    place: school.place,
    readsPlans: school.settings.readsPlans,
    room: roomSchema.parse(room).has ?? [],
    school: { crestUrl: school.crestUrl, id: school.id, name: school.name },
    students: await db.$count(
      tables.enrollments,
      matching.enrollments({
        ...(on
          ? inClassOn({ classId: subject.classId, day: on })
          : await readInClassNow({ classId: subject.classId, db, now, school })),
        ...(gradeKey !== null && { gradeKey }),
      }),
    ),
    subjectKey: subject.subjectKey,
    subjectName: rules.subjects.find((one) => one.key === subject.subjectKey)?.name ?? {
      en: subject.subjectKey,
    },
    taughtItemIds: taught.toReversed().flatMap(({ taughtItemIds }) => taughtItemIds),
    times: calendar
      .filter(({ date }) => date >= today && date <= until)
      .flatMap(({ date }) =>
        listMeetings({ calendar, date, meets: subject.meets, rules }).map((time, index) => ({
          ...time,
          day: date,
          itemId:
            planned.find((one) => toIsoDay(one.day) === date && one.slot === index + 1)
              ?.itemIds[0] ?? null,
          slot: index + 1,
        })),
      )
      .filter(
        ({ day: date, ends }) =>
          on !== null || !isClassOver({ day: date, ends, now, timeZone: school.timeZone }),
      )
      .slice(0, MOST_TIMES),
    today,
    writesFromFiles: isAiToolOn(school, "plansAndTests") && hasLessons(school.plan),
  };
}

/** A class somebody is about to plan. */
export const seeClassToPlan = defineSchoolRead({
  area: "teaching",
  complete: nameCourse,
  forChangers: true,
  input: z.strictObject({ classSubjectId: uuidSchema(), gradeKey: gradeKeySchema }),
  name: "seeClassToPlan",
  output: classSchema,
  run: ({ db, now, school }, input) => readPlanClass({ ...input, db, now, school }),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export const planSchema = z.object({
  class: classSchema,
  day: z.iso.date(),
  ends: z.string().nullable(),
  /** Null for the whole class. */
  gradeKey: gradeKeySchema,
  id: z.string(),
  /** Whoever is asking planned it. */
  isMine: z.boolean(),
  itemIds: z.array(z.string()),
  may: z.object({
    /** Who is asking, for the day's count, when their school lets them ask AI to change it. */
    askAi: z.string().nullable(),
    change: z.boolean(),
    /** Whether they read other people's plans, and this one was sent. */
    read: z.boolean(),
  }),
  note: z.string().nullable(),
  own: ownClassSchema.nullable(),
  planId: z.string().nullable(),
  /** Who planned it, for whoever reads it. */
  planner: z.string().nullable(),
  /** The copy before the last change, to show what moved. Null when it was the shared one. */
  previous: ownClassSchema.nullable(),
  previousPlanId: z.string().nullable(),
  review: z
    .object({
      changedSince: z.boolean(),
      state: planReviewStateSchema,
      words: z.array(
        z.object({ at: z.iso.datetime(), by: z.string(), isMine: z.boolean(), text: z.string() }),
      ),
    })
    .nullable(),
  revision: z.int(),
  /** What the teacher asked for to get here. */
  said: z.string().nullable(),
  seenPlanId: z.string().nullable(),
  slot: z.int(),
  starts: z.string().nullable(),
  state: classStateSchema,
  /** Whether there's an earlier copy to go back to. */
  undoes: z.boolean(),
  /** What its teacher wrote themselves, for a class with no plan of ours. */
  words: z.string(),
});
export type SeenPlan = z.output<typeof planSchema>;

type ShowName = (id: string | null) => string | null;

function showReview({
  actorId,
  own,
  planId,
  review,
  showName,
}: {
  actorId: string;
  own: OwnPlan;
  planId: string | null;
  review: PlanReview | null;
  showName: ShowName;
}): z.input<typeof planSchema>["review"] {
  return (
    review && {
      changedSince:
        review.read !== null &&
        (review.read.revision !== own.revision || review.read.planId !== planId),
      state: review.state,
      words: review.words.map(({ at, byId, text }) => ({
        at,
        by: showName(byId) ?? "",
        isMine: byId === actorId,
        text,
      })),
    }
  );
}

/** One planned class, as its school gives it. Null for a time with nothing planned. */
export const seePlan = defineSchoolRead({
  area: "teaching",
  complete: async (seen) => seen && { ...seen, class: await nameCourse(seen.class) },
  input: onPlan,
  name: "seePlan",
  output: planSchema.nullable(),
  run: async ({ actor, db, may, now, school }, { sessionId }) => {
    const row = foundRow(
      await db.query.classSessions.findFirst({
        columns: { board: false },
        where: { id: sessionId },
      }),
    );

    if (row.itemIds.length === 0) {
      return null;
    }

    const { classSubjectId, gradeKey, plannedById, slot } = row;
    const day = toIsoDay(row.day);

    const {
      classDays: { calendar, isOpen, rules },
      subject,
    } = await readPlannedClass({ classSubjectId, db });

    const time = listMeetings({ calendar, date: day, meets: subject.meets, rules })[slot - 1];
    const own = readOwnPlan(row.ownPlan);
    const before = own.was.at(-1);
    const review = readReview(row.review);

    const people = await db.query.schoolPeople.findMany({
      where: {
        id: {
          in: [...(review?.words.map(({ byId }) => byId) ?? []), plannedById ?? actor.personId],
        },
      },
    });

    const nameOf = nameClassmates(people);

    const showName = (id: string | null) => {
      const person = people.find((one) => one.id === id);
      return person ? nameOf(person).short : null;
    };

    const mayChange = isOpen && row.state !== "taught" && may("change", "teaching");

    return {
      class: await readPlanClass({ classSubjectId, db, gradeKey, now, on: row.day, school }),
      day,
      ends: time?.ends ?? null,
      gradeKey,
      id: row.id,
      isMine: plannedById === actor.personId,
      itemIds: row.itemIds,
      may: {
        askAi: mayChange && isAiToolOn(school, "plansAndTests") ? actor.personId : null,
        change: mayChange,
        read: review !== null && may("change", "classes") && actor.personId !== plannedById,
      },
      note: row.note,
      own: own.content,
      planId: row.planId,
      planner: showName(plannedById),
      previous: before?.content ?? null,
      previousPlanId: before?.planId ?? null,
      review: showReview({ actorId: actor.personId, own, planId: row.planId, review, showName }),
      revision: own.revision,
      said: own.said,
      seenPlanId: row.seenPlanId,
      slot,
      starts: time?.starts ?? null,
      state: row.state,
      undoes: before !== undefined,
      words: getOwnWords(own, row.itemIds),
    };
  },
  target: aboutPlan,
});

/** What goes along with a refused change: the plan as somebody else left it. */
export const showChangedPlan = {
  ask: ({ sessionId }: { sessionId: string }) => ({ sessionId }),
  reason: "changedElsewhere",
  see: seePlan,
};
