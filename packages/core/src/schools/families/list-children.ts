import "server-only";
import { type Enrollment } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, openOn } from "../access/school-day";
import { toDay } from "../day/day-date";
import { getFullName, getInitials } from "../day/shown-name";
import { answerChoiceSchema } from "../messages/answer-choice";
import { composeMessage } from "../messages/compose-message";
import { readAsks, readTranslations, showsMarks } from "../messages/message-asks";
import { pickLanguage } from "../messages/read-message";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { nameLessons } from "../work/name-lessons";

/** How far ahead a family plans: a test on Thursday, no school on Monday. */
const AHEAD_DAYS = 7;
/** A question nobody answered in a month isn't waiting anymore. */
const ASKED_DAYS = 30;
const MOST_COMING = 4;

const comingSchema = z.object({
  day: z.iso.date(),
  /** `closed` is a day without classes. */
  kind: z.enum(["closed", "test", "work"]),
  lessonId: z.string().nullable(),
  name: localizedSchema.nullable(),
  title: z.string().nullable(),
});

const childSchema = z.object({
  className: z.string().nullable(),
  coming: z.array(comingSchema),
  id: z.string(),
  initials: z.string(),
  languages: z.array(z.string()),
  name: z.string(),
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

type Mark = { meaning: string } | undefined;

function readToday(rolls: readonly { mark: Mark; takenAt: Date }[]) {
  const [last] = rolls.toSorted((a, b) => b.takenAt.getTime() - a.takenAt.getTime());

  if (!last) {
    return { at: null, state: "unknown" as const };
  }

  const isAway = last.mark?.meaning === "excused" || last.mark?.meaning === "unexcused";
  const at = last.takenAt.toISOString();

  if (isAway) {
    return { at, state: "away" as const };
  }

  return { at, state: last.mark?.meaning === "late" ? ("late" as const) : ("here" as const) };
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

    const current = newest.find((place) => {
      const day = dayOf(place);
      return place.startsOn <= day && (!place.endsOn || place.endsOn >= day);
    });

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
  name: "listChildren",
  output: z.array(childSchema),
  run: async ({ now, reach, schools }) => {
    const enrollments = await reach.enrollment.findMany({
      include: { person: true, schoolClass: { include: { year: true } } },
      orderBy: [{ person: { birthDate: "asc" } }, { person: { givenName: "asc" } }],
      where: { AND: openOn({ now, schools }), kind: "main" },
    });

    const until = new Date(now.getTime() + AHEAD_DAYS * MS_PER_DAY);

    const given = await reach.assignment.findMany({
      orderBy: { dueAt: "asc" },
      select: {
        classId: true,
        dueAt: true,
        enrollmentIds: true,
        kind: true,
        lessonId: true,
        title: true,
      },
      where: { dueAt: { gte: now, lte: until }, givenById: { not: null } },
    });

    const children: FamilyChild[] = [];

    const zoneOf = new Map(schools.map((school) => [school.id, school.timeZone]));

    const places = keepOnePlace(enrollments, ({ schoolId }) =>
      getSchoolDay({ now, timeZone: zoneOf.get(schoolId) ?? "UTC" }),
    );

    for (const { classId, gradeKey, id, person, schoolClass, schoolId } of places) {
      const school = schools.find((one) => one.id === schoolId);

      if (school) {
        const rules = yearRulesSchema.parse(schoolClass.year.rules);
        const date = getSchoolDay({ now, timeZone: school.timeZone });
        const today = toDay(date);
        const last = toDay(new Date(date.getTime() + AHEAD_DAYS * MS_PER_DAY));

        // The rolls themselves name a whole class, so a family's child is read by their own marks.
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        const rolls = await reach.attendanceRoll.findMany({
          select: {
            marks: { select: { meaning: true }, where: { enrollmentId: id } },
            takenAt: true,
          },
          where: { classId, day: date, expected: { has: id } },
        });

        const calendar = buildCalendar({ grade: gradeKey, rules });
        const ahead = calendar.filter((one) => one.date > today && one.date <= last);
        // Before the first day and after the last one the calendar has no day at all.
        const isOff = !calendar.some((one) => one.date === today && hasClasses(one));

        const closed = ahead
          .filter((one) => !hasClasses(one) && (one.holiday ?? one.title))
          .map((one) => ({
            day: one.date,
            kind: "closed" as const,
            lessonId: null,
            name: one.holiday,
            title: one.title,
          }));

        const work = given
          .filter(
            (one) =>
              one.classId === classId &&
              (one.enrollmentIds.length === 0 || one.enrollmentIds.includes(id)),
          )
          .map(({ dueAt, kind, lessonId, title }) => ({
            day: toDay(getSchoolDay({ now: dueAt ?? now, timeZone: school.timeZone })),
            kind: kind === "test" ? ("test" as const) : ("work" as const),
            lessonId,
            name: null,
            title,
          }));

        children.push({
          className: schoolClass.name,
          coming: [...closed, ...work]
            .toSorted((a, b) => a.day.localeCompare(b.day))
            .slice(0, MOST_COMING),
          id: person.id,
          initials: getInitials(person),
          languages: rules.languages,
          name: person.calledName ?? person.givenName,
          schoolId,
          today: {
            day: today,
            ...(isOff && rolls.length === 0
              ? { at: null, state: "noClasses" as const }
              : readToday(rolls.map(({ marks, takenAt }) => ({ mark: marks[0], takenAt })))),
          },
        });
      }
    }

    return children;
  },
});

const questionSchema = z.object({
  choices: z.array(answerChoiceSchema),
  deliveryId: z.string(),
  kind: z.string(),
  language: z.string(),
  schoolId: z.string(),
  title: z.string(),
  words: z.string(),
});
export type FamilyQuestion = z.output<typeof questionSchema>;

/** What waits for this family's answer, in every school, the one about a missing child first. */
export const listQuestions = defineSchoolList({
  area: "messages",
  audiences: ["family"],
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listQuestions",
  output: z.array(questionSchema),
  run: async ({ now, personIds, reach, schools }) => {
    const rows = await reach.messageDelivery.findMany({
      include: {
        message: { include: { absence: { select: { state: true } }, sender: true } },
        person: { include: { contacts: { select: { language: true } } } },
      },
      orderBy: { createdAt: "desc" },
      where: {
        answeredAt: null,
        createdAt: { gte: new Date(now.getTime() - ASKED_DAYS * MS_PER_DAY) },
        message: { fromFamily: false },
        personId: { in: [...personIds] },
      },
    });

    const children = await reach.schoolPerson.findMany({
      where: { id: { in: rows.flatMap(({ childIds }) => childIds) } },
    });

    const names = new Map(
      children.map(({ calledName, givenName, id }) => [id, calledName ?? givenName]),
    );

    const waiting = rows.flatMap(({ childIds, id, message, person, schoolId }) => {
      const asks = readAsks(message.asks);
      const school = schools.find((one) => one.id === schoolId);

      const isAsked =
        asks !== null &&
        asks.kind !== "arrived" &&
        asks.kind !== "readingAloud" &&
        !showsMarks(asks) &&
        (message.absence === null || message.absence.state === "asked");

      if (!isAsked || !school) {
        return [];
      }

      const { choices, language, title, words } = composeMessage({
        asks,
        children: childIds.flatMap((childId) => names.get(childId) ?? []),
        language: pickLanguage({ contacts: person.contacts, person, school }),
        original: { language: message.language, words: message.words },
        teacher: message.sender ? getFullName(message.sender) : "",
        translations: readTranslations(message.translations),
      });

      return [
        { choices, deliveryId: id, kind: asks.kind, language, schoolId, title, words } as const,
      ];
    });

    return waiting.toSorted((a, b) => Number(b.kind === "absence") - Number(a.kind === "absence"));
  },
});
