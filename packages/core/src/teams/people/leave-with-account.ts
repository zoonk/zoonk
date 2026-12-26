import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { settleOnceGone } from "../../companies/settle-once-gone";
import { everyCompanyDb } from "../access/system-db";
import { keepOwned } from "./keep-owned";

/**
 * Whoever deletes their account can't be charged for a company nobody can stop. This only reads which companies they
 * are in, whatever their role, since each has to forget the account.
 */
export async function leaveTeams(tx: TransactionClient, userId: string): Promise<void> {
  const mine = await everyCompanyDb(tx).query.teamsPeople.findMany({
    columns: { organizationId: true },
    where: { userId },
  });

  settleOnceGone(new Set(mine.map(({ organizationId }) => organizationId)), keepOwned);
}
