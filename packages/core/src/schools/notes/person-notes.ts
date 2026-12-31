import { desc, eq, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { seal, unseal } from "../access/seal";
import { getFullName } from "../day/shown-name";
import { startTellingHelpers } from "../due/start-due-work";
import { reportNote, unreportNote } from "../safety/open-asks";
import { hasFamilies } from "../schools/has-families";
import { nameWriters } from "./name-writers";
import { listNoteKinds } from "./note-kinds";

const MAX_WORDS = 1000;
const MOST_NOTES = 100;

const kindSchema = z.object({
  isSerious: z.boolean(),
  key: z.string(),
  name: z.string().nullable(),
});

const noteSchema = z.object({
  /** Whether this person may take it back: its writer, or someone who answers for the whole school. */
  canRemove: z.boolean(),
  day: z.iso.date(),
  familySees: z.boolean(),
  id: z.string(),
  kind: kindSchema,
  words: z.string().nullable(),
  writtenBy: z.string().nullable(),
});
export type PersonNoteView = z.output<typeof noteSchema>;

const ofPerson = z.strictObject({ personId: uuidSchema() });

/** What happened and what was said about one student, newest first. A family reads what was meant for it. */
export const seeNotes = defineSchoolRead({
  area: "notes",
  audiences: ["staff", "family"],
  input: ofPerson,
  isOnPhone: true,
  name: "seeNotes",
  output: z.object({
    /** False at a university, where a note is for nobody's family. */
    hasFamilies: z.boolean(),
    kinds: z.array(kindSchema),
    notes: z.array(noteSchema),
    /** Who in the family would read one written for it, for whoever may know its adults. */
    readers: z.array(z.string()),
    today: z.iso.date(),
  }),
  run: async ({ actor, db, may, now, school }, { personId }) => {
    const isStaff = actor.audience === "staff";

    const notes = await db.query.personNotes.findMany({
      limit: MOST_NOTES,
      orderBy: (row) => [desc(row.happenedOn), desc(row.createdAt)],
      where: { area: "notes", personId, ...(!isStaff && { familySees: true }) },
    });

    const seesAdults = isStaff && may("see", "contacts");

    // An adult the school doesn't let see the child reads nothing of theirs.
    const readers = seesAdults
      ? await db.query.guardians.findMany({
          orderBy: { createdAt: "asc" },
          where: { childId: personId, maySee: true },
          with: { adult: true },
        })
      : [];

    const nameOf = await nameWriters(db, notes);
    const kinds = listNoteKinds(school.settings);
    const mayFix = isStaff && may("change", "notes");

    return {
      hasFamilies: hasFamilies(school),
      kinds,
      notes: notes.map(({ familySees, happenedOn, id, kind, words, writtenById }) => ({
        canRemove: mayFix && writtenById === actor.personId,
        day: toIsoDay(happenedOn),
        familySees,
        id,
        kind: kinds.find(({ key }) => key === kind) ?? { isSerious: false, key: kind, name: null },
        words: words && unseal(words),
        writtenBy: (writtenById && nameOf.get(writtenById)) ?? null,
      })),
      readers: readers.map(({ adult }) => getFullName(adult)),
      today: toIsoDay(getSchoolDay({ now, timeZone: school.timeZone })),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** Something that just happened, in two taps. */
export const saveNote = defineSchoolChange({
  alsoChanges: ["care"],
  area: "notes",
  input: z.strictObject({
    familySees: z.boolean(),
    kind: z.string().min(1),
    personId: uuidSchema(),
    words: z.string().trim().max(MAX_WORDS),
  }),
  isOnPhone: true,
  name: "saveNote",
  /** `tells`: whoever the school named hears about it. */
  output: z.object({ id: z.string(), tells: z.boolean() }),
  run: async ({ actor, db, now, school }, { familySees, kind: key, personId, words }) => {
    const kind = listNoteKinds(school.settings).find((one) => one.key === key);

    if (!kind) {
      return refuse("unknownKind");
    }

    const sealed = words ? seal(words) : null;

    const { id } = foundRow(
      await db
        .insert(tables.personNotes)
        .values({
          area: "notes",
          familySees,
          happenedOn: getSchoolDay({ now, timeZone: school.timeZone }),
          kind: key,
          personId,
          words: sealed,
          writtenById: actor.personId,
        })
        .returning(),
    );

    if (kind.isSerious) {
      await reportNote({ db, noteId: id, now, personId });
    }

    return {
      after: { familySees, kind: key, words: sealed },
      before: null,
      output: { id, tells: kind.isSerious },
    };
  },
  starts: ({ output }) => {
    if (output.tells) {
      startTellingHelpers();
    }
  },
  target: ({ personId }) => ({ person: personId }),
});

/** Takes back a note its writer just saved. The history keeps that it was there. */
export const removeNote = defineSchoolChange({
  alsoChanges: ["care"],
  area: "notes",
  input: ofPerson.extend({ noteId: uuidSchema() }),
  isOnPhone: true,
  name: "removeNote",
  /** False when it was already gone, or isn't theirs. */
  output: z.object({ removed: z.boolean() }),
  run: async ({ actor, db }, { noteId, personId }) => {
    const note = await db.query.personNotes.findFirst({
      where: { area: "notes", id: noteId, personId, writtenById: actor.personId },
    });

    if (!note) {
      return { after: { removed: false }, before: null, output: { removed: false } };
    }

    const { familySees, kind, words } = note;
    await db.delete(tables.personNotes).where(eq(tables.personNotes.id, noteId));

    await unreportNote({ db, noteId, personId });

    return {
      after: { removed: true },
      before: { familySees, kind, words },
      output: { removed: true },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
