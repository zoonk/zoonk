import { type BlockPayload, getSavedQuestionIds } from "../../sessions/block-payload";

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
    return { id: itemId };
  }

  if (payload.checkpoint?.weeklyActivity !== "trickster") {
    return { itemId };
  }

  const stored = payload.checkpointAnswers.find((answer) => answer.itemId === itemId);
  return { id: { in: stored ? [stored.attemptId] : [] } };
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

  return payload.checkpoint?.weeklyActivity === "trickster"
    ? [stored]
    : [{ itemId: { in: itemIds } }, stored];
}
