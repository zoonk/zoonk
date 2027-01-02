import "server-only";
import { asc, db, desc, tables } from "@zoonk/db";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { oweMessage } from "../messages/owe-message";
import { shownPersonSchema } from "../people/person-look-contract";
import { answerFromColleague } from "../trainings/answer-question";
import { getCompanyDay } from "./_utils/today";

const MAX_WORDS = 2000;

/** Connecticut wants an answer within a reasonable time, and Brazil while the course is open. Two days is both. */
const DAYS_TO_ANSWER = 2;

const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);

/**
 * Whoever asks picks which of the two people answers, since it may be about the other, and whether their name
 * goes with it.
 */
export const askAboutTraining = defineOwnChange({
  input: z.strictObject({
    noteId: uuidSchema(),
    showsName: z.boolean(),
    toId: uuidSchema(),
    trainingId: uuidSchema(),
    words: wordsSchema,
  }),
  name: "askAboutTraining",
  output: z.object({ answerBy: z.iso.date(), id: uuidSchema() }),
  run: async ({ actor, db: client, now, tx }, { noteId, showsName, toId, trainingId, words }) => {
    const [company, training] = await Promise.all([
      client.query.teamsCompanies.findFirst(),
      client.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    ]);

    const isTheirs = training?.answererId === toId || training?.otherAnswererId === toId;

    if (!company || !isTheirs) {
      return notThere();
    }

    if (toId === actor.personId) {
      return refuse("yourself");
    }

    const answerBy = addDays(getCompanyDay(company, now), DAYS_TO_ANSWER);

    const count =
      (
        await client
          .insert(tables.teamsNotes)
          .values([{ answerBy, id: noteId, kind: "question", showsName, toId, trainingId, words }])
          .onConflictDoNothing()
      ).rowCount ?? 0;

    if (count > 0) {
      await oweMessage(tx, { about: noteId, kind: "question", personId: toId });
    }

    return { answerBy: toIsoDay(answerBy), id: noteId };
  },
});

const questionSchema = z.object({
  answer: z.string().nullable(),
  answerBy: z.iso.date().nullable(),
  from: shownPersonSchema.nullable(),
  id: uuidSchema(),
  title: z.string(),
  words: z.string(),
});

/** Whatever their role: whoever answers about a course may run nothing. */
export const seeQuestionsToMe = defineOwnRead({
  input: z.strictObject({}),
  name: "seeQuestionsToMe",
  output: z.object({ questions: z.array(questionSchema) }),
  run: async ({ actor }) => {
    const system = systemDb(db, actor.organizationId);

    const notes = await system.query.teamsNotes.findMany({
      orderBy: (row) => [desc(row.answeredAt), asc(row.createdAt), asc(row.id)],
      where: { kind: "question", toId: actor.personId, trainingId: { isNotNull: true } },
      with: { from: { columns: { id: true, name: true } }, training: { columns: { title: true } } },
    });

    const lookOf = await system.findLooks(
      notes.flatMap(({ fromId, showsName }) => (showsName ? [fromId] : [])),
    );

    return {
      questions: notes.map(({ answer, answerBy, from, id, showsName, training, words }) => ({
        answer,
        answerBy: answerBy && toIsoDay(answerBy),
        from: showsName ? { ...from, look: lookOf(from.id) } : null,
        id,
        title: training?.title ?? "",
        words,
      })),
    };
  },
});

export const answerQuestionToMe = defineOwnChange({
  input: z.strictObject({ answer: wordsSchema, questionId: uuidSchema() }),
  name: "answerQuestionToMe",
  output: z.object({ id: uuidSchema() }),
  run: async ({ actor, now, tx }, { answer, questionId }) => {
    const client = systemDb(tx, actor.organizationId);

    const [note] = await client
      .update(tables.teamsNotes)
      .set({ answer, answeredAt: now })
      .where(
        matching.teamsNotes({
          answeredAt: { isNull: true },
          id: questionId,
          kind: "question",
          toId: actor.personId,
        }),
      )
      .returning();

    if (!note) {
      return notThere();
    }

    // Whoever writes a course asked it, so the answer is one more thing the course says.
    await answerFromColleague(tx, { answer, answeredById: actor.personId, note });
    await oweMessage(tx, { about: note.id, kind: "answer", personId: note.fromId });
    return { id: note.id };
  },
});
