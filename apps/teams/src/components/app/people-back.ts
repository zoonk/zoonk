import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { getExtracted } from "next-intl/server";

/** Where a person's or a team's page goes back to: everybody, for whoever runs it, and their team for who leads one. */
export async function getPeopleBack({
  address,
  role,
}: Pick<MyCompany, "address" | "role">): Promise<{ href: string; label: string }> {
  const t = await getExtracted();

  return role === "runs" || role === "owns"
    ? { href: getCompanyPath(address, "/people"), label: t({ id: "coworkers", message: "People" }) }
    : {
        href: getCompanyPath(address, "/team"),
        label: t({ description: "The page of the team somebody leads.", message: "My team" }),
      };
}
