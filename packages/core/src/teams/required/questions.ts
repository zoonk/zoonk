import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { oweMessage } from "../messages/owe-message";
import { answerFromColleague } from "../trainings/answer-question";
import { addDays } from "../work/_utils/days";
import { getCompanyDay, toIsoDay } from "./_utils/today";

const MAX_WORDS = 2000;

/** Connecticut wants an answer within a reasonable time, and Brazil while the course is open. Two days is both. */
const DAYS_TO_ANSWER = 2;

const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);

/**
 * A question about a course to one of the two people who answer it. Whoever asks picks which one, since it may be
 * about the other, and whether their name goes with it.
 */
export const askAboutTraining = defineOwnChange({
  input: z.strictObject({
    showsName: z.boolean(),
    toId: uuidSchema(),
    trainingId: uuidSchema(),
    words: wordsSchema,
  }),
  name: "askAboutTraining",
  output: z.object({ answerBy: z.iso.date(), id: uuidSchema() }),
  run: async ({ actor, db, now, tx }, { showsName, toId, trainingId, words }) => {
    const [company, training] = await Promise.all([
      db.teamsCompany.findFirst(),
      db.teamsTraining.findFirst({ where: { id: trainingId } }),
    ]);

    const isTheirs = training?.answererId === toId || training?.otherAnswererId === toId;

    if (!company || !isTheirs) {
      return notThere();
    }

    if (toId === actor.personId) {
      return refuse("yourself");
    }

    const answerBy = addDays(getCompanyDay(company, now), DAYS_TO_ANSWER);

    const note = await db.teamsNote.create({
      data: { answerBy, kind: "question", showsName, toId, trainingId, words },
    });

    await oweMessage(tx, { about: note.id, kind: "question", personId: toId });
    return { answerBy: toIsoDay(answerBy), id: note.id };
  },
});

const questionSchema = z.object({
  answer: z.string().nullable(),
  answerBy: z.iso.date().nullable(),
  /** Null when they left their name off. */
  from: z.string().nullable(),
  id: uuidSchema(),
  title: z.string(),
  words: z.string(),
});

/** Questions waiting for somebody, whatever their role: whoever answers about a course may run nothing. */
export const seeQuestionsToMe = defineOwnRead({
  input: z.strictObject({}),
  name: "seeQuestionsToMe",
  output: z.object({ questions: z.array(questionSchema) }),
  run: async ({ actor }) => {
    const notes = await systemDb(prisma, actor.organizationId).teamsNote.findMany({
      include: { from: { select: { name: true } }, training: { select: { title: true } } },
      orderBy: [{ answeredAt: { nulls: "first", sort: "desc" } }, { createdAt: "asc" }],
      where: { kind: "question", toId: actor.personId, trainingId: { not: null } },
    });

    return {
      questions: notes.map(({ answer, answerBy, from, id, showsName, training, words }) => ({
        answer,
        answerBy: answerBy && toIsoDay(answerBy),
        from: showsName ? from.name : null,
        id,
        title: training?.title ?? "",
        words,
      })),
    };
  },
});

/** The answer, which waits in the Today of whoever asked and is written to them, name or no name. */
export const answerQuestionToMe = defineOwnChange({
  input: z.strictObject({ answer: wordsSchema, questionId: uuidSchema() }),
  name: "answerQuestionToMe",
  output: z.object({ id: uuidSchema() }),
  run: async ({ actor, now, tx }, { answer, questionId }) => {
    const db = systemDb(tx, actor.organizationId);

    const [note] = await db.teamsNote.updateManyAndReturn({
      data: { answer, answeredAt: now },
      where: { answeredAt: null, id: questionId, kind: "question", toId: actor.personId },
    });

    if (!note) {
      return notThere();
    }

    // Whoever writes a course asked it, so the answer is one more thing the course says.
    await answerFromColleague(tx, { answer, answeredById: actor.personId, note });
    await oweMessage(tx, { about: note.id, kind: "answer", personId: note.fromId });
    return { id: note.id };
  },
});
