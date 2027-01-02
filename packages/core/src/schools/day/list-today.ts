import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineSchoolList } from "../access/define-school-capability";
import { takesBoardPhotos } from "../access/lets-in";
import { getSchoolDay } from "../access/school-day";
import { nameCoursesOf } from "../classes/name-courses";
import { nameItems } from "../library/name-items";
import { localizedSchema } from "../places/place-schema";
import { hasLessons } from "../plans/school-plan";
import { classStateSchema } from "../teaching/class-state";
import { listComingLessons } from "../teaching/get-plan-list";
import { listFixedTests } from "../tests/list-fixed-tests";
import { listRoundTests, roundTestToGiveSchema } from "../tests/list-round-tests";
import { nameLessons } from "../work/name-lessons";
import { addTopics, comingTopicSchema } from "./coming-topics";
import { makeDayMeetings } from "./day-meetings";
import { listUntaken, readNotes, untakenRollSchema } from "./list-earlier";
import { listNewcomers } from "./list-newcomers";
import { listToCheck, toCheckSchema } from "./list-to-check";
import { listNextTimes } from "./next-times";
import { listTaughtSubjects } from "./taught-subjects";

const plannedSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  picture: lessonIconSchema,
  title: z.string().nullable(),
});

const meetingSchema = z.object({
  classId: z.string(),
  className: z.string(),
  classSubjectId: z.string().nullable(),
  day: z.iso.date(),
  ends: z.string().nullable(),
  /** The real moment, which two schools' clocks may write differently. */
  endsAt: z.iso.datetime().nullable(),
  languages: z.array(z.string()),
  /** What's planned then, one for each grade that plans on its own. */
  plans: z.array(plannedSchema),
  schoolId: z.string(),
  sessionSlot: z.int(),
  starts: z.string().nullable(),
  startsAt: z.iso.datetime().nullable(),
  subjectKey: z.string().nullable(),
  subjectName: localizedSchema.nullable(),
  /** What would come then, where nothing is planned. Only for whoever asks with `bringsTopics`. */
  topic: comingTopicSchema.nullable(),
});

const todayMeetingSchema = meetingSchema.extend({
  /** What its last class left written for this one, such as where they stopped. */
  note: z.string().nullable(),
  /** The attendance this class takes now. Null for someone who doesn't take it. */
  roll: z
    .object({
      slot: z.int(),
      /** Null until someone says "Done". */
      taken: z.object({ here: z.int(), of: z.int() }).nullable(),
    })
    .nullable(),
  /** What the class diary says so far. */
  state: classStateSchema,
});
export type TodayMeeting = z.output<typeof todayMeetingSchema>;

/** The next time something meets, today's included until it's over. Null when nobody gave it an hour. */
const nextTimeSchema = z
  .object({ day: z.iso.date(), starts: z.string(), startsAt: z.iso.datetime() })
  .meta({ id: "NextTime" })
  .nullable();

const taughtSubjectSchema = z.object({
  classSubjectId: z.string(),
  next: nextTimeSchema,
  subjectKey: z.string(),
  subjectName: localizedSchema,
  /** What it's on then. Only for whoever asks with `bringsTopics`. */
  topic: comingTopicSchema.nullable(),
});

const taughtClassSchema = z.object({
  classId: z.string(),
  className: z.string(),
  next: nextTimeSchema,
  schoolId: z.string(),
  /** Those they teach there, the soonest first. */
  subjects: z.array(taughtSubjectSchema),
});

