import { type TeamsNote, type TransactionClient, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { type Brief, type BriefQuestion, changeBrief, readBrief } from "./brief";

const MAX_ANSWER = 400;

export function withQuestion(
  { questions }: Brief,
  { change, questionId }: { change: Partial<BriefQuestion>; questionId: string },
): Pick<Brief, "questions"> {
  return {
    questions: questions.map((asked) =>
      asked.id === questionId ? { ...asked, ...change } : asked,
    ),
  };
}

async function saveAnswer(
  tx: TransactionClient,
  {
    answer,
    answeredById,
    organizationId,
    question: { id: questionId, question },
    trainingId,
  }: {
    answer: string;
    answeredById: string;
    organizationId: string;
    question: BriefQuestion;
    trainingId: string;
  },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  await changeBrief(tx, {
    change: (brief) => withQuestion(brief, { change: { answer, answeredById }, questionId }),
    organizationId,
    trainingId,
  });

  const key = `question:${questionId}`;
  const words = `${question} ${answer}`;
  await db.delete(tables.teamsPoints).where(matching.teamsPoints({ key, trainingId }));
  await db.insert(tables.teamsPoints).values({ key, textHash: sha256(words), trainingId, words });
}

type AskedNote = Pick<TeamsNote, "id" | "organizationId" | "trainingId">;

async function findAskedQuestion(
  db: TransactionClient,
  { id: noteId, organizationId, trainingId }: AskedNote,
): Promise<BriefQuestion | null> {
  const training = trainingId
    ? await systemDb(db, organizationId).query.teamsTrainings.findFirst({
        where: { id: trainingId },
      })
    : null;

  const asked = readBrief(training?.brief).questions.find((one) => one.noteId === noteId);
  return asked && asked.answer === null ? asked : null;
}

export async function answerFromColleague(
  tx: TransactionClient,
  { answer, answeredById, note }: { answer: string; answeredById: string; note: AskedNote },
): Promise<void> {
  const question = await findAskedQuestion(tx, note);
  const { organizationId, trainingId } = note;

  if (question && trainingId) {
    await saveAnswer(tx, { answer, answeredById, organizationId, question, trainingId });
  }
}

/** The answer is one more thing the course has to say, so it stays open until a lesson does. */
export const answerCourseQuestion = defineTeamsChange({
  input: z.strictObject({
    answer: z.string().trim().min(1).max(MAX_ANSWER),
    questionId: uuidSchema(),
    trainingId: uuidSchema(),
  }),
  name: "answerCourseQuestion",
  needs: "writes",
  output: z.object({ answer: z.string() }),
  reach: "company",
  run: async ({ actor, db, tx }, { answer, questionId, trainingId }) => {
    const { organizationId, personId } = actor;
    const training = await db.query.teamsTrainings.findFirst({ where: { id: trainingId } });
    const asked = readBrief(training?.brief).questions.find(({ id }) => id === questionId);

    if (!asked) {
      return notThere();
    }

    await saveAnswer(tx, {
      answer,
      answeredById: personId,
      organizationId,
      question: asked,
      trainingId,
    });

    return {
      aboutId: trainingId,
      after: { answer, question: asked.question },
      before: { answer: asked.answer },
      output: { answer },
    };
  },
  tool: false,
});
