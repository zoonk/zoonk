import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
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

    await changeBrief(tx, {
      change: (brief) =>
        withQuestion(brief, { change: { answer, answeredById: personId }, questionId }),
      organizationId,
      trainingId,
    });

    const key = `question:${questionId}`;
    const words = `${asked.question} ${answer}`;
    await db.teamsPoint.deleteMany({ where: { key, trainingId } });

    await db.teamsPoint.createMany({
      data: [{ key, textHash: hashText(words), trainingId, words }],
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
