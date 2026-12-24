import { DASHBOARD_PATHS } from "../brands/sites/dashboard-paths";
import { siteUrl } from "../brands/sites/site-url";
import { getBillingPath } from "../teams/money/billing-paths";
import { getTeamsUrl } from "../teams/teams-url";
import { type CompanyEditor } from "./get-company-editor";

/** Where a tool that was refused sends a person: what the company pays, or the changes that wait for them. */
export function getCompanyPageUrl(
  { product, slug }: Pick<CompanyEditor, "product" | "slug">,
  page: "bill" | "changes",
): string {
  if (product === "teams") {
    // Its changes wait among its courses.
    return getTeamsUrl(page === "bill" ? getBillingPath(slug) : `/c/${slug}/courses`);
  }

  return siteUrl({
    path: page === "bill" ? DASHBOARD_PATHS.billing : DASHBOARD_PATHS.changes,
    slug,
  });
}
