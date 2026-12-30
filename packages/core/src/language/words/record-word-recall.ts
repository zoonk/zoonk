import "server-only";
import { type LearnerWord, type TransactionClient, sql } from "@zoonk/db";
import { toIsoDate } from "../../plans/path/plan-date";
import { type LineRecall, judgeWords } from "./line-recall";
import { type WordSchedule, moveSchedule } from "./word-schedule";

/** Words a screen only had the learner recognize, which counts for one no screen has them make. */
type RecognizedWords = { isRight: boolean; language: string; learnedIds: readonly string[] };

export type WordRecall = LineRecall | RecognizedWords;

/**
 * Moves every learned word an answer recalled, each by itself. Call under the learner's lock: it
 * finds a line's words by their text then, so one merged into its twin meanwhile moves the row
 * that's left.
 */
export async function recordWordRecall(
  tx: TransactionClient,
  { recall, today, userId }: { recall: WordRecall; today: Date; userId: string },
): Promise<void> {
  const words = await tx.query.learnerWords.findMany({
    where: { language: recall.language, userId },
  });

  await saveSchedules(
    tx,
    judge(recall, words).flatMap(({ isRight, word }) => {
      const schedule = moveSchedule({ isRight, today, word });
      return schedule ? [{ id: word.id, schedule }] : [];
    }),
  );
}

function judge(recall: WordRecall, words: readonly LearnerWord[]) {
  return "learnedIds" in recall
    ? words
        .filter((word) => recall.learnedIds.includes(word.id))
        .map((word) => ({ isRight: recall.isRight, word }))
    : judgeWords({ recall, words });
}

async function saveSchedules(
  tx: TransactionClient,
  moved: readonly { id: string; schedule: WordSchedule }[],
): Promise<void> {
  if (moved.length === 0) {
    return;
  }

  await tx.execute(sql`
    UPDATE learner_words AS word
    SET stage = moved.stage, due_on = moved.due_on, recalled_on = moved.recalled_on
    FROM unnest(
      ${sql.param(moved.map(({ id }) => id))}::uuid[],
      ${sql.param(moved.map(({ schedule }) => schedule.stage))}::smallint[],
      ${sql.param(moved.map(({ schedule }) => schedule.dueOn && toIsoDate(schedule.dueOn)))}::date[],
      ${sql.param(moved.map(({ schedule }) => schedule.recalledOn && toIsoDate(schedule.recalledOn)))}::date[]
    ) AS moved(id, stage, due_on, recalled_on)
    WHERE word.id = moved.id
  `);
}
