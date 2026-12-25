import "server-only";
import { type ContractProduct, type Filter, type TransactionClient, db, desc } from "@zoonk/db";
import { listTeamsBillSettings } from "../teams/money/_utils/teams-bill-settings";
import { type Contract, describeContracts } from "./contract";

export type Closing = { closedAt: Date; openedAt: Date | null };

/** What a customer's days follow: the calendar they're counted on, and each time it closed, the first one first. */
export type Calendar = { closings: Closing[]; timeZone: string };

const OPEN: Calendar = { closings: [], timeZone: "UTC" };

/** A company of Teams that was deleted, or that nothing of ours knows, has no day of anything. */
const GONE: Calendar = { closings: [{ closedAt: new Date(0), openedAt: null }], timeZone: "UTC" };

/** It's written as moments, in turn: closed, opened, closed. */
const toClosings = (moments: readonly Date[]): Closing[] =>
  moments.flatMap((closedAt, index) =>
    index % 2 === 0 ? [{ closedAt, openedAt: moments[index + 1] ?? null }] : [],
  );

export async function readCalendars(
  client: TransactionClient,
  { organizationIds, product }: { organizationIds: readonly string[]; product: ContractProduct },
): Promise<(organizationId: string | null) => Calendar> {
  if (product !== "teams") {
    return () => OPEN;
  }

  const companies = await listTeamsBillSettings(client, organizationIds);

  const calendars = new Map(
    companies.map(({ closings, organizationId, timeZone }) => [
      organizationId,
      { closings: toClosings(closings), timeZone },
    ]),
  );

  return (id) => (id && calendars.get(id)) || GONE;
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
  const calendarOf = await readCalendars(client, { organizationIds, product });
  return describeContracts(rows, { now, timeZoneOf: (id) => calendarOf(id).timeZone });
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
