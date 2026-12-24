import { type TeamsNote, type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { type Brief, type BriefQuestion, changeBrief, readBrief } from "./brief";
import { hashText } from "./points/point-pages";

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
  await db.teamsPoint.deleteMany({ where: { key, trainingId } });
  await db.teamsPoint.create({ data: { key, textHash: hashText(words), trainingId, words } });
}

type AskedNote = Pick<TeamsNote, "id" | "organizationId" | "trainingId">;

/** The question a colleague's note asks. Null once somebody answered it another way, or its course is gone. */
export async function findAskedQuestion(
  db: TransactionClient,
  { id: noteId, organizationId, trainingId }: AskedNote,
): Promise<BriefQuestion | null> {
  const training = trainingId
    ? await systemDb(db, organizationId).teamsTraining.findFirst({ where: { id: trainingId } })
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

/**
 * What the documents don't say and only somebody there knows. The answer is one more thing the course has to say, so
 * it stays open until a lesson does.
 */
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
    const training = await db.teamsTraining.findFirst({ where: { id: trainingId } });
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
