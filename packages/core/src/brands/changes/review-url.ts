import { MAIN_URL } from "@zoonk/utils/url";
import { type CompanyProduct } from "../../companies/get-company-editor";
import { getProposalUrl } from "../../teams/proposals/proposal-url";

/**
 * The one address where a company's changes are read and approved, whatever tool proposed them. A team's are read
 * with who gets them, in Teams.
 */
export function getReviewUrl({
  batchId,
  organizationId,
  product,
}: {
  batchId: string;
  organizationId: string;
  product: CompanyProduct;
}): string {
  return product === "teams"
    ? getProposalUrl({ id: batchId, organizationId })
    : new URL(`/approve/changes/${batchId}`, MAIN_URL).toString();
}
