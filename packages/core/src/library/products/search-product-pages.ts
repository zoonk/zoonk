import "server-only";
import { type ServiceTier, chooseServiceTier } from "@zoonk/ai/provider-options";
import { findProductPages } from "@zoonk/ai/tasks/research/find-product-pages";
import { type ProductHints } from "@zoonk/ai/tasks/research/source-research-plan";
import { type ResearchAnalytics } from "../sources/research-analytics";

/** The goal's courses wait on research, so its calls run at the learner's tier by default. */
const learnerTier = chooseServiceTier({ wait: "learner" });

export async function searchProductPages({
  analytics,
  hints,
  knownWebsite,
  officialDomains,
  serviceTier = learnerTier,
  unreachable,
}: {
  analytics: ResearchAnalytics;
  hints: ProductHints;
  knownWebsite?: string;
  officialDomains: string[];
  serviceTier?: ServiceTier;
  /** Hosts whose pages research couldn't open, so search looks on the maker's other sites. */
  unreachable?: string[];
}) {
  const { data } = await findProductPages({
    analytics,
    hints,
    knownWebsite,
    officialDomains,
    serviceTier,
    unreachable,
  });

  return data;
}
