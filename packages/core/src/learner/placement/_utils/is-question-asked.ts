import { isLowGuessTap } from "../../_utils/placement-guess-rate";
import { type PlacementLoad } from "./load-placement-state";
import { type PlacementItem } from "./placement-items";

/**
 * The question to ask now. In a full Focus test, questions written since the learner's was shown may
 * have put another first, so an answer counts for any topic still open in it.
 */
export function isQuestionAsked({
  current,
  item,
}: {
  current: PlacementLoad;
  item: PlacementItem;
}): boolean {
  return (
    current.state.next?.itemId === item.id ||
    (isLowGuessTap(item) && current.focusTest?.answerableSkillIds.includes(item.skillId) === true)
  );
}