export const todaySchema = z.object({
  asOf: z.iso.datetime(),
  /** Every class they teach, whether it meets today or not, the soonest first. */
  classes: z.array(taughtClassSchema),
  /** Tests they gave with a question whose key we found wrong, in the last few days. */
  fixedTests: z.array(
    z.object({
      assignmentId: z.string(),
      className: z.string(),
      /** Its term is closed, so nothing changed until somebody decides. */
      isWaiting: z.boolean(),
      title: z.string(),
    }),
  ),
  /** False for someone who teaches no class. */
  hasClasses: z.boolean(),
  meetings: z.array(todayMeetingSchema),
  newcomers: z.array(
    z.object({
      classId: z.string(),
      className: z.string(),
      enrollmentId: z.string(),
      name: z.string(),
      startsOn: z.iso.date(),
    }),
  ),
  /** The first class of the next day with any. */
  next: meetingSchema.nullable(),
  /** Tests an office gave to their classes, for them to say how and when. */
  roundTests: z.array(roundTestToGiveSchema),
  schools: z.array(
    z.object({
      color: z.string().nullable(),
      crestUrl: z.string().nullable(),
      /** Its classes have our plans and lessons to start from. */
      hasLessons: z.boolean(),
      id: z.string(),
      /** It keeps records and its students log in, so a photo of the board may be kept and has somebody to see it. */
      letsStudentsIn: z.boolean(),
      name: z.string(),
      timeZone: z.string(),
    }),
  ),
  /** What students handed in and wait for them to read. */
  toCheck: z.array(toCheckSchema),
  /** The last attendance each class still owes from the days before. */
  untaken: z.array(untakenRollSchema),
});
export type Today = z.output<typeof todaySchema>;

const PRESENT = new Set(["late", "present"]);

/** Each planned class by what it's on, work to read by its lesson, and each subject that's a course by its title. */
async function nameDay(today: Today): Promise<Today> {
  const { classes, meetings, next, toCheck } = today;
  const planned = [...meetings, ...(next ? [next] : [])].flatMap(({ plans }) => plans);

  const [names, subjects, works] = await Promise.all([
    nameItems(planned.map(({ itemId }) => itemId)),
    nameCoursesOf(classes.flatMap((one) => one.subjects)),
    nameLessons(toCheck.flatMap(({ work }) => work ?? [])),
  ]);

  const inOrder = works.values();
  const subjectOf = new Map(subjects.map((subject) => [subject.classSubjectId, subject]));

  const named = <Meeting extends { plans: Today["meetings"][number]["plans"] }>(
    meeting: Meeting,
  ): Meeting => ({
    ...meeting,
    plans: meeting.plans.map((plan) => {
      const topic = names.find(({ id }) => id === plan.itemId);
      return { ...plan, picture: topic?.picture ?? null, title: topic?.title ?? null };
    }),
  });

  return {
    ...today,
    classes: classes.map((one) => ({
      ...one,
      subjects: one.subjects.map((subject) => subjectOf.get(subject.classSubjectId) ?? subject),
    })),
    meetings: meetings.map((meeting) => named(meeting)),
    next: next && named(next),
    toCheck: toCheck.map((one) => ({
      ...one,
      work: one.work && (inOrder.next().value ?? one.work),
    })),
  };
}

