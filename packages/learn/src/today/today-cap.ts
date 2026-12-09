import { type Allowance } from "@zoonk/core/entitlements/contract";
import { findShownAllowance } from "../_components/allowance-item";

/**
 * The free lessons left, from three left, and the refusal once they're used up. Null for a learner
 * whose lessons have no cap to plan around.
 */
export function getLessonAllowance({ allowance }: { allowance: Allowance | null }) {
  return findShownAllowance({ allowance, kind: "lessonStart" });
}
