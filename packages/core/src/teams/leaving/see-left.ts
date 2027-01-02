import "server-only";
import { type Filter, db, desc, foundRow } from "@zoonk/db";
import { stillHere } from "../access/still-here";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { readAccount } from "../joining/_utils/read-account";
import { hasPasskey } from "./_utils/has-passkey";
import { listKept } from "./list-kept";

/** Whoever worked there and doesn't anymore. The latest first. */
export async function findLeft({ address, userId }: { address?: string; userId: string }) {
  const { query } = everyCompanyDb(db);

  const here = await query.teamsPeople.findMany({
    columns: { organizationId: true },
    where: { ...stillHere(), userId },
  });

  const where = {
    NOT: { organizationId: { in: here.map(({ organizationId }) => organizationId) } },
    approvedAt: { isNotNull: true },
    stays: { id: { isNotNull: true } },
    userId,
    ...(address && { company: { address } }),
  } satisfies Filter<"teamsPeople">;

  return query.teamsPeople.findMany({
    columns: { id: true, organizationId: true },
    orderBy: (row) => [desc(row.leftOn), desc(row.id)],
    where,
    with: { company: { columns: { address: true, color: true } } },
  });
}

/** Where `/c` leads whoever has no company now: the last one they left. */
export async function findLastLeft(): Promise<string | null> {
  const account = await readAccount();
  const [last] = account ? await findLeft({ userId: account.id }) : [];
  return last?.company.address ?? null;
}

/** Their certificates of a company they left, for as long as it keeps them, and nothing else of it. */
export async function seeLeft(
  address: string,
): Promise<{
  codes: string[];
  company: { color: string | null; logo: string | null; name: string };
  hasPasskey: boolean;
} | null> {
  const account = await readAccount();
  const rows = account ? await findLeft({ address, userId: account.id }) : [];
  const [last] = rows;

  if (!account || !last) {
    return null;
  }

  const { company, organizationId } = last;

  const [look, proofs, isKept] = await Promise.all([
    db.query.organizations
      .findFirst({ columns: { logo: true, name: true }, where: { id: organizationId } })
      .then(foundRow),
    systemDb(db, organizationId).query.teamsProofs.findMany({
      where: { personId: { in: rows.map(({ id }) => id) } },
    }),
    hasPasskey(account.id),
  ]);

  return {
    codes: listKept(proofs).map(({ code }) => code),
    company: { color: company.color, ...look },
    hasPasskey: isKept,
  };
}
