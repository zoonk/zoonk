import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolReach } from "../access/reach";
import { getSchoolDay } from "../access/school-day";
import { subjectGradesSchema } from "../classes/class-shape";
import { listMeetings } from "../day/class-meets";
import { toDay } from "../day/day-date";
import { getMainGrade, makeCalendars } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { type TaughtSubject, listTaughtSubjects } from "../day/taught-subjects";
import { findCurriculum } from "../places/curricula-for";
import { localizedSchema } from "../places/place-schema";
import { readReview } from "./plan-review";

/** Longer than any holiday but the one between two years. */
const MOST_DAYS = 62;

const timeSchema = z.object({
  day: z.iso.date(),
  ends: z.string().nullable(),
  isOver: z.boolean(),
  /** Which of its classes of the day it is, from 1. */
  slot: z.int(),
  starts: z.string().nullable(),
});
export type ClassTime = z.output<typeof timeSchema>;

const plannedSchema = z.object({
  day: z.iso.date(),
  hasNote: z.boolean(),
  id: z.string(),
  itemIds: z.array(z.string()),
  planId: z.string().nullable(),
  review: z.enum(["approved", "asked", "sent"]).nullable(),
  seenPlanId: z.string().nullable(),
  slot: z.int(),
  state: z.enum(["planned", "skipped", "taught"]),
  taughtItemIds: z.array(z.string()),
});
export type PlannedClass = z.output<typeof plannedSchema>;

const trackSchema = z.object({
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
  room: z.array(z.enum(["phone", "projector", "tablets"])),
  schoolId: z.string(),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  taughtItemIds: z.array(z.string()),
  /** When it meets in the days asked for. */
  times: z.array(timeSchema),
});
export type TeachingTrack = z.output<typeof trackSchema>;

const teachingSchema = z.object({
  schools: z.array(
    z.object({
      color: z.string().nullable(),
      crestUrl: z.string().nullable(),
      id: z.string(),
      languages: z.array(z.string()),
      name: z.string(),
      place: z.string(),
      readsPlans: z.boolean(),
      timeZone: z.string(),
      today: z.iso.date(),
    }),
  ),
  /** One for each subject of each grade this person teaches. */
  tracks: z.array(trackSchema),
});
export type Teaching = z.output<typeof teachingSchema>;

/** One grade of one subject, with the curriculum it follows. */
function toGradeTracks({ gradeKeys, rules, subject }: TaughtSubject) {
  const own = subjectGradesSchema.parse(subject.grades);
  const grades = rules.stages.flatMap((stage) => stage.grades);

  return gradeKeys.map((gradeKey) => {
    const grade = grades.find(({ key }) => key === gradeKey);

    return {
      age: grade?.age ?? null,
      curriculum:
        own.find((one) => one.grade === gradeKey)?.curriculum ??
        findCurriculum({
          day: rules.starts,
          grade: gradeKey,
          place: rules,
          subject: subject.subjectKey,
        }),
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
    ? day < toDay(getSchoolDay({ now, timeZone }))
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
      : await reach.classSession.findMany({
          omit: { board: true, ownPlan: true },
          orderBy: [{ day: "asc" }, { slot: "asc" }],
          where: {
            OR: [{ itemIds: { isEmpty: false } }, { state: { not: "planned" } }],
            classSubjectId: { in: taught.map(({ subject }) => subject.id) },
          },
        });

  return rows.map(({ note, review, ...row }) => ({
    ...row,
    day: toDay(row.day),
    hasNote: note !== null,
    review: readReview(review)?.state ?? null,
  }));
}

/** What someone teaches, in one school or all of theirs: each class's times and everything it has had or has planned. */
export const listTeaching = defineSchoolList({
  area: "teaching",
  from: ({ schoolId }) => (schoolId ? { school: schoolId } : "everySchool"),
  input: z.strictObject({
    /** From today when it's left out, and never before the year. */
    from: z.iso.date().optional(),
    schoolId: uuidSchema().optional(),
    until: z.iso.date(),
  }),
  name: "listTeaching",
  output: teachingSchema,
  run: async ({ now, personIds, reach, schools }, { from, until }) => {
    const taught = await listTaughtSubjects({ now, personIds, reach, schools });
    const sessions = await readSessions({ reach, taught });
    const calendarOf = makeCalendars();
    const todayAt = (timeZone: string) => toDay(getSchoolDay({ now, timeZone }));
    const rulesOf = new Map(taught.map(({ rules, school }) => [school.id, rules]));

    return {
      schools: schools.flatMap(({ settings, ...school }) => {
        const rules = rulesOf.get(school.id);

        return rules
          ? [
              {
                ...school,
                languages: rules.languages,
                readsPlans: settings.readsPlans,
                today: todayAt(school.timeZone),
              },
            ]
          : [];
      }),
      tracks: taught.flatMap((one) => {
        const { className, gradeKeys, rules, school, subject, yearId } = one;
        const calendar = calendarOf({ grade: getMainGrade({ gradeKeys }), rules, yearId });
        const first = from ?? todayAt(school.timeZone);

        const times = calendar
          .filter(({ date }) => date >= first && date <= until)
          .slice(0, MOST_DAYS)
          .flatMap(({ date }) =>
            listMeetings({ calendar, date, meets: subject.meets, rules }).map((time, index) => ({
              ...time,
              day: date,
              isOver: isOver({ day: date, ends: time.ends, now, timeZone: school.timeZone }),
              slot: index + 1,
            })),
          );

        const own = sessions.filter(({ classSubjectId }) => classSubjectId === subject.id);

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
