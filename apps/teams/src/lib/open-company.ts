import "server-only";
import { type CurrentCompany } from "@/components/app/company-context";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { MAIN_URL } from "@zoonk/utils/url";

/** The company in the address and what this person is there. Null for whoever has no place at it, or isn't signed in. */
export async function openCompany(
  params: Promise<{ company: string }>,
): Promise<CurrentCompany | null> {
  const [{ company: address }, mine] = await Promise.all([params, getMyCompanies()]);
  const current = mine?.companies.find((company) => company.address === address);
  const ownZoonkUrl = new URL("/login?next=%2Ftoday", MAIN_URL).toString();

  return mine && current ? { ...mine, current, ownZoonkUrl } : null;
}
