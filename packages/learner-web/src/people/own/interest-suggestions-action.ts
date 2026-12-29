"use server";

import { type InterestSuggestions } from "@zoonk/core/people/profile/contract";
import { getInterestSuggestions } from "@zoonk/core/people/profile/get-interest-suggestions";

export type InterestSuggestion = InterestSuggestions["suggestions"][number];

/** Read as the sheet opens, for them alone, and never with the page. */
export async function readInterestSuggestionsAction(): Promise<InterestSuggestion[]> {
  const result = await getInterestSuggestions();
  return result.status === "ready" ? result.suggestions : [];
}
