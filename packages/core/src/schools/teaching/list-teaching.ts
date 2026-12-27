import "server-only";
import { asc } from "@zoonk/db";
import { addIsoDays, getWeekday, toIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolReach } from "../access/reach";
import { getSchoolDay } from "../access/school-day";
import { isAiToolOn } from "../ai/ai-tools";
import { roomThingSchema } from "../classes/class-shape";
import { findFollowed } from "../classes/find-followed";
import { nameCoursesOf } from "../classes/name-courses";
import { listMeetings } from "../day/class-meets";
import { getMainGrade, makeCalendars } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { type TaughtSubject, listTaughtSubjects } from "../day/taught-subjects";
import { localizedSchema } from "../places/place-schema";
import { hasLessons } from "../plans/school-plan";
import { classStateSchema, planReviewStateSchema } from "./class-state";
import { readReview } from "./plan-review";

/** Longer than any holiday but the one between two years. */
const MOST_AHEAD = 62;

const rangeSchema = z.discriminatedUnion("kind", [
  /** From today, or from the first day of a year that hasn't begun. */
  z.strictObject({ days: z.int().min(0).max(MOST_AHEAD), kind: z.literal("ahead") }),
  /** The week a day is in, or today, and the days until it: what comes next follows from them. */
  z.strictObject({
    day: z.iso.date().nullable(),
    /** From 1 for Monday to 7. */
    firstWeekday: z.int().min(1).max(DAYS_PER_WEEK),
    kind: z.literal("week"),
  }),
]);
export type TeachingRange = z.output<typeof rangeSchema>;

const timeSchema = z
  .object({
    day: z.iso.date(),
    ends: z.string().nullable(),
    isOver: z.boolean(),
    /** Which of its classes of the day it is, from 1. */
    slot: z.int(),
    starts: z.string().nullable(),
  })
  .meta({ id: "ClassTime" });
export type ClassTime = z.output<typeof timeSchema>;

const plannedSchema = z
  .object({
    day: z.iso.date(),
    hasNote: z.boolean(),
    id: z.string(),
    itemIds: z.array(z.string()),
    planId: z.string().nullable(),
    review: planReviewStateSchema.nullable(),
    seenPlanId: z.string().nullable(),
    slot: z.int(),
    state: classStateSchema,
    taughtItemIds: z.array(z.string()),
  })
  .meta({ id: "PlannedClass" });
export type PlannedClass = z.output<typeof plannedSchema>;

const trackSchema = z
  .object({
    /** How old the grade's students are. */
    age: z.int().nullable(),
    classId: z.string(),
    className: z.string(),
    classSubjectId: z.string(),
    /** The publisher's id of the curriculum it follows. Null for a subject with none. */
    curriculum: z.string().nullable(),
    gradeKey: z.string(),
    gradeName: localizedSchema,
    /** True in a class with several grades, whose plans are each for one of them. */
    isOneOfSeveral: z.boolean(),
    /** Everything it has this year, planned or over, first to last. */
    planned: z.array(plannedSchema),
    room: z.array(roomThingSchema),
    schoolId: z.string(),
    subjectKey: z.string(),
    subjectName: localizedSchema,
    taughtItemIds: z.array(z.string()),
    /** When it meets in the days asked for. */
    times: z.array(timeSchema),
  })
  .meta({ id: "TeachingTrack" });
export type TeachingTrack = z.output<typeof trackSchema>;

