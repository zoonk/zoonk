import { type PlacementLoad } from "./load-placement-state";

/**
 * The question to ask now. In a full Focus test, questions written since the learner's was shown may
 * have put another first, so it takes an answer to any question it could still ask.
 */
export function isQuestionAsked({
  current,
  itemId,
}: {
  current: PlacementLoad;
  itemId: string;
}): boolean {
  return (
    current.state.next?.itemId === itemId ||
    current.focusTest?.answerableItemIds.includes(itemId) === true
  );
}