/** One teacher's day in every school they work at, each class by its own school's clock. */
export const listToday = defineSchoolList({
  area: "teaching",
  complete: async (answer, { bringsTopics }) => {
    const [today, coming] = await Promise.all([
      nameDay(answer),
      bringsTopics && answer.hasClasses ? listComingLessons() : [],
    ]);

    return addTopics(today, coming);
  },
  from: () => "everySchool",
  input: z.strictObject({
    /** The next day's classes too, for a phone that may have no signal then. Each says its day. */
    bringsTomorrow: z.boolean().default(false),
    /** What each class does next, for a phone, whose pages all start from this one answer. */
    bringsTopics: z.boolean().default(false),
  }),
  isOnPhone: true,
  name: "listToday",
  output: todaySchema,
  run: async ({ now, personIds, reach, schools }, { bringsTomorrow }) => {
    const taught = await listTaughtSubjects({ now, personIds, reach, schools });

    const days = new Map(
      schools.map(({ id, timeZone }) => [id, toIsoDay(getSchoolDay({ now, timeZone }))]),
    );

    const dayOf = (schoolId: string) => days.get(schoolId) ?? toIsoDay(now);
    const { listNext, listOn } = makeDayMeetings(taught);
    const ahead = bringsTomorrow ? [0, 1] : [0];

    const meetings = ahead.flatMap((more) =>
      listOn((schoolId) => addIsoDays({ day: dayOf(schoolId), days: more })),
    );

    const classIds = [...new Set(taught.map(({ subject }) => subject.classId))];

    const onDays = {
      in: [...new Set(meetings.map(({ day }) => day))].map((day) => parseIsoDay(day)),
    };

    const next = listNext(dayOf);

    // None needs another, so they share a trip.
    const [rolls, sessions, fixedTests, newcomers, roundTests, toCheck, untaken, notes] =
      await Promise.all([
        meetings.length === 0
          ? []
          : reach.attendanceRolls.findMany({
              where: { classId: { in: classIds }, day: onDays },
              with: { marks: { columns: { meaning: true } } },
            }),
        taught.length === 0
          ? []
          : reach.classSessions.findMany({
              columns: { board: false, ownPlan: false },
              where: {
                classSubjectId: { in: taught.map(({ subject }) => subject.id) },
                day: { in: [...onDays.in, ...(next ? [parseIsoDay(next.day)] : [])] },
              },
            }),
        listFixedTests({ classSubjectIds: taught.map(({ subject }) => subject.id), now, reach }),
        listNewcomers({ classIds, now, reach, schools }),
        listRoundTests({ now, reach, schools, taught }),
        listToCheck({ now, reach, schools, taught }),
        listUntaken({ dayOf, listOn, reach, taught }),
        readNotes({ dayOf, reach, taught }),
      ]);

    const listSessions = (meeting: {
      classSubjectId: string | null;
      day: string;
      sessionSlot: number;
    }) =>
      sessions.filter(
        ({ classSubjectId, day, slot }) =>
          classSubjectId === meeting.classSubjectId &&
          slot === meeting.sessionSlot &&
          toIsoDay(day) === meeting.day,
      );

    const listPlans = (meeting: Parameters<typeof listSessions>[0]) =>
      listSessions(meeting).flatMap(({ id, itemIds: [itemId] }) =>
        itemId ? [{ id, itemId, picture: null, title: null }] : [],
      );

    const taughtSchools = new Set(taught.map(({ school }) => school.id));

    return {
      asOf: now.toISOString(),
      classes: listNextTimes({ dayOf, now, taught }).map((one) => ({
        ...one,
        subjects: one.subjects.map((subject) => ({ ...subject, topic: null })),
      })),
      fixedTests,
      hasClasses: taught.length > 0,
      meetings: meetings.map(({ rollSlot, ...meeting }) => {
        const roll = rolls.find(
          ({ classId, day, slot }) =>
            classId === meeting.classId && slot === rollSlot && toIsoDay(day) === meeting.day,
        );

        const over = listSessions(meeting).find(({ state }) => state !== "planned");

        const away = roll?.marks.filter(({ meaning }) => !PRESENT.has(meaning)).length ?? 0;

        return {
          ...meeting,
          note: over ? null : (notes.get(meeting.classSubjectId ?? "") ?? null),
          plans: listPlans(meeting),
          roll:
            rollSlot === null
              ? null
              : {
                  slot: rollSlot,
                  taken: roll
                    ? { here: roll.expected.length - away, of: roll.expected.length }
                    : null,
                },
          state: over?.state ?? ("planned" as const),
          topic: null,
        };
      }),
      newcomers,
      next: next && { ...next, plans: listPlans(next), topic: null },
      roundTests,
      schools: schools
        .filter(({ id }) => taughtSchools.has(id))
        .map((school) => ({
          ...school,
          hasLessons: hasLessons(school.plan),
          letsStudentsIn: takesBoardPhotos(school),
        })),
      toCheck,
      untaken,
    };
  },
});
