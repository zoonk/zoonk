import { type TransactionClient, sql } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

type Leave = (tx: TransactionClient, userId: string) => Promise<void>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkCompanyLeaver: Leave | undefined;
}

/** Core knows companies and depends on this package, so an account's deletion can't call it itself. */
export function registerCompanyLeaver(leave: Leave): void {
  globalThis.zoonkCompanyLeaver = leave;
}

/** In the write that deletes them, which it never stops: what it couldn't do is undone alone, and we hear of it. */
export async function leaveCompanies(tx: TransactionClient, userId: string): Promise<void> {
  await tx.execute(sql`SAVEPOINT leave_companies`);

  const { error } = await safeAsync(async () => {
    if (!globalThis.zoonkCompanyLeaver) {
      throw new Error("Nobody registered what a company does without its owner");
    }

    await globalThis.zoonkCompanyLeaver(tx, userId);
  });

  if (error) {
    await tx.execute(sql`ROLLBACK TO SAVEPOINT leave_companies`);

    reportFailure("Somebody deleted their account, and a company they own may have no owner", {
      error,
      key: "ownerless-company",
    });
  }
}
