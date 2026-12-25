import "server-only";
import { type ContractProduct, type Filter, type TransactionClient, db, desc } from "@zoonk/db";
import { listTeamsBillSettings } from "../teams/money/_utils/teams-bill-settings";
import { type Contract, describeContracts } from "./contract";

const DEFAULT_ZONE = "UTC";

/** The calendar each customer's days are counted on. */
export async function readTimeZones(
  client: TransactionClient,
  { organizationIds, product }: { organizationIds: readonly string[]; product: ContractProduct },
): Promise<(organizationId: string | null) => string> {
  const companies = product === "teams" ? await listTeamsBillSettings(client, organizationIds) : [];
  const zones = new Map(companies.map((one) => [one.organizationId, one.timeZone]));
  return (id) => (id && zones.get(id)) || DEFAULT_ZONE;
}

type Asked = { db?: TransactionClient; now: Date; product: ContractProduct };

async function readWhere(
  { db: client = db, now, product }: Asked,
  where: Filter<"organizationContracts">,
): Promise<Contract[]> {
  const rows = await client.query.organizationContracts.findMany({
    orderBy: (row) => [desc(row.startsOn), desc(row.createdAt), desc(row.id)],
    where: { ...where, product },
    with: { payments: true, subscription: { columns: { plan: true } } },
  });

  if (rows.length === 0) {
    return [];
  }

  const organizationIds = [...new Set(rows.flatMap((row) => row.organizationId ?? []))];
  const timeZoneOf = await readTimeZones(client, { organizationIds, product });
  return describeContracts(rows, { now, timeZoneOf });
}

/**
 * The only way to know anything about a contract: when it runs, where it stops, what's asked for it. A lint rule
 * keeps everything outside this folder from reading the rows, which say only what was agreed. The newest first.
 */
export function readContracts({
  organizationIds,
  ...asked
}: Asked & { organizationIds: readonly string[] }): Promise<Contract[]> {
  return organizationIds.length === 0
    ? Promise.resolve([])
    : readWhere(asked, { organizationId: { in: [...organizationIds] } });
}

/** What somebody we don't know yet asked for, for our team's list. */
export function readRequests(asked: Asked): Promise<Contract[]> {
  return readWhere(asked, { organizationId: { isNull: true }, state: "asked" });
}

/** Somebody asked to talk, whether or not it's a customer now. */
export async function readRequest(id: string, asked: Asked): Promise<Contract | null> {
  const [request] = await readWhere(asked, { id });
  return request ?? null;
}
