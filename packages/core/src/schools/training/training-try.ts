import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type TrainingLesson, eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { seal, unseal } from "../access/seal";
import { type LessonTry } from "../work/answer-lesson";
import { type LessonAnswerRow } from "../work/lesson-answers";
import { sealWords } from "../work/own-words";
import { joinSituations } from "../work/situation-answers";
import { toJson } from "../work/to-json";
import { type WorkPlace, readWorkPlace, toSavedPlace } from "../work/work-place";

const answerRowSchema = z.object({
  answer: z.json(),
  answeredAt: z.coerce.date(),
  id: z.string(),
  questionKey: z.string(),
  round: z.number(),
  submissionId: z.string(),
  verdict: z.enum(["notAnAnswer", "practice", "right", "waiting", "wrong"]),
  words: z.string().nullable(),
});

const savedAnswersSchema = z.object({ answers: z.string().optional() });

type OpenTraining = { answers: LessonAnswerRow[]; sitting: WorkPlace };

/** What an open lesson holds, for the teacher it belongs to and nobody else. */
export function readOpenTraining(row: Pick<TrainingLesson, "place" | "startedAt">): OpenTraining {
  const sealed = savedAnswersSchema.safeParse(row.place).data?.answers;

  return {
    answers: sealed
      ? joinSituations(z.array(answerRowSchema).parse(JSON.parse(unseal(sealed))))
      : [],
    sitting: readWorkPlace(row),
  };
}

export function toOpenPlace({ answers, sitting }: OpenTraining) {
  return toJson({ ...toSavedPlace(sitting), answers: seal(JSON.stringify(answers)) });
}

/** The order of its choices stays put until it ends, and is another one the next time. */
export function getTrainingSeed({ id, startedAt }: Pick<TrainingLesson, "id" | "startedAt">) {
  return `training:${id}:${startedAt.getTime()}`;
}

export type HeldTraining = LessonTry &
  OpenTraining & {
    /** Ends it: how long it took stays, the first time, and every answer goes. */
    close: (ended: { now: Date; seconds: number }) => Promise<void>;
    row: TrainingLesson;
  };

/** One's own lesson, held until the transaction ends, so two tabs and a double tap take turns. */
export async function holdTraining({
  db,
  id,
  personId,
}: {
  db: SchoolsDb;
  id: string;
  personId: string;
}): Promise<HeldTraining | null> {
  await db.execute(sql`SELECT id FROM training_lessons WHERE id = ${id}::uuid FOR UPDATE`);
  const row = await db.query.trainingLessons.findFirst({ where: { id, personId } });

  if (!row) {
    return null;
  }

  // What this transaction already kept, since an answer can also move the place.
  let open = readOpenTraining(row);

  const save = async (next: OpenTraining) => {
    open = next;

    foundRow(
      await db
        .update(tables.trainingLessons)
        .set({ place: toOpenPlace(next) })
        .where(eq(tables.trainingLessons.id, id))
        .returning({ id: tables.trainingLessons.id }),
    );
  };

  return {
    ...open,
    close: async ({ now, seconds }) => {
      foundRow(
        await db
          .update(tables.trainingLessons)
          .set({ place: null, ...(!row.finishedAt && { finishedAt: now, seconds }) })
          .where(eq(tables.trainingLessons.id, id))
          .returning({ id: tables.trainingLessons.id }),
      );
    },
    isOpen: row.place !== null,
    keepAnswers: async (parts) => {
      const added = parts.map(
        ({ answer, answeredAt, question, round, submissionId, verdict, words }) => ({
          answer: toJson(answer),
          answeredAt,
          id: randomUUIDv7(),
          questionKey: question.id,
          round,
          submissionId,
          verdict,
          words: words && sealWords(words),
        }),
      );

      await save({ ...open, answers: [...open.answers, ...added] });
      return true;
    },
    keepSitting: (sitting) => save({ ...open, sitting }),
    lesson: { id: row.lessonId, version: row.version },
    readsNext: "nobody",
    row,
  };
}
