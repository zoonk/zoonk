import { type OrganizationContract } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/** A trial made already over: whoever opened the school had their days with another. */
export function isWithoutDays({
  endsOn,
  startsOn,
}: Pick<OrganizationContract, "endsOn" | "startsOn">): boolean {
  return startsOn !== null && startsOn.getTime() === endsOn?.getTime();
}

export async function hadNoDays(db: SchoolsDb, subscriptionId: string | null): Promise<boolean> {
  const contract = subscriptionId
    ? await db.query.organizationContracts.findFirst({
        columns: { endsOn: true, startsOn: true },
        where: { subscriptionId },
      })
    : undefined;

  return contract !== undefined && isWithoutDays(contract);
}
