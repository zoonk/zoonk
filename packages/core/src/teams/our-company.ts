import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { ZOONK_TEAMS_SLUG } from "./zoonk-company";

/**
 * Zoonk's own company. A migration makes it, so it's there before anybody opens the app, and one that's missing
 * is ours to fix. Whoever asked goes on without our courses.
 */
export async function findOurCompany(tx: TransactionClient = db): Promise<string | null> {
  const ours = await tx.query.organizations.findFirst({
    columns: { id: true },
    where: { slug: ZOONK_TEAMS_SLUG },
  });

  if (!ours) {
    reportFailure("Zoonk's own Teams company is missing");
  }

  return ours?.id ?? null;
}
