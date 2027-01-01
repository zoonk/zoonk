import "server-only";
import { type Enrollment } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { readSaidAway, saidAwaySchema } from "../absences/said-away";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, isOpenOnDay, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readLooks } from "../attendance/read-seen";
import { listRollSlots } from "../attendance/roll-slots";
import { getRollStart } from "../attendance/roll-start";
import { takesAttendance } from "../attendance/takes-attendance";
import { listMeetings } from "../day/class-meets";
import { getMainGrade } from "../day/read-class";
import { toInstant } from "../day/school-time";
import { getFullName, getInitials } from "../day/shown-name";
import { afterQuietHours } from "../messages/quiet-hours";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { findOpensOn } from "../tests/opens-on";
import { toSchoolDay } from "../work/given-rows";
import { nameLessons } from "../work/name-lessons";
import { comingSchema, listSchoolDays } from "./school-days";

/** How far ahead a family plans: a test on Thursday, no school on Monday. */
const AHEAD_DAYS = 7;
const MOST_COMING = 4;

/** Enough to say a cold: the days with classes a family picks from. */
const CLASS_DAYS = 5;

const childSchema = z.object({
  /** The next days with classes they may still be away on: today's first, until they're at school or it's over. */
  classDays: z.array(z.iso.date()),
  className: z.string().nullable(),
  coming: z.array(comingSchema),
  /** What their initials come from everywhere else. */
  fullName: z.string(),
  id: z.string(),
  initials: z.string(),
  languages: z.array(z.string()),
  name: z.string(),
  /** Today, or the first day after it with classes. Null once their school year has none left. */
  nextClassDay: z.iso.date().nullable(),
  saidAway: saidAwaySchema,
  schoolId: z.string(),
  /**
   * Whether they're at school today, from what the class said. `notTaken` once their class began and nobody took
   * attendance, and `unknown` before that, where the school keeps it elsewhere, and on a day their family said they
   * won't be there for its start.
   */
  today: z.object({
    at: z.iso.datetime().nullable(),
    day: z.iso.date(),
    /** Their classes have ended for the day, so what a class said is no longer about now. */
    isOver: z.boolean(),
    state: z.enum(["away", "here", "late", "noClasses", "notTaken", "unknown"]),
  }),
});
export type FamilyChild = z.output<typeof childSchema>;

/** Where it goes among what's coming: the day it opens, and once it's open the day it ends. */
function comesOn({ day, opensOn }: z.output<typeof comingSchema>, today: string): string {
  return opensOn && opensOn > today ? opensOn : day;
}

type Said = Parameters<typeof readLooks>[0][number];

function readToday(said: readonly Said[]) {
  const { isHere, last } = readLooks(said);

  if (!last) {
    return { at: null, state: "unknown" as const };
  }

  const at = last.takenAt.toISOString();

  if (!isHere) {
    return { at, state: "away" as const };
  }

  return { at, state: last.meaning === "late" ? ("late" as const) : ("here" as const) };
}

/** Whether the last class of the day ended, or the school went quiet where nobody wrote the hours. */
function isDayOver({
  calendar,
  meets,
  now,
  rules,
  school: { settings, timeZone },
  today,
}: {
  calendar: ReturnType<typeof buildCalendar>;
  meets: readonly unknown[];
  now: Date;
  rules: YearRules;
  school: SchoolFacts;
  today: string;
}): boolean {
  const ends = meets
    .flatMap((one) => listMeetings({ calendar, date: today, meets: one, rules }))
    .flatMap((meeting) => meeting.ends ?? []);

  const last = ends.toSorted().at(-1);

  return last
    ? toInstant({ day: today, time: last, timeZone }) <= now
    : afterQuietHours({ now, quiet: settings.quietHours, timeZone }) > now;
}

/** Whether the day of a class began, by the first time it takes attendance. */
function hasBegun({
  calendar,
  gradeKeys,
  now,
  rules,
  subjects,
  timeZone,
  today,
}: {
  calendar: ReturnType<typeof buildCalendar>;
  gradeKeys: readonly string[];
  now: Date;
  rules: YearRules;
  subjects: Parameters<typeof listRollSlots>[0]["subjects"];
  timeZone: string;
  today: string;
}): boolean {
  const grade = getMainGrade({ gradeKeys });
  const [slot] = listRollSlots({ calendar, date: today, grade, rules, subjects });

  return (
    slot !== undefined &&
    toInstant({
      day: today,
      time: getRollStart({ calendar, day: today, rules, slot, subjects }),
      timeZone,
    }) <= now
  );
}

type Place = Pick<Enrollment, "endsOn" | "personId" | "startsOn">;

/**
 * Each child once: two years are open from when an office opens the next one until it closes the last. It's the
 * class they're in, or, on holidays between the two, the one they're going to.
 */
function keepOnePlace<One extends Place>(
  places: readonly One[],
  dayOf: (place: One) => Date,
): One[] {
  return [...Map.groupBy(places, ({ personId }) => personId).values()].flatMap((theirs) => {
    const newest = theirs.toSorted((a, b) => b.startsOn.getTime() - a.startsOn.getTime());

    const current = newest.find((place) => isOpenOnDay(place, dayOf(place)));

    return current ?? newest[0] ?? [];
  });
}

/**
 * All of a family's children, from every school they go to, each with today and what's coming. Nobody picks a
 * school first.
 */
