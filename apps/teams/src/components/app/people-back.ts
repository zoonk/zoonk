import { getCompanyPath } from "@/lib/company-paths";
import { runsCompany } from "@/lib/places";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { getExtracted } from "next-intl/server";

export async function getPeopleBack({
  address,
  role,
}: Pick<MyCompany, "address" | "role">): Promise<{ href: string; label: string }> {
  const t = await getExtracted();

  return runsCompany({ role })
    ? { href: getCompanyPath(address, "/people"), label: t({ id: "coworkers", message: "People" }) }
    : {
        href: getCompanyPath(address, "/team"),
        label: t({ description: "The page of the team somebody leads.", message: "My team" }),
      };
}
