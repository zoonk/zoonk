import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { askRuleQuestion } from "../../language/patterns/mistake-rules";
import { readBlockPayload } from "../../sessions/block-payload";
import { openVisibleMistakeWhere } from "./visible-mistake";

export function readPracticeMistakeId(answer: unknown): string | null {
  return isJsonObject(answer) && typeof answer.practiceMistakeId === "string"
    ? answer.practiceMistakeId
    : null;
}

/** Caller holds the learner lock. A distinct submission can get a verdict even if credit was used. */
export async function hasPracticeCredit({
  answeredAt,
  mistakeId,
  timeZone,
  transaction,
  userId,
}: {
  answeredAt: Date;
  mistakeId: string;
  timeZone: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<boolean> {
  const localDate = getDateInTimeZone({ date: answeredAt, timeZone });

  const counted = await transaction.attempt.findFirst({
    select: { id: true },
    where: {
      answer: { equals: mistakeId, path: ["practiceMistakeId"] },
      answeredAt: { gte: getStartOfLocalDay({ localDate, timeZone }) },
      studySessionId: null,
      userId,
    },
  });

  return counted === null;
}

export function canAnswerBlockMistake({
  block,
  mistakeId,
}: {
  block: Pick<StudySessionBlock, "id" | "payload" | "status">;
  mistakeId: string;
}): boolean {
  const payload = readBlockPayload(block);

  return (
    !payload.settledBySkip &&
    !(block.status === "skipped" && payload.skippedAt) &&
    payload.mistakeIds.includes(mistakeId)
  );
}

/** An intervening fix, or an earlier answer to a rule's question, closes the entry to new submissions, even when grading began earlier. */
export function refuseClosedMistake({
  mistakeId,
  run,
  userId,
}: {
  mistakeId: string;
  run?: { blockId?: string };
  userId: string;
}) {
  return async function refuse(transaction: TransactionClient): Promise<"closed" | null> {
    if (run?.blockId) {
      const block = await transaction.studySessionBlock.findFirst({
        where: { id: run.blockId, session: { userId } },
      });

      if (!block || !canAnswerBlockMistake({ block, mistakeId })) {
        return "closed";
      }
    }

    const open = await transaction.mistake.findFirst({
      select: { id: true },
      where: { ...openVisibleMistakeWhere, id: mistakeId, userId },
    });

    return open || (await askRuleQuestion(transaction, { questionId: mistakeId, userId }))
      ? null
      : "closed";
  };
}
