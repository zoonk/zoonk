import { type Filter } from "@zoonk/db";
import { type BlockPayload, getSavedQuestionIds } from "../../sessions/block-payload";
import { isTricksterDuel } from "../../sessions/brain-power";

/**
 * A fight or a block's closing practice counts only the answers it recorded: its questions can be
 * ones its stage's lessons, an earlier practice or an earlier fight already asked in the same session.
 */
export function countsOwnAnswersOnly(payload: BlockPayload): boolean {
  return payload.checkpoint ? isTricksterDuel(payload.checkpoint) : payload.ownsAnswers === true;
}

/** Deleted content clears an attempt's item relation; the block keeps which question it answered. */
export function restoreCheckpointAnswers<T extends { id: string; itemId: string | null }>({
  answers,
  payload,
}: {
  answers: readonly T[];
  payload: BlockPayload;
}): T[] {
  const saved = new Map(
    payload.checkpointAnswers.map(({ attemptId, itemId }) => [attemptId, itemId]),
  );

  for (const id of getSavedQuestionIds(payload)) {
    saved.set(id, id);
  }

  return answers.map((answer) => ({
    ...answer,
    itemId: answer.itemId ?? saved.get(answer.id) ?? null,
  }));
}

/** Already asked questions still count, even after their content disappears from the bank. */
export function getCheckpointQuestionCount({
  answeredItemIds,
  askableItemIds,
}: {
  answeredItemIds: Iterable<string>;
  askableItemIds: Iterable<string>;
}): number {
  return new Set([...answeredItemIds, ...askableItemIds]).size;
}

export function getSessionAttemptTarget(payload: BlockPayload, itemId: string) {
  if (getSavedQuestionIds(payload).includes(itemId)) {
    return { id: itemId } satisfies Filter<"attempts">;
  }

  if (!countsOwnAnswersOnly(payload)) {
    return { itemId } satisfies Filter<"attempts">;
  }

  const stored = payload.checkpointAnswers.find((answer) => answer.itemId === itemId);
  return { id: { in: stored ? [stored.attemptId] : [] } } satisfies Filter<"attempts">;
}

export function getAnswerTargets(payload: BlockPayload, itemIds: string[]) {
  const stored = {
    id: {
      in: [
        ...payload.checkpointAnswers.map((answer) => answer.attemptId),
        ...getSavedQuestionIds(payload),
      ],
    },
  };

  return (
    countsOwnAnswersOnly(payload) ? [stored] : [{ itemId: { in: [...itemIds] } }, stored]
  ) satisfies Filter<"attempts">[];
}
