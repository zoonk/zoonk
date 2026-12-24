import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { TeamsNoteKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { oweMessage } from "../messages/owe-message";
import { answerFromColleague, findAskedQuestion } from "../trainings/answer-question";
import { type OpenedNote, findNotePhoto, findNotes, saveNoteAnswer } from "./find-notes";

const MAX_ANSWER = 1000;

const noteSchema = z.object({
  answer: z.string().nullable(),
  /** The answers offered to a question a course has. */
  choices: z.array(z.string()),
  createdAt: z.date(),
  /** Null when they left their name off. */
  from: z.string().nullable(),
  hasPhoto: z.boolean(),
  id: uuidSchema(),
  kind: z.enum(TeamsNoteKind),
  lesson: z.object({ id: uuidSchema(), title: z.string() }).nullable(),
  /** The screen it's about. */
  stepId: uuidSchema().nullable(),
  trainingId: uuidSchema().nullable(),
  words: z.string(),
});

async function toShown(
  db: TransactionClient,
  notes: readonly OpenedNote[],
): Promise<z.input<typeof noteSchema>[]> {
  const lessons = await db.lesson.findMany({
    select: { id: true, title: true },
    where: { id: { in: notes.flatMap(({ lessonId }) => lessonId ?? []) } },
  });

  return Promise.all(
    notes.map(async ({ lessonId, photoUrl, ...note }) => {
      const asked = note.kind === "question" ? await findAskedQuestion(db, note) : null;

      return {
        ...note,
        choices: asked?.choices ?? [],
        hasPhoto: photoUrl !== null,
        lesson: lessons.find(({ id }) => id === lessonId) ?? null,
      };
    }),
  );
}

/** What people asked them or said is wrong in a course they keep, and nobody answered. */
export const listNotes = defineOwnRead({
  input: z.strictObject({}),
  name: "listNotes",
  output: z.array(noteSchema),
  run: async ({ actor }) => toShown(prisma, await findNotes(prisma, { actor })),
});

export const seeNote = defineOwnRead({
  input: z.strictObject({ noteId: uuidSchema() }),
  name: "seeNote",
  output: noteSchema,
  run: async ({ actor }, { noteId }) => {
    const [shown] = await toShown(prisma, await findNotes(prisma, { actor, noteId }));
    return shown ?? notThere();
  },
});

/** Where its photo is in our private storage, for the route that sends it to whoever may see it. */
export const seeNotePhoto = defineOwnRead({
  input: z.strictObject({ noteId: uuidSchema() }),
  name: "seeNotePhoto",
  output: z.object({ pathname: z.string() }),
  run: async ({ actor }, { noteId }) => {
    const pathname = await findNotePhoto(prisma, { actor, noteId });
    return pathname ? { pathname } : notThere();
  },
});

/** The answer goes back to whoever wrote it. To a question a course has, it's one more thing the course says. */
export const answerNote = defineOwnChange({
  input: z.strictObject({ answer: z.string().trim().min(1).max(MAX_ANSWER), noteId: uuidSchema() }),
  name: "answerNote",
  output: z.object({ noteId: uuidSchema() }),
  run: async ({ actor, now, tx }, { answer, noteId }) => {
    const { organizationId, personId } = actor;
    const [opened] = await findNotes(tx, { actor, noteId });

    if (!opened) {
      return notThere();
    }

    const note = await saveNoteAnswer(tx, { answer, noteId, now, organizationId });

    if (!note) {
      return refuse("answered");
    }

    if (note.kind === "question") {
      await answerFromColleague(tx, { answer, answeredById: personId, note });
    }

    await oweMessage(tx, { about: noteId, kind: "noteAnswer", personId: note.fromId });
    return { noteId };
  },
});
