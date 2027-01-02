import "server-only";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { notFound, unauthorized } from "next/navigation";
import { getCompanyPath } from "./company-paths";
import { type PlaceId, getPlaces, runsCompany } from "./places";

type CompanyParams = Promise<{ company: string }>;

/** Null where they have no place. */
export async function getMyCompany(params: CompanyParams) {
  const [{ company: address }, mine] = await Promise.all([params, getMyCompanies()]);

  if (!mine) {
    unauthorized();
  }

  return mine.companies.find((company) => company.address === address) ?? null;
}

/**
 * For a page the sidebar lists: whoever has no such page gets the answer of one that doesn't exist. Whoever only learns
 * had Courses once, and what it showed them is on their Home.
 */
export async function getMyPlace({ params, place }: { params: CompanyParams; place: PlaceId }) {
  const company = await getMyCompany(params);

  if (!company) {
    notFound();
  }

  const isListed =
    getPlaces(company).includes(place) || (place === "settings" && runsCompany(company));

  if (isListed) {
    return company;
  }

  return place === "courses"
    ? redirect({ href: getCompanyPath(company.address), locale: await getAppLocale() })
    : notFound();
}
