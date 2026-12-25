import "server-only";
import { type StudySessionBlock, type TransactionClient, db } from "@zoonk/db";
import { type BlockPayload, getBlockItemIds, readBlockPayload } from "../block-payload";
import { readRecordedAnswer } from "./session-items";

function isBlankAnswer(answer: unknown): boolean {
  const recorded = readRecordedAnswer(answer);
  return recorded !== null && "dontKnow" in recorded;
}

function isNetScoredItem({ itemId, payload }: { itemId: string; payload: BlockPayload }): boolean {
  const capsule = payload.capsules.find((candidate) => candidate.itemIds.includes(itemId));
  return capsule ? capsule.format === "swipe" : payload.netScored;
}

/** Blank net-scored statements are neither right nor mistakes. */
export function isLeftBlank({
  answer,
  itemId,
  payload,
}: {
  answer: unknown;
  itemId: string;
  payload: BlockPayload;
}): boolean {
  return isBlankAnswer(answer) && isNetScoredItem({ itemId, payload });
}

/** Matching questions in a net-scored review still grade independently of its statements. */
function getNetScoredItemIds(block: StudySessionBlock): Set<string> {
  const payload = readBlockPayload(block);

  if (payload.netScored) {
    return new Set(getBlockItemIds(payload));
  }

  return new Set(
    payload.capsules
      .filter((capsule) => capsule.format === "swipe")
      .flatMap((capsule) => capsule.itemIds),
  );
}

/**
 * The net score of a block's own answers on its net-scored statements. Blank statements count for
 * neither side; null means none answered or none net-scored, rather than a measured zero.
 */
export async function getNetScore({
  answers,
  block,
  db: client = db,
  userId,
}: {
  answers: readonly { id: string; itemId: string | null }[];
  block: StudySessionBlock;
  db?: TransactionClient;
  userId: string;
}): Promise<number | null> {
  const netItemIds = getNetScoredItemIds(block);

  const attemptIds = answers.flatMap(({ id, itemId }) =>
    itemId && netItemIds.has(itemId) ? [id] : [],
  );

  const attempts =
    attemptIds.length > 0
      ? await client.query.attempts.findMany({
          columns: { answer: true, isCorrect: true },
          where: { id: { in: [...attemptIds] }, userId },
        })
      : [];

  if (attempts.length === 0) {
    return null;
  }

  const right = attempts.filter((attempt) => attempt.isCorrect).length;
  const blank = attempts.filter((attempt) => !attempt.isCorrect && isBlankAnswer(attempt.answer));

  return right - (attempts.length - right - blank.length);
}
