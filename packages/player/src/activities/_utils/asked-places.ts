import { getActivityRoundedAnswer } from "@zoonk/core/library/activities/activity-answers";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { createContext, use } from "react";

/** The decimals a practice's question reads at, for the turn that lets the learner play on after it. */
export const AskedPlacesContext = createContext<number | null>(null);

/** The decimals a reading keeps: its question's, or those of the question just answered with it. */
export function useAskedPlaces(content: ActivityStepContent): number | null {
  const asked = use(AskedPlacesContext);
  return getActivityRoundedAnswer(content)?.places ?? asked;
}
