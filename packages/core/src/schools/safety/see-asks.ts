import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { unseal } from "../access/seal";
import { getFullName, getInitials } from "../day/shown-name";
import { listNoteKinds } from "../notes/note-kinds";
import { openWords } from "../work/own-words";
import { ASKED, HURT, WHY, WROTE } from "./ask-reasons";
import { listHelpers } from "./helpers";
import { findGoing, openAsks, seenNotesSchema, whoKnows } from "./open-asks";
import { readTold } from "./plan-telling";

const inSchool = z.strictObject({ schoolId: uuidSchema() });
/** `Concern.seen` of something a student wrote: what a model thought someone should read. */
const seenWordsSchema = z.array(
  z.union([z.object({ answerId: z.string() }), z.object({ workId: z.string() })]),
);

/** How many students wait for this person, for a card that names nobody. */
export const countAsks = defineSchoolRead({
  area: "asks",
  input: inSchool,
  name: "countAsks",
  namesNobody: true,
  output: z.object({ waiting: z.int() }),
  run: async ({ actor, db, now, school }) => {
    const helpers = await listHelpers({ db, now, school });
    const { settings } = school;

    const open = await openAsks(db);

    const waiting = open.filter((concern) =>
      whoKnows({ concern, helpers, now, settings }).some(
        ({ personId }) => personId === actor.personId,
      ),
    );

    return { waiting: waiting.length };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const askSchema = z.object({
  askedAt: z.iso.datetime(),
  className: z.string().nullable(),
  /** Whoever said they're going. */
  going: z.object({ isMe: z.boolean(), name: z.string() }).nullable(),
  id: z.string(),
  initials: z.string(),
  name: z.string(),
  /** What an adult wrote down, when that's why. */
  notes: z.array(
    z.object({
      id: z.string(),
      kind: z.object({ key: z.string(), name: z.string().nullable() }),
      words: z.string().nullable(),
      writtenBy: z.string().nullable(),
    }),
  ),
  personId: z.string(),
  why: z.enum(WHY),
  /** What they wrote, when that's why. */
  words: z.array(z.string()),
});

export type SeenAsk = z.output<typeof askSchema>;

async function readWrittenWords(db: SchoolsDb, seen: unknown): Promise<string[]> {
  const written = seenWordsSchema.parse(seen);
  const answerIds = written.flatMap((one) => ("answerId" in one ? one.answerId : []));
  const workIds = written.flatMap((one) => ("workId" in one ? one.workId : []));
  const answers = await db.workAnswer.findMany({ where: { id: { in: answerIds } } });
  const works = await db.work.findMany({ where: { id: { in: workIds } } });

  return [...answers, ...works].flatMap(({ words }) =>
    words ? openWords(words).filter(Boolean) : [],
  );
}

async function readSeriousNotes({
  db,
  school,
  seen,
}: {
  db: SchoolsDb;
  school: Pick<SchoolFacts, "settings">;
  seen: unknown;
}): Promise<SeenAsk["notes"]> {
  const ids = seenNotesSchema.parse(seen).map(({ noteId }) => noteId);

  const notes = await db.personNote.findMany({
    orderBy: { createdAt: "asc" },
    where: { id: { in: ids } },
  });

  const writers = await db.schoolPerson.findMany({
    where: { id: { in: notes.flatMap(({ writtenById }) => writtenById ?? []) } },
  });

  const kinds = listNoteKinds(school.settings);

  return notes.map(({ id, kind: key, words, writtenById }) => {
    const writer = writers.find((one) => one.id === writtenById);

    return {
      id,
      kind: { key, name: kinds.find((one) => one.key === key)?.name ?? null },
      words: words && unseal(words),
      writtenBy: writer ? getFullName(writer) : null,
    };
  });
}

/** Who asked. Opened with a press, and each opening is written down for the people the school named. */
export const seeAsks = defineSchoolRead({
  area: "asks",
  input: inSchool,
  name: "seeAsks",
  output: z.object({ asks: z.array(askSchema) }),
  run: async ({ actor, db, now, school }) => {
    const helpers = await listHelpers({ db, now, school });
    const concerns = await openAsks(db);

    const people = await db.schoolPerson.findMany({
      include: {
        enrollments: {
          include: { schoolClass: { select: { name: true } } },
          where: { AND: openOn({ now, schools: [school] }), kind: "main" },
        },
      },
      where: { id: { in: concerns.map(({ personId }) => personId) } },
    });

    const asks: SeenAsk[] = [];

    for (const { createdAt, id, personId, seen, told, why } of concerns) {
      const person = people.find((one) => one.id === personId);
      const going = findGoing(readTold(told));

      if (person) {
        asks.push({
          askedAt: createdAt.toISOString(),
          className: person.enrollments[0]?.schoolClass.name ?? null,
          going: going
            ? {
                isMe: going === actor.personId,
                name: helpers.find((one) => one.personId === going)?.shortName ?? "",
              }
            : null,
          id,
          initials: getInitials(person),
          name: getFullName(person),
          // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          notes: why === HURT ? await readSeriousNotes({ db, school, seen }) : [],
          personId,
          why: WHY.find((one) => one === why) ?? ASKED,
          // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          words: why === WROTE ? await readWrittenWords(db, seen) : [],
        });
      }
    }

    return { asks };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
