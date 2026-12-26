import "server-only";
import { db, foundRow } from "@zoonk/db";
import { stillHere } from "../access/still-here";
import { everyCompanyDb } from "../access/system-db";
import { findLeft } from "../leaving/see-left";
import { findCompaniesThatListed } from "./_utils/find-by-domain";
import { readAccount } from "./_utils/read-account";

export type Door =
  /** The company put their email on its list, so a press lets them in. */
  | {
      company: { address: string; color: string | null; logo: string | null; name: string };
      status: "listed";
    }
  /** They worked there, and what they finished is still theirs to save. */
  | { status: "left" }
  /** Somebody has to say yes, or a day or a plan has to come. */
  | { companyId: string; status: "waits" };

/**
 * What stands between whoever is logged in and the pages of a company they were led to. Null for a company that has
 * nothing to do with them, which is the answer of one that doesn't exist.
 */
export async function findDoor(address: string): Promise<Door | null> {
  const account = await readAccount();

  if (!account) {
    return null;
  }

  const [listed, mine] = await Promise.all([
    findCompaniesThatListed(db, account),
    everyCompanyDb(db).query.teamsPeople.findFirst({
      columns: { organizationId: true },
      where: {
        ...stillHere(),
        NOT: { stays: { toDay: { isNull: true } } },
        company: { address },
        userId: account.id,
      },
    }),
  ]);

  const company = listed.find((one) => one.address === address);

  if (company) {
    const look = foundRow(
      await db.query.organizations.findFirst({
        columns: { logo: true, name: true },
        where: { id: company.organizationId },
      }),
    );

    return { company: { address, color: company.color, ...look }, status: "listed" };
  }

  if (mine) {
    return { companyId: mine.organizationId, status: "waits" };
  }

  const left = await findLeft({ address, userId: account.id });
  return left.length > 0 ? { status: "left" } : null;
}
