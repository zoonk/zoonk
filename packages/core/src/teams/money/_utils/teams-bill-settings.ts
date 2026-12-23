import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { everyCompanyDb } from "../../access/system-db";

/** What a bill needs of its company. Nothing else of it, and nobody in it. */
export function listTeamsBillSettings(db: TransactionClient, organizationIds: readonly string[]) {
  return everyCompanyDb(db).teamsCompany.findMany({
    select: {
      aiLimitMicros: true,
      callsOn: true,
      chatsOn: true,
      closedAt: true,
      country: true,
      currency: true,
      helpOn: true,
      organizationId: true,
    },
    where: { organizationId: { in: [...organizationIds] } },
  });
}
