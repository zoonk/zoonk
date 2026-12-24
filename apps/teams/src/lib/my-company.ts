import "server-only";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { notFound, unauthorized } from "next/navigation";
import { type PlaceId, getPlaces, hasSettings } from "./places";

type CompanyParams = Promise<{ company: string }>;

/** What this person is at the company in the address. Null where they have no place. */
export async function getMyCompany(params: CompanyParams) {
  const [{ company: address }, mine] = await Promise.all([params, getMyCompanies()]);

  if (!mine) {
    unauthorized();
  }

  return mine.companies.find((company) => company.address === address) ?? null;
}

/** For a page the sidebar lists: whoever has no such page gets the answer of one that doesn't exist. */
export async function getMyPlace({ params, place }: { params: CompanyParams; place: PlaceId }) {
  const company = await getMyCompany(params);

  if (!company) {
    notFound();
  }

  const isListed =
    getPlaces(company).includes(place) || (place === "settings" && hasSettings(company));

  return isListed ? company : notFound();
}
