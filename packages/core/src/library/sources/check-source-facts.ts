import "server-only";
import { type ServiceTier, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type CitedFact,
  checkCitedFacts,
  getCitedFactCheckModels,
} from "@zoonk/ai/tasks/research/check-cited-facts";
import { type ResearchAnalytics } from "./research-analytics";

type SourceFactCheck = { analytics: ResearchAnalytics; facts: CitedFact[] } & (
  | { serviceTier: ServiceTier | undefined }
  | { privateInput: boolean; readerModel: string }
);

export function checkSourceFacts({ analytics, facts, ...review }: SourceFactCheck) {
  const options =
    "readerModel" in review
      ? {
          ...getCitedFactCheckModels(review.readerModel),
          libraryInput: !review.privateInput,
          serviceTier: chooseServiceTier({ wait: "soon" }),
        }
      : { serviceTier: review.serviceTier };

  return checkCitedFacts({ analytics, facts, ...options });
}
