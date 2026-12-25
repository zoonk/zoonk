import "server-only";
import { type TeamsCompany, type TransactionClient } from "@zoonk/db";
import { everyCompanyDb } from "../../access/system-db";

/**
 * Companies whose people have this email domain: open, or closed because nobody was left to run them, which one of
 * those people can open again. One its owner closed stays closed.
 */
export async function findByDomain(
  client: TransactionClient,
  { address, workDomain }: { address?: string; workDomain: string | null },
): Promise<TeamsCompany[]> {
  if (!workDomain) {
    return [];
  }

  const found = await everyCompanyDb(client).query.teamsCompanies.findMany({
    orderBy: { createdAt: "asc" },
    where: { ...(address && { address }), emailDomain: workDomain },
    with: {
      history: {
        columns: { createdAt: true },
        limit: 1,
        orderBy: { createdAt: "desc" },
        where: { what: "closeOwnerless" },
      },
    },
  });

  return found.filter(
    ({ closedAt, history: [last] }) => !closedAt || (last && last.createdAt >= closedAt),
  );
}
