import { type PageMissionStepKey } from "@zoonk/core/people/mission/contract";

/** One's own page with that one thing open. */
export function getPageStepHref(step: PageMissionStepKey): string {
  return `/page?do=${step}`;
}
