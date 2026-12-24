import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { inClassOn } from "../attendance/expected-students";
import { nameClassmates } from "../day/shown-name";
import { WORK_STATE_FIELDS, findWorkState } from "../work/given-rows";
import { readAnswer, readAsks } from "./message-asks";
import { pickLanguage } from "./read-message";
import { listFamilies } from "./write-message";

/** What was asked or given longer ago isn't what a message is about today. */
const RECENT_DAYS = 14;
const MOST_GROUPS = 4;
const TITLE = 60;

/** Who in this class today, with what each is called there. */
export async function readClassmates({
  classId,
  db,
  now,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}) {
  const day = getSchoolDay({ now, timeZone: school.timeZone });

  const enrollments = await db.enrollment.findMany({
    include: { person: true },
    orderBy: [{ number: "asc" }, { createdAt: "asc" }],
    where: inClassOn({ classId, day }),
  });

  const nameOf = nameClassmates(enrollments.map(({ person }) => person));

  return enrollments.map(({ id, person }) => ({
    enrollmentId: id,
    name: nameOf(person).short,
    personId: person.id,
  }));
}

type Classmate = Awaited<ReturnType<typeof readClassmates>>[number];

const groupSchema = z.object({
  id: z.string(),
  personIds: z.array(z.string()),
  /** What the group has in common, named by the screen: `title` is the work's or the message's own. */
  title: z.string().nullable(),
  why: z.enum(["away", "notHandedIn", "saidNothing"]),
});

/** A message of this class that asked something, and whose families haven't said yes to it. */
async function listSilent({
  classmates,
  db,
  since,
  senderId,
}: {
  classmates: readonly Classmate[];
  db: SchoolsDb;
  since: Date;
  senderId: string;
}): Promise<z.output<typeof groupSchema>[]> {
  const messages = await db.schoolMessage.findMany({
    include: { deliveries: true },
    orderBy: { createdAt: "desc" },
    take: MOST_GROUPS,
    where: { createdAt: { gte: since }, senderId, threadId: null },
  });

  return messages.flatMap((message) => {
    const asks = readAsks(message.asks);

    if (!asks || message.audience === null) {
      return [];
    }

    const asked = new Set(message.deliveries.flatMap(({ childIds }) => childIds));

    const said = new Set(
      message.deliveries.flatMap(({ answer, childIds }) => {
        const choice = readAnswer(answer)?.choice ?? null;
        return choice === null || choice === "no" ? [] : childIds;
      }),
    );

    return [
      {
        id: message.id,
        personIds: classmates
          .map(({ personId }) => personId)
          .filter((id) => asked.has(id) && !said.has(id)),
        title: message.words.slice(0, TITLE),
        why: "saidNothing" as const,
      },
    ];
  });
}

/** Work of the last days that some of the class never handed in. */
async function listNotHandedIn({
  classId,
  classmates,
  db,
  now,
  since,
}: {
  classId: string;
  classmates: readonly Classmate[];
  db: SchoolsDb;
  now: Date;
  since: Date;
}): Promise<z.output<typeof groupSchema>[]> {
  const given = await db.assignment.findMany({
    include: { works: { select: { ...WORK_STATE_FIELDS, enrollmentId: true, sheet: true } } },
    orderBy: { dueAt: "desc" },
    take: MOST_GROUPS,
    where: { classId, dueAt: { gte: since, lte: now }, givenById: { not: null } },
  });

  return given.map(({ enrollmentIds, id, title, works, ...asked }) => {
    const done = new Set(
      [...Map.groupBy(works, ({ enrollmentId }) => enrollmentId)].flatMap(
        ([enrollmentId, tries]) => {
          const state = findWorkState({ asked, now, tries });
          // A test with a page still to be read was handed in all the same.
          const isIn = state !== "started" || tries.some(({ sheet }) => sheet !== null);
          return isIn ? [enrollmentId] : [];
        },
      ),
    );

    return {
      id,
      personIds: classmates
        .filter(
          ({ enrollmentId }) =>
            (enrollmentIds.length === 0 || enrollmentIds.includes(enrollmentId)) &&
            !done.has(enrollmentId),
        )
        .map(({ personId }) => personId),
      title: title?.slice(0, TITLE) ?? null,
      why: "notHandedIn" as const,
    };
  });
}

const studentSchema = z.object({
  /** The languages their adults read. Empty when nobody hears about them. */
  languages: z.array(z.string()),
  name: z.string(),
  personId: z.string(),
});

/**
 * Whom a message to a class could be for, the fewest first, from what the class's own records say: who didn't
 * answer, who didn't hand something in, who isn't here. The whole class is one tap away and never the start.
 */
export const seeRecipients = defineSchoolRead({
  area: "messages",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeRecipients",
  output: z.object({
    className: z.string(),
    groups: z.array(groupSchema),
    schoolId: z.string(),
    students: z.array(studentSchema),
  }),
  run: async ({ actor, db, now, school }, { classId }) => {
    const { name } = await db.schoolClass.findUniqueOrThrow({ where: { id: classId } });
    const classmates = await readClassmates({ classId, db, now, school });
    const day = getSchoolDay({ now, timeZone: school.timeZone });
    const since = new Date(day.getTime() - RECENT_DAYS * MS_PER_DAY);

    const away = await db.attendanceMark.findMany({
      select: { enrollmentId: true },
      where: { meaning: { in: ["excused", "unexcused"] }, roll: { classId, day } },
    });

    const isAway = new Set(away.map(({ enrollmentId }) => enrollmentId));

    const groups = [
      ...(await listSilent({ classmates, db, senderId: actor.personId, since })),
      ...(await listNotHandedIn({ classId, classmates, db, now, since })),
      {
        id: "away",
        personIds: classmates
          .filter(({ enrollmentId }) => isAway.has(enrollmentId))
          .map(({ personId }) => personId),
        title: null,
        why: "away" as const,
      },
    ];

    const { recipients: families } = await listFamilies(
      db,
      classmates.map(({ personId }) => personId),
    );

    const adults = await db.schoolPerson.findMany({
      include: { contacts: { select: { language: true } } },
      where: { id: { in: families.map(({ personId }) => personId) } },
    });

    const languageOf = new Map(
      adults.map((person) => [
        person.id,
        pickLanguage({ contacts: person.contacts, person, school }),
      ]),
    );

    return {
      className: name,
      groups: groups
        .filter(({ personIds }) => personIds.length > 0 && personIds.length < classmates.length)
        .toSorted((a, b) => a.personIds.length - b.personIds.length)
        .slice(0, MOST_GROUPS),
      schoolId: school.id,
      students: classmates.map(({ name: called, personId }) => ({
        languages: [
          ...new Set(
            families
              .filter(({ childIds }) => childIds.includes(personId))
              .flatMap((family) => languageOf.get(family.personId) ?? []),
          ),
        ],
        name: called,
        personId,
      })),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
