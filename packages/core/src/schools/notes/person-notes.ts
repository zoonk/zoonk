import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { changeSchool } from "../access/run-school-capability";
import { getSchoolDay } from "../access/school-day";
import { seal, unseal } from "../access/seal";
import { toDay } from "../day/day-date";
import { getFullName } from "../day/shown-name";
import { reportNote, unreportNote } from "../safety/open-asks";
import { startTellingHelpers } from "../safety/tell-helpers";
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
  name: "seeNotes",
  output: z.object({ kinds: z.array(kindSchema), notes: z.array(noteSchema), today: z.iso.date() }),
  run: async ({ actor, db, may, now, school }, { personId }) => {
    const isStaff = actor.audience === "staff";

    const notes = await db.personNote.findMany({
      orderBy: [{ happenedOn: "desc" }, { createdAt: "desc" }],
      take: MOST_NOTES,
      where: { area: "notes", personId, ...(!isStaff && { familySees: true }) },
    });

    const writers = await db.schoolPerson.findMany({
      where: { id: { in: notes.flatMap(({ writtenById }) => writtenById ?? []) } },
    });

    const nameOf = new Map(writers.map((writer) => [writer.id, getFullName(writer)]));
    const kinds = listNoteKinds(school.settings);
    const mayFix = isStaff && may("change", "notes");

    return {
      kinds,
      notes: notes.map(({ familySees, happenedOn, id, kind, words, writtenById }) => ({
        canRemove: mayFix && writtenById === actor.personId,
        day: toDay(happenedOn),
        familySees,
        id,
        kind: kinds.find(({ key }) => key === kind) ?? { isSerious: false, key: kind, name: null },
        words: words && unseal(words),
        writtenBy: (writtenById && nameOf.get(writtenById)) ?? null,
      })),
      today: toDay(getSchoolDay({ now, timeZone: school.timeZone })),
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
  name: "saveNote",
  /** `tells`: whoever the school named hears about it. */
  output: z.object({ id: z.string(), tells: z.boolean() }),
  run: async ({ actor, db, now, school }, { familySees, kind: key, personId, words }) => {
    const kind = listNoteKinds(school.settings).find((one) => one.key === key);

    if (!kind) {
      return refuse("unknownKind");
    }

    const sealed = words ? seal(words) : null;

    const { id } = await db.personNote.create({
      data: {
        area: "notes",
        familySees,
        happenedOn: getSchoolDay({ now, timeZone: school.timeZone }),
        kind: key,
        personId,
        words: sealed,
        writtenById: actor.personId,
      },
    });

    if (kind.isSerious) {
      await reportNote({ db, noteId: id, now, personId });
    }

    return {
      after: { familySees, kind: key, words: sealed },
      before: null,
      output: { id, tells: kind.isSerious },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** Saves it, and starts telling at once when it's serious. */
export async function saveNoteNow(given: z.input<typeof saveNote.input>, { key }: { key: string }) {
  const answer = await changeSchool(saveNote, given, { key });

  if (answer.status === "ready" && answer.data.tells) {
    startTellingHelpers();
  }

  return answer;
}

/** Takes back a note its writer just saved. The history keeps that it was there. */
export const removeNote = defineSchoolChange({
  alsoChanges: ["care"],
  area: "notes",
  input: ofPerson.extend({ noteId: uuidSchema() }),
  name: "removeNote",
  /** False when it was already gone, or isn't theirs. */
  output: z.object({ removed: z.boolean() }),
  run: async ({ actor, db }, { noteId, personId }) => {
    const note = await db.personNote.findFirst({
      where: { area: "notes", id: noteId, personId, writtenById: actor.personId },
    });

    if (!note) {
      return { after: { removed: false }, before: null, output: { removed: false } };
    }

    const { familySees, kind, words } = note;
    await db.personNote.deleteMany({ where: { id: noteId } });

    await unreportNote({ db, noteId, personId });

    return {
      after: { removed: true },
      before: { familySees, kind, words },
      output: { removed: true },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
