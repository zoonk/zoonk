"use client";

import { useShareLink } from "../_utils/use-share-link";
import { toWholeUrl } from "../_utils/whole-url";
import { usePlanScreen } from "./plan-context";

/** Whoever opens the link sees only the subject and the plan's shape. */
export function useSharePlan() {
  const { goal, shareHref } = usePlanScreen();
  const share = useShareLink();

  return () => share({ title: goal.displayName, url: toWholeUrl(shareHref) });
}
