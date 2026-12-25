import "server-only";
import { type LearningEvent, type TransactionClient, db, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readFinishedChapter } from "../../../mind-maps/finished-chapters";
import { type FinishedChapter } from "../../../sessions/completion-contract";

export type TestOutReceipt = {
  answered: number;
  /** The plan change that skipped its lessons; null when it skipped none. */
  changeId: string | null;
  correct: number;
  eventId: string;
  finishedChapter: FinishedChapter | null;
  lessonsSkipped: number;
  passed: boolean;
  /** Undo requires this resulting plan version; null when no lessons were skipped. */
  planVersion: number | null;
};

export async function readTestOutReceipt(event: LearningEvent): Promise<TestOutReceipt> {
  const content = isJsonObject(event.contentIds) ? event.contentIds : {};
  const planVersion = Number(content.planVersion);

  return {
    answered: event.correctAnswers + event.incorrectAnswers,
    changeId: typeof content.planChangeId === "string" ? content.planChangeId : null,
    correct: event.correctAnswers,
    eventId: event.id,
    finishedChapter: await readFinishedChapter(content),
    lessonsSkipped: Number(content.lessonsSkipped) || 0,
    passed: content.testOutPassed === "true",
    planVersion: Number.isInteger(planVersion) ? planVersion : null,
  };
}

/** A sitting's result: the `testOut` learning event its finish recorded, none when it had no answers. */
export function findTestOutEvent({
  goalId,
  testOutId,
  tx = db,
  userId,
}: {
  goalId: string;
  testOutId: string;
  tx?: TransactionClient;
  userId: string;
}) {
  return tx.query.learningEvents
    .findFirst({
      where: {
        RAW: (row) => jsonAt(row.contentIds, ["testOutId"]).eq(testOutId),
        goalId,
        lessonKind: "testOut",
        userId,
      },
    })
    .then((row) => row ?? null);
}
