import "server-only";
import { foundRow, jsonAt } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { AWAY_MEANINGS } from "../attendance/away";
import { listClassmates, readInClassNow } from "../attendance/expected-students";
import { getFullName } from "../day/shown-name";
import { type TestWay } from "../tests/test-rules";
import { WORK_STATE_FIELDS, findWorkState } from "../work/given-rows";
import { listReached } from "./list-reached";
import { readAnswer, readAsks } from "./message-asks";
import { pickLanguage } from "./read-message";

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
  const classmates = await listClassmates({
    db,
    school,
    where: await readInClassNow({ classId, db, now, school }),
  });

  return classmates.map(({ enrollmentId, name, personId }) => ({
    enrollmentId,
    fullName: name.full,
    name: name.short,
    personId,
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

/** A message of this class that asked something, and whose families haven't answered it. */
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
  const messages = await db.query.schoolMessages.findMany({
    limit: MOST_GROUPS,
    orderBy: { createdAt: "desc" },
    where: { createdAt: { gte: since }, senderId, threadId: { isNull: true } },
    with: { deliveries: true },
  });

  return messages.flatMap((message) => {
    const asks = readAsks(message.asks);

    if (!asks || message.audience === null) {
      return [];
    }

    const asked = new Set(message.deliveries.flatMap(({ childIds }) => childIds));

    const said = new Set(
      message.deliveries.flatMap(({ answer, childIds }) =>
        readAnswer(answer)?.choice ? childIds : [],
      ),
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
  const given = await db.query.assignments.findMany({
    limit: MOST_GROUPS,
    orderBy: { dueAt: "desc" },
    where: {
      // A pile of papers nobody read yet isn't a class that handed in nothing.
      OR: [
        { kind: { ne: "test" } },
        { RAW: (row) => jsonAt(row.rules, ["way"]).eq("screens" satisfies TestWay) },
      ],
      classId,
      dueAt: { gte: since, lte: now },
      givenById: { isNotNull: true },
    },
    with: {
      works: {
        ...WORK_STATE_FIELDS,
        columns: { ...WORK_STATE_FIELDS.columns, enrollmentId: true, sheet: true },
      },
    },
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
  /** Whom it gets to, by name. Empty when a message about them would reach nobody. */
  adults: z.array(z.string()),
  /** What their face takes its letters from. */
  fullName: z.string(),
  /** The languages those adults read. */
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
  isOnPhone: true,
  name: "seeRecipients",
  output: z.object({
    className: z.string(),
    groups: z.array(groupSchema),
    schoolId: z.string(),
    students: z.array(studentSchema),
  }),
  run: async ({ actor, db, now, school }, { classId }) => {
    const { name } = foundRow(await db.query.schoolClasses.findFirst({ where: { id: classId } }));
    const classmates = await readClassmates({ classId, db, now, school });
    const day = getSchoolDay({ now, timeZone: school.timeZone });
    const since = new Date(day.getTime() - RECENT_DAYS * MS_PER_DAY);

    const away = await db.query.attendanceMarks.findMany({
      columns: { enrollmentId: true },
      where: { meaning: { in: [...AWAY_MEANINGS] }, roll: { classId, day: { eq: day } } },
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

    const reached = await listReached(
      db,
      classmates.map(({ personId }) => personId),
    );

    return {
      className: name,
      groups: groups
        .filter(({ personIds }) => personIds.length > 0 && personIds.length < classmates.length)
        .toSorted((a, b) => a.personIds.length - b.personIds.length)
        .slice(0, MOST_GROUPS),
      schoolId: school.id,
      students: classmates.map(({ fullName, name: called, personId }) => {
        const adults = reached.get(personId) ?? [];

        return {
          adults: adults.map((adult) => getFullName(adult)),
          fullName,
          languages: [
            ...new Set(
              adults.map((person) => pickLanguage({ contacts: person.contacts, person, school })),
            ),
          ],
          name: called,
          personId,
        };
      }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
