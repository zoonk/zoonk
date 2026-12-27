import { type TransactionClient, sql } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getCompanyLeaver } from "./company-leaver";

/** In the write that deletes them, which it never stops: what it couldn't do is undone alone, and we hear of it. */
export async function leaveCompanies(tx: TransactionClient, userId: string): Promise<void> {
  await tx.execute(sql`SAVEPOINT leave_companies`);

  const { error } = await safeAsync(async () => {
    const leave = getCompanyLeaver();

    if (!leave) {
      throw new Error("Nobody registered what a company does without its owner");
    }

    await leave(tx, userId);
  });

  if (error) {
    await tx.execute(sql`ROLLBACK TO SAVEPOINT leave_companies`);

    reportFailure("Somebody deleted their account, and a company they own may have no owner", {
      error,
      key: "ownerless-company",
    });
  }
}
