import { type PersonNote } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolList, refuse } from "../access/define-school-capability";
import { seal, unseal } from "../access/seal";

const MAX_WORDS = 2000;
const MAX_KIND = 60;
const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);

/**
 * What everyone with these children must know today: an allergy, a medicine to give in an emergency. The
 * rest of a child's health stays in its own area.
 */
export const listAlerts = defineSchoolList({
  area: "people",
  audiences: ["family", "staff"],
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({
    classId: uuidSchema().optional(),
    personId: uuidSchema().optional(),
    schoolId: uuidSchema(),
  }),
  name: "listAlerts",
  output: z.array(
    z.object({ id: z.string(), kind: z.string(), personId: z.string(), words: z.string() }),
  ),
  run: async ({ reach }, { classId, personId }) => {
    const notes = await reach.personNote.findMany({
      orderBy: { createdAt: "asc" },
      where: {
        isAlert: true,
        personId,
        ...(classId && { person: { enrollments: { some: { classId } } } }),
      },
    });

    return notes.map(({ id, kind, personId: child, words }) => ({
      id,
      kind,
      personId: child,
      words: words ? unseal(words) : "",
    }));
  },
});

function toFields({ isAlert, kind, words }: Pick<PersonNote, "isAlert" | "kind" | "words">) {
  return { isAlert, kind, words };
}

/** Writes a health note, or changes one, and says whether everyone with the child must know it. */
export const saveHealthNote = defineSchoolChange({
  alsoChanges: ["people"],
  area: "health",
  input: z.strictObject({
    isAlert: z.boolean(),
    kind: z.string().trim().min(1).max(MAX_KIND),
    noteId: uuidSchema().optional(),
    personId: uuidSchema(),
    words: wordsSchema,
  }),
  name: "saveHealthNote",
  output: z.object({ id: z.string() }),
  run: async ({ actor, db, now }, { isAlert, kind, noteId, personId, words }) => {
    const data = { isAlert, kind, words: seal(words) };

    if (!noteId) {
      const note = await db.personNote.create({
        data: { ...data, area: "health", happenedOn: now, personId, writtenById: actor.personId },
      });

      return { after: toFields(note), before: null, output: { id: note.id } };
    }

    const before = await db.personNote.findFirst({
      where: { area: "health", id: noteId, personId },
    });

    if (!before) {
      return refuse("notFound");
    }

    const after = await db.personNote.update({ data, where: { id: noteId } });
    return { after: toFields(after), before: toFields(before), output: { id: noteId } };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** A family's own words on what everyone must know about their child. The office decides. */
export const askToCorrectAlert = defineSchoolChange({
  area: "people",
  audiences: ["family"],
  input: z.strictObject({
    noteId: uuidSchema().optional(),
    personId: uuidSchema(),
    words: wordsSchema,
  }),
  name: "askToCorrectAlert",
  output: z.object({}),
  run: async ({ actor, db }, { noteId = null, personId, words }) => {
    const isTheirs =
      noteId === null ||
      (await db.personNote.count({ where: { area: "health", id: noteId, personId } })) > 0;

    if (!isTheirs) {
      return refuse("notFound");
    }

    const guardian = await db.guardian.findUniqueOrThrow({
      where: { childAdult: { adultId: actor.personId, childId: personId } },
    });

    const asked = z.record(z.string(), z.json()).nullable().parse(guardian.asked);
    const alert = { noteId, words: seal(words) };

    await db.guardian.update({ data: { asked: { ...asked, alert } }, where: { id: guardian.id } });
    return { after: { alert }, before: { alert: asked?.alert ?? null }, output: {} };
  },
  target: ({ personId }) => ({ person: personId }),
});
