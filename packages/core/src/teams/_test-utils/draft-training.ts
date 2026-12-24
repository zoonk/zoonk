import { randomUUID } from "node:crypto";
import { type SystemDb } from "../access/system-db";
import { toBrief } from "../trainings/brief";
import { hashText } from "../trainings/points/point-pages";
import { makeCourse } from "./teams-courses";

const WORDS = "Above $2,000, a lead has to agree.";

/**
 * A course written from a document that nobody said yes to: a rule it leaves out, a question only the company can
 * answer, and lessons nobody opened. Beside it, a law's course the company took as it is.
 */
export async function makeDraft({ db, organizationId }: { db: SystemDb; organizationId: string }) {
  const questionId = randomUUID();

  const [{ courseId, lessonIds }, training, law] = await Promise.all([
    makeCourse({ organizationId }),
    db.teamsTraining.create({
      data: {
        brief: toBrief({
          questions: [
            {
              answer: null,
              answeredById: null,
              choices: ["We do", "The customer"],
              id: questionId,
              noteId: null,
              question: "Who pays to send it back?",
            },
          ],
        }),
        title: "Big orders",
      },
    }),
    db.teamsTraining.create({ data: { cardId: "test-law", state: "ready", title: "Test law" } }),
  ]);

  const trainingId = training.id;

  const [edition, point] = await Promise.all([
    db.teamsEdition.create({ data: { courseId, language: "en", trainingId } }),
    db.teamsPoint.create({
      data: { key: "big-orders", page: 5, textHash: hashText(WORDS), trainingId, words: WORDS },
    }),
  ]);

  return {
    courseId,
    editionId: edition.id,
    lawTrainingId: law.id,
    lessonId: lessonIds[0] ?? "",
    pointId: point.id,
    questionId,
    trainingId,
  };
}
