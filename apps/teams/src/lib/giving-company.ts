import "server-only";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { cookies } from "next/headers";
import { LAST_COMPANY_COOKIE } from "./company-paths";

/** `isOneOfMany`: they belong to more than one, so a press that goes to it says which. */
export type GivingCompany = { address: string; isOneOfMany: boolean; name: string };

export async function findGivingCompany(): Promise<GivingCompany | null> {
  const [mine, sent] = await Promise.all([getMyCompanies(), cookies()]);
  const theirs = mine?.companies.filter(({ role }) => role !== "learns") ?? [];
  const last = sent.get(LAST_COMPANY_COOKIE)?.value;
  const company = theirs.find(({ address }) => address === last) ?? theirs[0];

  return company
    ? {
        address: company.address,
        isOneOfMany: (mine?.companies.length ?? 0) > 1,
        name: company.name,
      }
    : null;
}
