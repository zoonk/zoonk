import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { unseal } from "../access/seal";
import { getFullName, getInitials } from "../day/shown-name";
import { nameWriters } from "../notes/name-writers";
import { listNoteKinds } from "../notes/note-kinds";
import { getClassNameNow, withClassesNow } from "../people/class-now";
import { ASKED, HURT, WHY, WROTE } from "./ask-reasons";
import { listHelpers } from "./helpers";
import { openAsks, seenNotesSchema, seenWordsSchema, whoKnows } from "./open-asks";
import { findGoing, readTold } from "./plan-telling";

const inSchool = z.strictObject({ schoolId: uuidSchema() });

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

/** The same words flagged twice are read once. */
function readWrittenWords(seen: unknown): string[] {
  return [...new Set(seenWordsSchema.parse(seen).map(({ words }) => unseal(words)))];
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

  const notes = await db.query.personNotes.findMany({
    orderBy: { createdAt: "asc" },
    where: { id: { in: [...ids] } },
  });

  const nameOf = await nameWriters(db, notes);
  const kinds = listNoteKinds(school.settings);

  return notes.map(({ id, kind: key, words, writtenById }) => ({
    id,
    kind: { key, name: kinds.find((one) => one.key === key)?.name ?? null },
    words: words && unseal(words),
    writtenBy: (writtenById && nameOf.get(writtenById)) ?? null,
  }));
}

/** Who asked. Opened with a press, and each opening is written down for the people the school named. */
export const seeAsks = defineSchoolRead({
  area: "asks",
  input: inSchool,
  name: "seeAsks",
  output: z.object({
    asks: z.array(askSchema),
    /** They may open a student's own page too. A teacher's colleague only answers. */
    opensStudents: z.boolean(),
  }),
  run: async ({ actor, db, may, now, school }) => {
    const helpers = await listHelpers({ db, now, school });
    const helperIds = helpers.map(({ personId }) => personId);
    const concerns = await openAsks(db);

    const people = await db.query.schoolPeople.findMany({
      where: { id: { in: concerns.map(({ personId }) => personId) } },
      with: withClassesNow({ now, school }),
    });

    const asks: SeenAsk[] = [];

    for (const { createdAt, id, personId, seen, told, why } of concerns) {
      const person = people.find((one) => one.id === personId);
      const going = findGoing({ helperIds, told: readTold(told) });

      if (person) {
        asks.push({
          askedAt: createdAt.toISOString(),
          className: getClassNameNow(person, { now, school }),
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
          words: why === WROTE ? readWrittenWords(seen) : [],
        });
      }
    }

    return { asks, opensStudents: may("see", "people") };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
