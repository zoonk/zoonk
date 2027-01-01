import { type Filter } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, isOpenOnDay, keepYearNow, openOn } from "../access/school-day";
import { AWAY_MEANINGS } from "../attendance/away";
import { subjectGradesSchema } from "../classes/class-shape";
import { nameCourses } from "../classes/name-courses";
import { findCourseIds } from "../courses/find-course";
import {
  type FollowedCourse,
  findFollowedCourse,
  followedCourseSchema,
} from "../courses/followed-course";
import { type CalendarDay, buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { findOpensOn } from "../tests/opens-on";
import { findOwnTestState } from "../tests/own-state";
import { isTryOver } from "../tests/test-clock";
import { readTestRules } from "../tests/test-rules";
import { assignmentKindSchema } from "../work/assignment-kind";
import { toSchoolDay } from "../work/given-rows";
import { getWorkFileName } from "../work/hand-in-task";
import { isForWholeClass } from "../work/whole-class";
import { findLatestTry, hasReply, isWorkDone } from "../work/work-decision";

/** After this, a day away is a while ago and what's left of it is ordinary work. */
const CATCH_UP_DAYS = 14;
/** An event after a long holiday waits until it is near. */
const EVENT_DAYS = 7;

const taughtSchema = z.object({
  day: z.iso.date(),
  /** What was taught to the end. */
  itemIds: z.array(z.string()),
  /** What was on the board, by name. */
  photos: z.array(z.string()),
  sessionId: z.string(),
  /** What the class was about, finished or not. */
  topicIds: z.array(z.string()),
});

export const mySubjectSchema = followedCourseSchema.extend({
  age: z.int().nullable(),
  id: z.string(),
  /** A teacher has this class open right now. */
  isOpen: z.boolean(),
  key: z.string(),
  /** The one they learn in it, at their own pace and never the class's. Null for any other subject. */
  language: z.string().nullable(),
  mayGoAhead: z.boolean(),
  name: localizedSchema,
  /** What the class diary says was taught, by day. */
  taught: z.array(taughtSchema),
});

export const myWorkSchema = z.object({
  /** The days they weren't here lately, by the school's own calendar. */
  awayOn: z.array(z.iso.date()),
  /** Their main class. Null for one who's in no class yet. */
  classId: z.string().nullable(),
  /** Lessons they did this year in a class they left since. */
  doneBefore: z.array(z.string()),
  /** What their school does today and until the next day with classes. */
  events: z.array(z.object({ day: z.iso.date(), title: z.string() })),
  /** Nothing new is opened once it's over. */
  isYearOpen: z.boolean(),
  languages: z.array(z.string()),
  /** Moments compare by this, whatever the device's clock says. */
  now: z.iso.datetime(),
  subjects: z.array(mySubjectSchema),
  today: z.iso.date(),
  work: z.array(
    z.object({
      classSubjectId: z.string(),
      dueAt: z.iso.datetime().nullable(),
      dueOn: z.iso.date().nullable(),
      givenAt: z.iso.datetime(),
      /** The day the class got it. A test's is the day it's for, and null while it's for any day. */
      givenOn: z.iso.date().nullable(),
      id: z.string(),
      /** They ended their latest try, or its time ran out, and nobody asked for another. */
      isDone: z.boolean(),
      /** Given to everyone in the class, not to some. */
      isForClass: z.boolean(),
      /** A teacher gave it. The class's next lesson is given by nobody. */
      isGiven: z.boolean(),
      /** They can do it on their own screen now. A test on paper or with cards is only a day to know about. */
      isOpen: z.boolean(),
      isStarted: z.boolean(),
      kind: assignmentKindSchema,
      lessonId: z.string().nullable(),
      /** The day it opens, for a test that stays open until `dueOn`. Null for anything else. */
      opensOn: z.iso.date().nullable(),
      /** When the teacher last wrote back about it. */
      repliedAt: z.iso.datetime().nullable(),
      title: z.string().nullable(),
    }),
  ),
});

export type MyWork = z.output<typeof myWorkSchema>;

/** Friday's page has Monday's fair, and one on the Saturday between them. */
function listEvents({
  calendar,
  today,
}: {
  calendar: readonly CalendarDay[];
  today: Date;
}): MyWork["events"] {
  const from = toIsoDay(today);
  const next = calendar.find((one) => one.date > from && hasClasses(one))?.date ?? from;
  const last = toIsoDay(new Date(today.getTime() + EVENT_DAYS * MS_PER_DAY));

  return calendar
    .filter(({ date }) => date >= from && date <= next && date <= last)
    .flatMap(({ date, events }) => events.map((title) => ({ day: date, title })));
}

/** What a grade learns to speak in a subject, when its course is a language. */
function findOwnLanguage({
  gradeKey,
  subject,
}: {
  gradeKey: string;
  subject: { grades: unknown };
}): string | null {
  const own = subjectGradesSchema.parse(subject.grades).find(({ grade }) => grade === gradeKey);
  return own?.course && own.language ? own.language.to : null;
}

const NO_COURSE: FollowedCourse = { courseId: null, official: null };

/** For one who's in no class yet. */
const NOTHING = {
  awayOn: [],
  classId: null,
  doneBefore: [],
  events: [],
  isYearOpen: false,
  languages: [],
  subjects: [],
  work: [],
};

type Tried = Parameters<typeof isWorkDone>[0][number] & {
  assignment: { classId: string; lessonId: string | null };
};

/** Lessons finished this year in classes they aren't in anymore. */
function listDoneBefore({
  here,
  places,
  tried,
  yearId,
}: {
  here: ReadonlySet<string>;
  places: readonly { classId: string; schoolClass: { yearId: string } }[];
  /** Every try, by what it's of. */
  tried: readonly (readonly Tried[])[];
  yearId: string;
}): string[] {
  const left = new Set(
    places.flatMap(({ classId, schoolClass }) =>
      schoolClass.yearId === yearId && !here.has(classId) ? [classId] : [],
    ),
  );

  return tried.flatMap((tries) => {
    const { classId = "", lessonId = null } = tries[0]?.assignment ?? {};
    return lessonId && left.has(classId) && isWorkDone(tries) ? [lessonId] : [];
  });
}

/**
 * Everything a student was given this year and where they are with it. Today, their subjects and what they
 * missed are all this one read, looked at three ways.
 */
export const listMyWork = defineSchoolList({
  area: "learning",
  audiences: ["student"],
  complete: async (mine) => ({
    ...mine,
    subjects: await findCourseIds(await nameCourses(mine.subjects)),
  }),
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listMyWork",
  output: myWorkSchema,
  run: async ({ now, personIds, reach, schools }) => {
    const [school] = schools;
    const timeZone = school?.timeZone ?? "UTC";
    const today = getSchoolDay({ now, timeZone });

    const open = await reach.enrollments.findMany({
      where: { AND: [openOn({ now, schools })], personId: { in: [...personIds] } },
      with: { schoolClass: { with: { year: true } } },
    });

    const enrollments = keepYearNow(open, today);

    // The classes they left too, whose days with them in it stay theirs.
    const places = await reach.enrollments.findMany({
      columns: { classId: true, endsOn: true, startsOn: true },
      where: { personId: { in: [...personIds] } },
      with: { schoolClass: { columns: { yearId: true } } },
    });

    const [main] = enrollments.toSorted(
      (a, b) => Number(b.kind === "main") - Number(a.kind === "main"),
    );

    if (!main) {
      return { ...NOTHING, now: now.toISOString(), today: toIsoDay(today) };
    }

    // Without our lessons a student has the days of their tests here, and their marks on their own page.
    const isWithLessons = schools.some(({ plan }) => hasLessons(plan));
    const rules = yearRulesSchema.parse(main.schoolClass.year.rules);
    const since = new Date(today.getTime() - CATCH_UP_DAYS * MS_PER_DAY);

    const subjects = await reach.classSubjects.findMany({ orderBy: { id: "asc" } });

    const sessions = await reach.classSessions.findMany({
      columns: { board: false, note: false, ownPlan: false, review: false },
      where: {
        OR: [
          { openUntil: { gt: now } },
          { OR: [{ taughtItemIds: { ne: [] } }, { day: { gte: since } }], state: "taught" },
        ],
      },
      with: { classSubject: { columns: { classId: true, subjectKey: true } } },
    });

    const assignments = await reach.assignments.findMany({
      columns: { content: false },
      orderBy: { createdAt: "asc" },
      // A test the teacher is still making is nobody's yet, not even by its title, nor is a check of early writing.
      where: { ...(!isWithLessons && { kind: "test" }), NOT: hiddenAssignments() },
    });

    const works = await reach.works.findMany({
      columns: {
        assignmentId: true,
        decision: true,
        endsAt: true,
        place: true,
        reply: true,
        sentAt: true,
        startedAt: true,
        state: true,
        try: true,
      },
      with: { assignment: { columns: { classId: true, lessonId: true } } },
    });

    const away = await reach.attendanceMarks.findMany({
      columns: {},
      where: { meaning: { in: [...AWAY_MEANINGS] }, roll: { day: { gte: since } } },
      with: { roll: { columns: { day: true } } },
    });

    const wasIn = ({ classSubject, day }: (typeof sessions)[number]) =>
      places.some((place) => place.classId === classSubject.classId && isOpenOnDay(place, day));

    const gradeOf = new Map(enrollments.map(({ classId, gradeKey }) => [classId, gradeKey]));
    const grades = rules.stages.flatMap((stage) => stage.grades);
    const triesOf = Map.groupBy(works, ({ assignmentId }) => assignmentId);

    return {
      awayOn: [...new Set(away.map(({ roll }) => toIsoDay(roll.day)))].toSorted(),
      classId: main.classId,
      doneBefore: listDoneBefore({
        here: new Set(gradeOf.keys()),
        places,
        tried: [...triesOf.values()],
        yearId: main.schoolClass.yearId,
      }),
      events: listEvents({ calendar: buildCalendar({ grade: main.gradeKey, rules }), today }),
      isYearOpen: main.schoolClass.year.state === "open",
      languages: rules.languages,
      now: now.toISOString(),
      subjects: orderSubjects(subjects, rules).map((subject) => {
        const { classId, id, mayGoAhead, subjectKey } = subject;
        const gradeKey = gradeOf.get(classId) ?? "";
        const own = sessions.filter(({ classSubjectId }) => classSubjectId === id);

        // The same subject in the class they came from.
        const before = sessions.filter(
          ({ classSubject }) =>
            classSubject.subjectKey === subjectKey && !gradeOf.has(classSubject.classId),
        );

        return {
          ...(isWithLessons ? findFollowedCourse({ gradeKey, rules, subject }) : NO_COURSE),
          age: grades.find(({ key }) => key === gradeKey)?.age ?? null,
          id,
          isOpen: own.some(({ openUntil }) => openUntil !== null && openUntil > now),
          key: subjectKey,
          language: isWithLessons ? findOwnLanguage({ gradeKey, subject }) : null,
          mayGoAhead: isWithLessons && mayGoAhead,
          name: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
          // Another grade of the same class was taught something else.
          taught: [...own, ...before].flatMap((session) =>
            session.state === "taught" &&
            (session.gradeKey === null || session.gradeKey === gradeKey)
              ? [
                  {
                    day: toIsoDay(session.day),
                    // What leads to our lessons.
                    itemIds: isWithLessons ? session.taughtItemIds : [],
                    // A day before they came isn't one they missed here.
                    photos: wasIn(session)
                      ? session.photoUrls.map((url) => getWorkFileName(url))
                      : [],
                    sessionId: session.id,
                    topicIds: wasIn(session) ? session.itemIds : [],
                  },
                ]
              : [],
          ),
        };
      }),
      today: toIsoDay(today),
      work: assignments.map((row) => {
        const tries = triesOf.get(row.id) ?? [];
        const latest = findLatestTry(tries);
        const replied = tries.filter((one) => hasReply(one));
        const isTest = row.kind === "test";
        const testRules = isTest ? readTestRules(row.rules) : null;

        // Its questions may be written long before its day, so when that was says nothing of a test.
        const givenAt = row.opensAt ?? (isTest ? null : row.createdAt);

        // Words about a test are read with its results.
        const seesReply = !isTest || (row.resultsAt !== null && row.resultsAt <= now);

        return {
          classSubjectId: row.classSubjectId,
          dueAt: row.dueAt?.toISOString() ?? null,
          dueOn: row.dueAt && toSchoolDay(row.dueAt, timeZone),
          givenAt: row.createdAt.toISOString(),
          givenOn: givenAt && toSchoolDay(givenAt, timeZone),
          id: row.id,
          // A test goes on with its latest try, whatever the one before got.
          isDone:
            row.kind === "test"
              ? latest !== null && isTryOver({ closesAt: row.dueAt, now, work: latest })
              : isWorkDone(tries),
          isForClass: isForWholeClass(row),
          isGiven: row.givenById !== null,
          isOpen: testRules
            ? testRules.way === "screens" &&
              findOwnTestState({ now, rules: testRules, test: row, works: tries }) === "open"
            : true,
          isStarted: latest?.state === "started",
          kind: row.kind,
          lessonId: row.lessonId,
          opensOn: findOpensOn(row, timeZone),
          repliedAt: (seesReply && findLatestTry(replied)?.sentAt?.toISOString()) || null,
          title: row.title,
        };
      }),
    };
  },
});

function hiddenAssignments(): Filter<"assignments"> {
  return {
    OR: [{ kind: { in: ["test", "writing"] } }, { kind: "lesson", lessonId: { isNull: true } }],
    givenById: { isNull: true },
  };
}
