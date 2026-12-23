import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { seal, unseal } from "../access/seal";
import { toDay } from "../day/day-date";
import { getFullName } from "../day/shown-name";
import { listNoteKinds } from "./note-kinds";

const MAX_WORDS = 1000;
const MOST_NOTES = 100;
const HURT = "hurtSomeone";
const seenNotesSchema = z.array(z.object({ noteId: z.string() }));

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

/** Reaches the person the school named, and stays with them until they close it. */
async function tellHelper({
  db,
  noteId,
  ownerId,
  personId,
}: {
  db: SchoolsDb;
  noteId: string;
  ownerId: string | undefined;
  personId: string;
}): Promise<void> {
  const { count } = await db.concern.createMany({
    data: { ownerId, personId, seen: [{ noteId }], why: HURT },
    skipDuplicates: true,
  });

  if (count === 1) {
    return;
  }

  const added = JSON.stringify([{ noteId }]);

  await db.$executeRaw`
    UPDATE concerns SET seen = seen || ${added}::jsonb, updated_at = now()
    WHERE person_id = ${personId}::uuid AND why = ${HURT} AND closed_at IS NULL`;
}

/** With nothing else seen, whoever the school named has nothing left to look at. */
async function untellHelper({
  db,
  noteId,
  personId,
}: {
  db: SchoolsDb;
  noteId: string;
  personId: string;
}): Promise<void> {
  const [concern] = await db.$queryRaw<{ id: string; seen: unknown }[]>`
    SELECT id, seen FROM concerns
    WHERE person_id = ${personId}::uuid AND why = ${HURT} AND closed_at IS NULL FOR UPDATE`;

  if (!concern) {
    return;
  }

  const seen = seenNotesSchema.parse(concern.seen).filter((one) => one.noteId !== noteId);

  await (seen.length === 0
    ? db.concern.deleteMany({ where: { id: concern.id } })
    : db.concern.updateMany({ data: { seen }, where: { id: concern.id } }));
}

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
  output: z.object({ id: z.string() }),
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
      await tellHelper({ db, noteId: id, ownerId: school.settings.helpers[0], personId });
    }

    return { after: { familySees, kind: key, words: sealed }, before: null, output: { id } };
  },
  target: ({ personId }) => ({ person: personId }),
});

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

    await untellHelper({ db, noteId, personId });

    return {
      after: { removed: true },
      before: { familySees, kind, words },
      output: { removed: true },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