const teachingSchema = z.object({
  /** The days asked for that a school could have class, with why there's none on some. */
  days: z.array(
    z.object({
      date: z.iso.date(),
      /** What the school wrote on that day: its events, or why there's no class. */
      events: z.array(z.string()),
      holiday: localizedSchema.nullable(),
    }),
  ),
  /** The first and last day asked for. The times start today when that's sooner. */
  range: z.object({ from: z.iso.date(), until: z.iso.date() }),
  schools: z.array(
    z
      .object({
        /** Whether its teachers may ask AI to change a plan. */
        asksAi: z.boolean(),
        color: z.string().nullable(),
        crestUrl: z.string().nullable(),
        /** Its classes have our plans and lessons to start from. */
        hasLessons: z.boolean(),
        id: z.string(),
        languages: z.array(z.string()),
        name: z.string(),
        place: z.string(),
        readsPlans: z.boolean(),
        timeZone: z.string(),
        today: z.iso.date(),
        /** Whether they may have lessons written from a file of their own, which its plan has. */
        writesFromFiles: z.boolean(),
      })
      .meta({ id: "TeachingSchool" }),
  ),
  /** One for each subject of each grade this person teaches. */
  tracks: z.array(trackSchema),
});
export type Teaching = z.output<typeof teachingSchema>;

/** So many days from today, or from the first day of a year still to come: schools plan it in the holidays before. */
export function getDayAhead({
  days,
  starts,
  today,
}: {
  days: number;
  /** The year's first day. */
  starts: string;
  today: string;
}): string {
  return addIsoDays({ day: starts > today ? starts : today, days });
}

