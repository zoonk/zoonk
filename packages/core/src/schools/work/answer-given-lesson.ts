import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { toLineRecall } from "../../language/words/line-recall";
import { moveWordSchedules } from "../../language/words/record-word-recall";
import { type ReadsOf } from "../access/in-schools";
import { type AnswerSubmission, type LessonAnswerOutcome, answerLessonTry } from "./answer-lesson";
import { holdLessonWork } from "./hold-work";
import { recordAnswers } from "./record-answers";
import { toJson } from "./to-json";
import { readWorkPlace, toSavedPlace } from "./work-place";

type RecorderDb = ReadsOf<"studentWords"> &
  Parameters<typeof recordAnswers>[0]["db"] &
  Parameters<typeof holdLessonWork>[0];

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
  const { id, personId } = work;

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

        const {
          screen: { loaded, row },
          input,
          receivedAt,
        } = submission;

        if (
          recorded?.status === "recorded" &&
          (answer.verdict === "right" || answer.verdict === "wrong") &&
          "step" in loaded &&
          row.lesson.targetLanguage
        ) {
          const recall = toLineRecall({
            answer: input.answer,
            isCorrect: answer.verdict === "right",
            language: row.lesson.targetLanguage,
            looked: input.usedHelp,
            step: loaded.step,
          });

          if (recall) {
            await db.execute(
              sql`SELECT id FROM student_words WHERE person_id=${personId}::uuid AND language=${recall.language} ORDER BY id FOR UPDATE`,
            );

            const words = await db.query.studentWords.findMany({
              where: { language: recall.language, personId },
            });

            await moveWordSchedules({
              recall,
              table: tables.studentWords,
              today: getDateInTimeZone({ date: receivedAt, timeZone }),
              tx: db,
              words,
            });
          }
        }

        return recorded?.status === "recorded";
      },
      keepSitting: async (sitting) => {
        foundRow(
          await db
            .update(tables.works)
            .set({ place: toJson(toSavedPlace(sitting)) })
            .where(eq(tables.works.id, id))
            .returning({ id: tables.works.id }),
        );
      },
      lesson: { id: assignment.lessonId, version: assignment.version },
      readsNext: "teacher",
      sitting: readWorkPlace(work),
    },
  });
}
