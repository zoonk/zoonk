import "server-only";
import { type TeamsCompany, type TransactionClient, asc } from "@zoonk/db";
import { everyCompanyDb } from "../../access/system-db";
import { type Account } from "./read-account";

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

export async function findCompaniesThatListed(
  client: TransactionClient,
  { email }: Pick<Account, "email">,
) {
  // The company said yes with it, and nobody has logged in as them.
  const people = await everyCompanyDb(client).query.teamsPeople.findMany({
    columns: { organizationId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      approvedAt: { isNotNull: true },
      company: { closedAt: { isNull: true } },
      email,
      leftOn: { isNull: true },
      userId: { isNull: true },
    },
    with: { company: { columns: { address: true, color: true } } },
  });

  return people.map(({ company, organizationId }) => ({ ...company, organizationId }));
}

/** Where they are now, or were: nobody asks to join what's theirs. */
export async function findTheirs(client: TransactionClient, userId: string): Promise<Set<string>> {
  const people = await everyCompanyDb(client).query.teamsPeople.findMany({
    columns: { id: true },
    where: { approvedAt: { isNotNull: true }, userId },
    with: { company: { columns: { address: true } } },
  });

  return new Set(people.map(({ company }) => company.address));
}
