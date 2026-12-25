import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getCurrentSectionMoves } from "./section-moves";

/** Whether the last question's own limit, which a review lifts, ran out before the mock was closed. */
export function hasExpiredFinalQuestion(view: MockView): boolean {
  const { current } = view;
  const last = current?.questions.at(-1);

  if (!current || !last) {
    return false;
  }

  const { itemSeconds } = getCurrentSectionMoves({
    answered: false,
    changed: [],
    position: current.resume,
    reached: current.resume,
    view,
  });

  const spentMs = current.drafts.find((draft) => draft.itemId === last.itemId)?.durationMs ?? 0;
  return itemSeconds !== null && spentMs >= itemSeconds * MS_PER_SECOND;
}
