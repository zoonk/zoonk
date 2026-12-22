import { listSharedCompanies } from "@zoonk/core/brands/following/company-sharing";
import { SharedCompaniesSection } from "@zoonk/learner-web/brands/shared-companies-section";

export async function SharedCompanies() {
  const shared = await listSharedCompanies();

  return shared.status === "ready" && shared.companies.length > 0 ? (
    <SharedCompaniesSection companies={shared.companies} />
  ) : null;
}
