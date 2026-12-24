import "server-only";
import { type AnswerSubmission, type LessonAnswerOutcome, answerLessonTry } from "./answer-lesson";
import { getWorkSeed, holdLessonWork } from "./hold-work";
import { recordAnswers } from "./record-answers";
import { toJson } from "./to-json";
import { readWorkPlace, toSavedPlace } from "./work-place";

type RecorderDb = Parameters<typeof recordAnswers>[0]["db"] & Parameters<typeof holdLessonWork>[0];

/** A student's, in a lesson they were given. What code can't judge waits for the teacher. */
export async function answerLesson({
  db,
  timeZone,
  workId,
  ...submission
}: AnswerSubmission & {
  db: RecorderDb;
  timeZone: string;
  workId: string;
}): Promise<LessonAnswerOutcome> {
  const held = await holdLessonWork(db, workId);

  if (!held) {
    return { status: "notFound" };
  }

  const { answers, assignment, work } = held;
  const { enrollmentId, id, personId, try: round } = work;

  return answerLessonTry({
    ...submission,
    held: {
      answers,
      isOpen: work.state === "started",
      keepAnswer: async (answer) => {
        const [recorded] = await recordAnswers({
          answers: [
            {
              ...answer,
              points: null,
              via: "screen",
              work: { assignmentId: assignment.id, id, personId },
            },
          ],
          db,
          timeZone,
        });

        return recorded?.status === "recorded";
      },
      keepSitting: async (sitting) => {
        await db.work.update({ data: { place: toJson(toSavedPlace(sitting)) }, where: { id } });
      },
      lesson: { id: assignment.lessonId, version: assignment.version },
      readsNext: "teacher",
      seed: getWorkSeed({ enrollmentId, lessonId: assignment.lessonId, round }),
      sitting: readWorkPlace(work),
    },
  });
}
