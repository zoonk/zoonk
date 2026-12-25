import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { after } from "next/server";
import { inTurn } from "../../_utils/in-turn";
import { everyCompanyDb } from "../access/system-db";
import { keepOwned } from "./keep-owned";

/**
 * Whoever deletes their account can't be charged for a company nobody can stop. This only reads which companies they
 * are in: what happens there waits until the account is gone, so a deletion that fails changes nothing, and one that
 * works never waits for a company. Our hourly job does what this couldn't.
 */
export async function leaveTeams(tx: TransactionClient, userId: string): Promise<void> {
  const mine = await everyCompanyDb(tx).query.teamsPeople.findMany({
    columns: { organizationId: true },
    where: { userId },
  });

  const companies = new Set(mine.map(({ organizationId }) => organizationId));

  if (companies.size > 0) {
    after(() => inTurn(companies, (organizationId) => keepOwned(organizationId)));
  }
}