function findRange({
  asked,
  taught,
  today,
}: {
  asked: TeachingRange;
  taught: readonly TaughtSubject[];
  today: string;
}) {
  if (asked.kind === "ahead") {
    // The last school's year to begin says how far it goes, and each class stops at its own.
    const starts =
      taught
        .map(({ rules }) => rules.starts)
        .toSorted()
        .at(-1) ?? today;

    return { from: today, until: getDayAhead({ days: asked.days, starts, today }) };
  }

  const day = asked.day ?? today;
  const back = (getWeekday(day) - asked.firstWeekday + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  const from = addIsoDays({ day, days: -back });
  return { from, until: addIsoDays({ day: from, days: DAYS_PER_WEEK - 1 }) };
}

/** One grade of one subject, with the curriculum it follows. */
function toGradeTracks({ gradeKeys, rules, subject }: TaughtSubject) {
  const grades = rules.stages.flatMap((stage) => stage.grades);

  return gradeKeys.map((gradeKey) => {
    const grade = grades.find(({ key }) => key === gradeKey);

    return {
      age: grade?.age ?? null,
      curriculum: findFollowed({ gradeKey, rules, subject }),
      gradeKey,
      gradeName: grade?.name ?? { en: gradeKey },
    };
  });
}

/** A class nobody gave a time is over with its day. */
function isOver({
  day,
  ends,
  now,
  timeZone,
}: {
  day: string;
  ends: string | null;
  now: Date;
  timeZone: string;
}): boolean {
  return ends === null
    ? day < toIsoDay(getSchoolDay({ now, timeZone }))
    : toInstant({ day, time: ends, timeZone }) <= now;
}

async function readSessions({
  reach,
  taught,
}: {
  reach: SchoolReach;
  taught: readonly TaughtSubject[];
}) {
  const rows =
    taught.length === 0
      ? []
      : await reach.classSessions.findMany({
          columns: { board: false, ownPlan: false },
          orderBy: (row) => [asc(row.day), asc(row.slot)],
          where: {
            OR: [{ itemIds: { ne: [] } }, { state: { ne: "planned" } }],
            classSubjectId: { in: taught.map(({ subject }) => subject.id) },
          },
        });

  return rows.map(({ note, review, ...row }) => ({
    ...row,
    day: toIsoDay(row.day),
    hasNote: note !== null,
    review: readReview(review)?.state ?? null,
  }));
}

/** What someone teaches, in one school or all of theirs: each class's times and everything it has had or has planned. */
export const listTeaching = defineSchoolList({
  area: "teaching",
  complete: async ({ tracks, ...teaching }) => ({
    ...teaching,
    tracks: await nameCoursesOf(tracks),
  }),
  from: ({ schoolId }) => (schoolId ? { school: schoolId } : "everySchool"),
  input: z.strictObject({
    /** Everything one class has, for whoever looks after it too. */
    classId: uuidSchema().optional(),
    /** The same for one subject of a class. */
    classSubjectId: uuidSchema().optional(),
    range: rangeSchema,
    schoolId: uuidSchema().optional(),
  }),
  name: "listTeaching",
  output: teachingSchema,
  run: async ({ now, personIds, reach, schools }, { classId, classSubjectId, range: asked }) => {
    const taught = await listTaughtSubjects({
      classId,
      classSubjectId,
      now,
      personIds,
      reach,
      schools,
    });

    const sessions = await readSessions({ reach, taught });
    const calendarOf = makeCalendars();
    const todayAt = (timeZone: string) => toIsoDay(getSchoolDay({ now, timeZone }));
    const rulesOf = new Map(taught.map(({ rules, school }) => [school.id, rules]));

    const [first] = schools;
    const range = findRange({ asked, taught, today: todayAt(first?.timeZone ?? "UTC") });

    // A fair on a Saturday is a day of the week too.
    const all = taught.flatMap(({ gradeKeys, rules, yearId }) =>
      calendarOf({ grade: getMainGrade({ gradeKeys }), rules, yearId }).filter(
        ({ date, events, kind }) =>
          (kind !== "weekend" || events.length > 0) && date >= range.from && date <= range.until,
      ),
    );

    const days = [...Map.groupBy(all, ({ date }) => date)].map(([date, same]) => ({
      date,
      events: [...new Set(same.flatMap(({ events, title }) => [title ?? [], events].flat()))],
      holiday: same.find(({ holiday }) => holiday !== null)?.holiday ?? null,
    }));

    return {
      days: days.toSorted((a, b) => a.date.localeCompare(b.date)),
      range,
      schools: schools.flatMap(({ aiStop, settings, ...school }) => {
        const hasPlansAi = isAiToolOn({ aiStop, settings }, "plansAndTests");
        const rules = rulesOf.get(school.id);

        return rules
          ? [
              {
                ...school,
                asksAi: hasPlansAi,
                hasLessons: hasLessons(school.plan),
                languages: rules.languages,
                readsPlans: settings.readsPlans,
                today: todayAt(school.timeZone),
                writesFromFiles: hasPlansAi && hasLessons(school.plan),
              },
            ]
          : [];
      }),
      tracks: taught.flatMap((one) => {
        const { className, gradeKeys, rules, school, subject, yearId } = one;
        const calendar = calendarOf({ grade: getMainGrade({ gradeKeys }), rules, yearId });
        const ownToday = todayAt(school.timeZone);
        const start = range.from < ownToday ? range.from : ownToday;

        const until =
          asked.kind === "ahead"
            ? getDayAhead({ days: asked.days, starts: rules.starts, today: ownToday })
            : range.until;

        const times = calendar
          .filter(({ date }) => date >= start && date <= until)
          .flatMap(({ date }) =>
            listMeetings({ calendar, date, meets: subject.meets, rules }).map((time, index) => ({
              ...time,
              day: date,
              isOver: isOver({ day: date, ends: time.ends, now, timeZone: school.timeZone }),
              slot: index + 1,
            })),
          );

        const own = sessions.filter((session) => session.classSubjectId === subject.id);

        return toGradeTracks(one).map((grade) => {
          const planned = own.filter(
            ({ gradeKey }) => gradeKey === null || gradeKey === grade.gradeKey,
          );

          return {
            ...grade,
            classId: subject.classId,
            className,
            classSubjectId: subject.id,
            isOneOfSeveral: gradeKeys.length > 1,
            planned,
            room: one.room.has ?? [],
            schoolId: school.id,
            subjectKey: subject.subjectKey,
            subjectName: rules.subjects.find(({ key }) => key === subject.subjectKey)?.name ?? {
              en: subject.subjectKey,
            },
            taughtItemIds: [...new Set(planned.flatMap(({ taughtItemIds }) => taughtItemIds))],
            times,
          };
        });
      }),
    };
  },
});
