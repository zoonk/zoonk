import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type FindProductPagesParams,
  findProductPages,
} from "@zoonk/ai/tasks/research/find-product-pages";
import { type ResearchAnalytics } from "../sources/research-analytics";

/** The goal's courses wait on research, so its calls run at the learner's tier by default. */
const learnerTier = chooseServiceTier({ wait: "learner" });

export async function searchProductPages({
  serviceTier = learnerTier,
  ...input
}: FindProductPagesParams & { analytics: ResearchAnalytics }) {
  const { data } = await findProductPages({ ...input, serviceTier });
  return data;
}
