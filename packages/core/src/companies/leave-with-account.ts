import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { leaveBrands } from "../brands/team/leave-with-account";
import { leaveTeams } from "../teams/people/leave-with-account";

/**
 * Somebody can own a page of Brands and a company of Teams, and each is settled by its own rules. A read that fails
 * for one undoes only itself, so the other still leaves, and then we hear of it.
 */
export async function leaveEveryCompany(tx: TransactionClient, userId: string): Promise<void> {
  const brands = await safeAsync(() => tx.transaction((own) => leaveBrands(own, userId)));
  const teams = await safeAsync(() => tx.transaction((own) => leaveTeams(own, userId)));
  const errors = [brands.error, teams.error].filter((error) => error !== null);

  if (errors.length > 0) {
    throw new AggregateError(errors, "What somebody owned wasn't read as they left");
  }
}
