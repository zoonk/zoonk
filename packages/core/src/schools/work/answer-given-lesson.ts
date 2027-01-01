import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { toLineRecall } from "../../language/words/line-recall";
import { moveWordSchedules } from "../../language/words/record-word-recall";
import { type ReadsOf } from "../access/in-schools";
import { type AnswerSubmission, type LessonAnswerOutcome, answerLessonTry } from "./answer-lesson";
import { holdLessonWork } from "./hold-work";
import { isScored } from "./lesson-answers";
import { recordAnswers } from "./record-answers";
import { toJson } from "./to-json";
import { readWorkPlace, toSavedPlace } from "./work-place";

type RecorderDb = ReadsOf<"studentWords"> &
  Parameters<typeof recordAnswers>[0]["db"] &
  Parameters<typeof holdLessonWork>[0];

/** What a line said in the language they learn tells of its words, which come back sooner or later for it. */
async function moveWords({
  db,
  isCorrect,
  personId,
  submission: {
    input,
    receivedAt,
    screen: { loaded, row },
  },
  timeZone,
}: {
  db: RecorderDb;
  isCorrect: boolean;
  personId: string;
  submission: AnswerSubmission;
  timeZone: string;
}): Promise<void> {
  const language = row.lesson.targetLanguage;

  const recall =
    language && "step" in loaded
      ? toLineRecall({
          answer: input.answer,
          isCorrect,
          language,
          looked: input.usedHelp,
          step: loaded.step,
        })
      : null;

  if (!recall) {
    return;
  }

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
      // Together, so they come back in the order they were asked.
      keepAnswers: async (parts) => {
        const recorded = await recordAnswers({
          answers: parts.map((part) => ({
            ...part,
            points: null,
            via: "screen" as const,
            work: { assignmentId: assignment.id, id, personId },
          })),
          db,
        });

        const isKept = recorded.every(({ status }) => status === "recorded");

        if (isKept && parts.every((part) => isScored(part))) {
          await moveWords({
            db,
            isCorrect: parts.every(({ verdict }) => verdict === "right"),
            personId,
            submission,
            timeZone,
          });
        }

        return isKept;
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
