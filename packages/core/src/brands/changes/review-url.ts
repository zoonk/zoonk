import { MAIN_URL } from "@zoonk/utils/url";
import { getProposalUrl } from "../../teams/proposals/proposal-url";

/**
 * The one address where a company's changes are read and approved, whatever tool proposed them. A team's are read
 * with who gets them, in Teams.
 */
export function getReviewUrl(
  asked: { batchId: string } & (
    | { product: "brands" }
    | {
        product: "teams";
        /** What the company's own pages carry in their address. */
        slug: string;
      }
  ),
): string {
  const { batchId } = asked;

  return asked.product === "teams"
    ? getProposalUrl({ address: asked.slug, id: batchId })
    : new URL(`/approve/changes/${batchId}`, MAIN_URL).toString();
}
