import "server-only";
import { type OpenedCompany } from "@/components/app/company-context";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { MAIN_URL } from "@zoonk/utils/url";

/** The company in the address, and what whoever asks for it is there. */
export async function openCompany(params: Promise<{ company: string }>): Promise<OpenedCompany> {
  const [{ company: address }, mine] = await Promise.all([params, getMyCompanies()]);

  if (!mine) {
    return { status: "signedOut" };
  }

  const current = mine.companies.find((company) => company.address === address);

  if (!current) {
    return { status: "notFound" };
  }

  const ownZoonkUrl = new URL("/login?next=%2Ftoday", MAIN_URL).toString();
  return { company: { ...mine, current, ownZoonkUrl }, status: "open" };
}
