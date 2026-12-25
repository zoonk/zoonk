import { LIBRARY_BANK } from "../../library/items/question-bank";
import { loadPracticeItems } from "../_utils/load-practice";

type PracticeRequest = Parameters<typeof loadPracticeItems>[0];

export function loadLibraryPractice(
  request: Partial<PracticeRequest> &
    Pick<PracticeRequest, "maxMinutes" | "now" | "skillIds" | "userId">,
) {
  return loadPracticeItems({
    bank: LIBRARY_BANK,
    difficultyBias: "standard",
    examBlueprintId: null,
    excludeItemIds: new Set(),
    field: null,
    picks: [1],
    typed: false,
    ...request,
  });
}
