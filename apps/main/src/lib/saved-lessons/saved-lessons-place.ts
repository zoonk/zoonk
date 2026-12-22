"use client";

import { type LearnerSummaryPlaces } from "@zoonk/core/learner/summary/learner-summary-contract";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { getMenu } from "@zoonk/learner-web/lib/menu";

/**
 * The places the frame lists: the summary's, with Your lessons while it's the page shown, as on
 * iOS and Android: removing the last save there takes the place away once the learner leaves.
 */
export function useListedPlaces(places: LearnerSummaryPlaces): LearnerSummaryPlaces {
  const shown = usePathname() === getMenu("lessons").url;
  return shown && !places.lessons ? { ...places, lessons: true } : places;
}
