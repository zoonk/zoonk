import { type Filter } from "@zoonk/db";

/**
 * One staff still have to look at. A retired question keeps its flag, which counts again if staff
 * bring the question back.
 */
export const OPEN_REVIEW_FLAG = {
  NOT: { item: { retiredAt: { isNotNull: true } } },
  status: "open",
} satisfies Filter<"contentReviewFlags">;
