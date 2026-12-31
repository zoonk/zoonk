import "server-only";
import { type Enrollment } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { readSaidAway, saidAwaySchema } from "../absences/said-away";
import { WITH_MESSAGES, isStillNews } from "../absences/who-heard";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, isOpenOnDay, openOn } from "../access/school-day";
import { readLooks } from "../attendance/read-seen";
import { getFullName, getInitials, mapFirstNames } from "../day/shown-name";
import { answerChoiceSchema } from "../messages/answer-choice";
import { composeMessage } from "../messages/compose-message";
import { getFamilyWords } from "../messages/family-words/family-words";
import { asksBack, readAsks, readTranslations } from "../messages/message-asks";
import { getPastDay, pickLanguage } from "../messages/read-message";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { yearRulesSchema } from "../places/year-schema";
import { findOpensOn } from "../tests/opens-on";
import { toSchoolDay } from "../work/given-rows";
import { nameLessons } from "../work/name-lessons";
import { comingSchema, listSchoolDays } from "./school-days";

/** How far ahead a family plans: a test on Thursday, no school on Monday. */
const AHEAD_DAYS = 7;
/** A question nobody answered in a month isn't waiting anymore. */
const ASKED_DAYS = 30;
const MOST_COMING = 4;

const childSchema = z.object({
  className: z.string().nullable(),
  coming: z.array(comingSchema),
  id: z.string(),
  initials: z.string(),
  languages: z.array(z.string()),
  name: z.string(),
  /** Today, or the first day after it with classes. Null once their school year has none left. */
  nextClassDay: z.iso.date().nullable(),
  saidAway: saidAwaySchema,
  schoolId: z.string(),
  /**
   * Whether they're at school today, from what the class said. `unknown` until somebody took attendance, or
   * where the school keeps it elsewhere.
   */
  today: z.object({
    at: z.iso.datetime().nullable(),
    day: z.iso.date(),
    state: z.enum(["away", "here", "late", "noClasses", "unknown"]),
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

        children.push({
          className: schoolClass.name,
          coming: [...listSchoolDays({ calendar, last, today }), ...work]
            .toSorted((a, b) => comesOn(a, today).localeCompare(comesOn(b, today)))
            .slice(0, MOST_COMING),
          id: person.id,
          initials: getInitials(person),
          languages: rules.languages,
          name: person.calledName ?? person.givenName,
          nextClassDay: calendar.find((one) => one.date >= today && hasClasses(one))?.date ?? null,
          saidAway: readSaidAway({ days: saidAway, isCounted: seen.state === "away", today }),
          schoolId,
          today: { day: today, ...seen },
        });
      }
    }

    return children;
  },
});

const questionSchema = z.object({
  /** The button to its own page, in their language. */
  answer: z.string(),
  choices: z.array(answerChoiceSchema),
  deliveryId: z.string(),
  kind: z.string(),
  language: z.string(),
  schoolId: z.string(),
  title: z.string(),
  words: z.string(),
});
export type FamilyQuestion = z.output<typeof questionSchema>;

/** What waits for this family's answer, in every school, the one about a child missing today first. */
export const listQuestions = defineSchoolList({
  area: "messages",
  audiences: ["family"],
  from: () => "everySchool",
  input: z.strictObject({}),
  isOnPhone: true,
  name: "listQuestions",
  output: z.array(questionSchema),
  run: async ({ now, personIds, reach, schools }) => {
    const rows = await reach.messageDeliveries.findMany({
      orderBy: { createdAt: "desc" },
      where: {
        answeredAt: { isNull: true },
        createdAt: { gte: new Date(now.getTime() - ASKED_DAYS * MS_PER_DAY) },
        message: { fromFamily: false },
        personId: { in: [...personIds] },
      },
      with: {
        message: { with: { absence: WITH_MESSAGES, sender: true } },
        person: { with: { contacts: { columns: { language: true } } } },
      },
    });

    const children = await reach.schoolPeople.findMany({
      where: { id: { in: rows.flatMap(({ childIds }) => childIds) } },
    });

    const names = mapFirstNames(children);

    // A teacher who asked twice about one child wants one meeting, so the last time is the one that waits.
    const once = new Map(
      rows.toReversed().map((row) => {
        const asks = readAsks(row.message.asks);
        const isMeeting = asks?.kind === "meeting";

        return [
          isMeeting ? `${row.message.aboutId}:${asks.teacherId}:${row.personId}` : row.id,
          row,
        ];
      }),
    );

    const asked = [...once.values()].toSorted(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );

    const waiting = asked.flatMap((copy) => {
      const { childIds, id, message, person, schoolId } = copy;
      const { absence } = message;
      const asks = readAsks(message.asks);
      const school = schools.find((one) => one.id === schoolId);

      const isAsked = asksBack(asks) && (absence === null || isStillNews({ absence, asks, copy }));

      if (!isAsked || !school) {
        return [];
      }

      const past = getPastDay({ absence, now, timeZone: school.timeZone });

      const { choices, language, title, words } = composeMessage({
        asks,
        children: childIds.flatMap((childId) => names.get(childId) ?? []),
        language: pickLanguage({ contacts: person.contacts, person, school }),
        original: { language: message.language, words: message.words },
        past,
        teacher: message.sender ? getFullName(message.sender) : "",
        translations: readTranslations(message.translations),
      });

      return [
        {
          answer: getFamilyWords(language).answer,
          choices,
          deliveryId: id,
          isFirst: asks.kind === "absence" && past === null,
          kind: asks.kind,
          language,
          schoolId,
          title,
          words,
        },
      ];
    });

    return waiting.toSorted((a, b) => Number(b.isFirst) - Number(a.isFirst));
  },
});
