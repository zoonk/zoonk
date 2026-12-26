"use server";

import { type CompanySearch, searchCompany } from "@zoonk/core/teams/search/search-company";
import { type Unchecked } from "@zoonk/utils/unchecked";

/** As somebody types. An action, so the words are never in an address. */
export async function searchCompanyAction(
  company: Unchecked<string>,
  search: Unchecked<string>,
): Promise<CompanySearch | null> {
  return typeof company === "string" && typeof search === "string"
    ? searchCompany({ company, search })
    : null;
}
