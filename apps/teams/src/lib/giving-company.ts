import "server-only";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { cookies } from "next/headers";
import { LAST_COMPANY_COOKIE } from "./company-paths";

export async function findGivingCompany(): Promise<string | null> {
  const [mine, sent] = await Promise.all([getMyCompanies(), cookies()]);
  const theirs = mine?.companies.filter(({ role }) => role !== "learns") ?? [];
  const last = sent.get(LAST_COMPANY_COOKIE)?.value;
  const company = theirs.find(({ address }) => address === last) ?? theirs[0];
  return company?.address ?? null;
}
