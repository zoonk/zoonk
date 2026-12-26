import { randomUUID } from "node:crypto";
import { type PersonNote, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { seal, unseal } from "../access/seal";
import { getFullName } from "../day/shown-name";
import { holdGuardians, readAskedAlert, saveAskedAlert } from "../families/asked-alert";
import { listPersonIds } from "./person-ids";

const MAX_WORDS = 2000;
const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);
const aboutChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

const HEALTH_KINDS = ["allergy", "medicine", "condition", "diet", "other"] as const;
export type HealthKind = (typeof HEALTH_KINDS)[number];
const kindSchema = z.enum(HEALTH_KINDS).meta({ id: "HealthKind" });

const noteSchema = z.object({
  id: z.string(),
  /** Everyone who's with this child reads it, on their face and their page, with no second step. */
  isAlert: z.boolean(),
  kind: kindSchema,
  words: z.string(),
});

export type HealthNote = z.output<typeof noteSchema>;

const askedSchema = z.object({ by: z.string(), id: z.string(), words: z.string() });
export type AskedAlert = z.output<typeof askedSchema>;

/**
 * Everything the school wrote about a child's health, and what the family says is wrong or missing. Few may open
 * it, and each opening is in the history.
 */
export const seeHealth = defineSchoolRead({
  area: "health",
  input: aboutChild,
  name: "seeHealth",
  output: z.object({ asked: z.array(askedSchema), notes: z.array(noteSchema) }),
  run: async ({ db }, { personId }) => {
    const ids = await listPersonIds(db, personId);

    const notes = await db.query.personNotes.findMany({
      orderBy: { createdAt: "asc" },
      where: { area: "health", personId: { in: ids } },
    });

    const guardians = await db.query.guardians.findMany({
      orderBy: { updatedAt: "asc" },
      where: { childId: { in: ids } },
      with: { adult: true },
    });

    return {
      asked: guardians.flatMap((guardian) => {
        const alert = readAskedAlert(guardian);

        return alert
          ? [{ by: getFullName(guardian.adult), id: alert.id, words: unseal(alert.words) }]
          : [];
      }),
      notes: notes.map(({ id, isAlert, kind, words }) => ({
        id,
        isAlert,
        kind: kindSchema.parse(kind),
        words: words ? unseal(words) : "",
      })),
    };
  },
  target,
});

function toFields({ isAlert, kind, words }: Pick<PersonNote, "isAlert" | "kind" | "words">) {
  return { isAlert, kind, words };
}

async function findHealthNote(
  db: SchoolsDb,
  { noteId, personId }: { noteId: string; personId: string },
): Promise<PersonNote> {
  const note = await db.query.personNotes.findFirst({
    where: { area: "health", id: noteId, personId: { in: await listPersonIds(db, personId) } },
  });

  return note ?? refuse("notFound");
}

/** Writes a health note, or changes one, and says whether everyone with the child must know it. */
export const saveHealthNote = defineSchoolChange({
  alsoChanges: ["people"],
  area: "health",
  input: aboutChild.extend({
    isAlert: z.boolean(),
    kind: kindSchema,
    noteId: uuidSchema().optional(),
    words: wordsSchema,
  }),
  name: "saveHealthNote",
  output: z.object({ id: z.string() }),
  run: async ({ actor, db, now }, { isAlert, kind, noteId, personId, words }) => {
    const data = { isAlert, kind, words: seal(words) };

    if (!noteId) {
      const note = foundRow(
        await db
          .insert(tables.personNotes)
          .values({
            ...data,
            area: "health",
            happenedOn: now,
            personId,
            writtenById: actor.personId,
          })
          .returning(),
      );

      return { after: toFields(note), before: null, output: { id: note.id } };
    }

    const before = await findHealthNote(db, { noteId, personId });

    const after = foundRow(
      await db
        .update(tables.personNotes)
        .set(data)
        .where(eq(tables.personNotes.id, noteId))
        .returning(),
    );

    return { after: toFields(after), before: toFields(before), output: { id: noteId } };
  },
  target,
});

export const removeHealthNote = defineSchoolChange({
  alsoChanges: ["people"],
  area: "health",
  input: aboutChild.extend({ noteId: uuidSchema() }),
  name: "removeHealthNote",
  output: z.object({}),
  run: async ({ db }, { noteId, personId }) => {
    const before = await findHealthNote(db, { noteId, personId });

    await db.delete(tables.personNotes).where(eq(tables.personNotes.id, noteId));
    return { after: { words: null }, before: toFields(before), output: {} };
  },
  target,
});

/**
 * A family's own words on what everyone must know about their child: something's wrong, or missing. It changes
 * nothing until the office does. Null takes them back. The history never has the words, since they'd outlive the
 * child's records there.
 */
export const askToCorrectAlert = defineSchoolChange({
  alsoChanges: ["contacts"],
  area: "people",
  audiences: ["family"],
  input: aboutChild.extend({ words: wordsSchema.nullable() }),
  isOnPhone: true,
  name: "askToCorrectAlert",
  output: z.object({}),
  run: async ({ actor, db }, { personId, words }) => {
    const childIds = await listPersonIds(db, personId);
    await holdGuardians(db, childIds);

    const own = foundRow(
      await db.query.guardians.findFirst({
        where: { adultId: actor.personId, childId: { in: childIds } },
      }),
    );

    const alert = words === null ? null : { id: randomUUID(), words: seal(words) };
    await saveAskedAlert({ alert, db, guardian: own });
    return { after: { isAsked: alert !== null }, before: null, output: {} };
  },
  target,
});

/** The office read what a family said, and put it right where it was wrong. */
export const settleAskedAlert = defineSchoolChange({
  alsoChanges: ["contacts", "people"],
  area: "health",
  input: aboutChild.extend({ requestId: uuidSchema() }),
  name: "settleAskedAlert",
  output: z.object({}),
  run: async ({ db }, { personId, requestId }) => {
    const childIds = await listPersonIds(db, personId);
    await holdGuardians(db, childIds);
    const guardians = await db.query.guardians.findMany({ where: { childId: { in: childIds } } });
    const guardian = guardians.find((one) => readAskedAlert(one)?.id === requestId);

    if (!guardian) {
      return refuse("alreadyAnswered");
    }

    await saveAskedAlert({ alert: null, db, guardian });
    return { after: { isAsked: false }, before: { isAsked: true }, output: {} };
  },
  target,
});
