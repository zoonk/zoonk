"use client";

import { activityRenderers } from "./activity-registry";
import { type AnyActivityCheckedProps } from "./activity-renderer";

/** Whether a board's check has words for Explain beyond the bar's one reason. */
export function activityExplains(checked: AnyActivityCheckedProps): boolean {
  return activityRenderers[checked.content.template].explains(checked);
}

export function ActivityExplain(checked: AnyActivityCheckedProps) {
  const { Explain } = activityRenderers[checked.content.template];
  return activityExplains(checked) ? <Explain {...checked} /> : null;
}
