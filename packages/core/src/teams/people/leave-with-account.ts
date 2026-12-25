import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { inTurn } from "../../_utils/in-turn";
import { everyCompanyDb } from "../access/system-db";
import { keepOwned } from "./keep-owned";

/** One that fails is left to our hourly job, and never holds back the others. */
async function settleEach(organizationId: string): Promise<void> {
  const { error } = await safeAsync(() => keepOwned(organizationId));

  if (error) {
    reportFailure("A company whose owner deleted their account wasn't settled yet", {
      error,
      key: organizationId,
    });
  }
}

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
    after(() => inTurn(companies, settleEach));
  }
}