export const listChildren = defineSchoolList({
  area: "people",
  audiences: ["family"],
  complete: async (children) => {
    const named = await nameLessons(children.flatMap(({ coming }) => coming));
    const inOrder = named.values();

    return children.map((child) => ({
      ...child,
      coming: child.coming.map((one) => inOrder.next().value ?? one),
    }));
  },
  from: () => "everySchool",
  input: z.strictObject({}),
  isOnPhone: true,
  name: "listChildren",
  output: z.array(childSchema),
  run: async ({ now, reach, schools }) => {
    const places = await reach.enrollments.findMany({
      orderBy: { person: { birthDate: "asc", givenName: "asc" } },
      where: openOn({ now, schools }),
      with: { person: true, schoolClass: { with: { year: true } } },
    });

    const enrollments = places.filter(({ kind }) => kind === "main");

    const taught = await reach.classSubjects.findMany({
      columns: { classId: true, id: true, meets: true, subjectKey: true },
      where: { classId: { in: places.map(({ classId }) => classId) } },
    });

    const until = new Date(now.getTime() + AHEAD_DAYS * MS_PER_DAY);

    const given = await reach.assignments.findMany({
      columns: {
        classId: true,
        dueAt: true,
        enrollmentIds: true,
        gradeKey: true,
        kind: true,
        lessonId: true,
        opensAt: true,
        rules: true,
        title: true,
      },
      orderBy: { dueAt: "asc" },
      // A test may open this week and close in another.
      where: {
        OR: [{ dueAt: { lte: until } }, { opensAt: { lte: until } }],
        dueAt: { gte: now },
        givenById: { isNotNull: true },
      },
    });

    const children: FamilyChild[] = [];

    const zoneOf = new Map(schools.map((school) => [school.id, school.timeZone]));

    const mains = keepOnePlace(enrollments, ({ schoolId }) =>
      getSchoolDay({ now, timeZone: zoneOf.get(schoolId) ?? "UTC" }),
    );

    for (const { classId, gradeKey, id, person, schoolClass, schoolId } of mains) {
      const school = schools.find((one) => one.id === schoolId);

      if (school) {
        const rules = yearRulesSchema.parse(schoolClass.year.rules);
        const date = getSchoolDay({ now, timeZone: school.timeZone });
        const today = toIsoDay(date);
        const last = toIsoDay(new Date(date.getTime() + AHEAD_DAYS * MS_PER_DAY));

        const own = places.filter(({ personId }) => personId === person.id);
        const ids = own.map((place) => place.id);

        // The rolls themselves name a whole class, so a family's child is read by their own marks.
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        const rolls = await reach.attendanceRolls.findMany({
          columns: { slot: true, takenAt: true },
          where: {
            classId: { in: own.map((place) => place.classId) },
            day: { eq: date },
            expected: { arrayOverlaps: ids },
          },
          with: { marks: { columns: { meaning: true }, where: { enrollmentId: { in: ids } } } },
        });

        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        const saidAway = await reach.absences.findMany({
          columns: { day: true, story: true },
          orderBy: { day: "asc" },
          where: {
            day: { gte: date },
            personId: person.mergedIntoId ?? person.id,
            state: "announced",
          },
        });

        const calendar = buildCalendar({ grade: gradeKey, rules });
        // Before the first day and after the last one the calendar has no day at all.
        const isOff = !calendar.some((one) => one.date === today && hasClasses(one));

        const work = given
          .filter(
            (one) =>
              one.classId === classId &&
              (one.gradeKey === null || one.gradeKey === gradeKey) &&
              (one.enrollmentIds.length === 0 || one.enrollmentIds.includes(id)),
          )
          .map(({ dueAt, kind, lessonId, opensAt, rules: asked, title }) => ({
            day: toSchoolDay(dueAt ?? now, school.timeZone),
            kind: kind === "test" ? ("test" as const) : ("work" as const),
            lessonId,
            name: null,
            opensOn: findOpensOn({ kind, opensAt, rules: asked }, school.timeZone),
            picture: null,
            title,
          }));

        const seen =
          isOff && rolls.length === 0
            ? { at: null, state: "noClasses" as const }
            : readToday(
                rolls.map(({ marks, slot, takenAt }) => ({
                  meaning: marks[0]?.meaning ?? "present",
                  slot,
                  takenAt,
                })),
              );

        const isOver = isDayOver({
          calendar,
          meets: taught
            .filter((subject) => own.some((place) => place.classId === subject.classId))
            .map(({ meets }) => meets),
          now,
          rules,
          school,
          today,
        });

        // Their family knows why, and over at night it's no longer about now.
        const isWaitedFor =
          !isOver &&
          rolls.length === 0 &&
          takesAttendance(school) &&
          saidAway.every(({ day }) => toIsoDay(day) !== today) &&
          hasBegun({
            calendar,
            gradeKeys: schoolClass.gradeKeys,
            now,
            rules,
            subjects: taught.filter((subject) => subject.classId === classId),
            timeZone: school.timeZone,
            today,
          });

        const nextDays = calendar.flatMap((one) =>
          one.date >= today && hasClasses(one) ? [one.date] : [],
        );

        const isTodaySettled = isOver || seen.state === "here" || seen.state === "late";

        children.push({
          classDays: nextDays
            .filter((day) => day !== today || !isTodaySettled)
            .slice(0, CLASS_DAYS),
          className: schoolClass.name,
          coming: [...listSchoolDays({ calendar, last, today }), ...work]
            .toSorted((a, b) => comesOn(a, today).localeCompare(comesOn(b, today)))
            .slice(0, MOST_COMING),
          fullName: getFullName(person),
          id: person.id,
          initials: getInitials(person),
          languages: rules.languages,
          name: person.calledName ?? person.givenName,
          nextClassDay: nextDays[0] ?? null,
          saidAway: readSaidAway({ days: saidAway, isCounted: seen.state === "away", today }),
          schoolId,
          today: {
            day: today,
            isOver,
            ...seen,
            state: seen.state === "unknown" && isWaitedFor ? "notTaken" : seen.state,
          },
        });
      }
    }

    return children;
  },
});
