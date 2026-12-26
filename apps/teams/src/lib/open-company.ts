import "server-only";
import { type OpenedCompany } from "@/components/app/company-context";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { findDoor } from "@zoonk/core/teams/joining/find-door";
import { isServerNew } from "./is-server-new";
import { OWN_ZOONK_URL } from "./own-zoonk";

export async function openCompany(params: Promise<{ company: string }>): Promise<OpenedCompany> {
  const [{ company: address }, mine] = await Promise.all([params, getMyCompanies()]);

  if (!mine) {
    return { status: "signedOut" };
  }

  const current = mine.companies.find((company) => company.address === address);

  if (!current) {
    return { status: (await findDoor(address)) ? "outside" : "notFound" };
  }

  return {
    company: { ...mine, current, ownZoonkUrl: OWN_ZOONK_URL },
    isServerNew: isServerNew(),
    status: "open",
  };
}
