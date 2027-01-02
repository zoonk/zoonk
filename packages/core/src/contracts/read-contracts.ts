import "server-only";
import {
  type ContractProduct,
  type Filter,
  type TransactionClient,
  db,
  desc,
  sql,
} from "@zoonk/db";
import { listTeamsBillSettings } from "../teams/money/_utils/teams-bill-settings";
import { type Contract, PRODUCT_CONTRACTS, describeContracts } from "./contract";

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
  if (product === "brands") {
    return () => OPEN;
  }

  if (product === "schools") {
    const schools = await client.query.schools.findMany({
      columns: { id: true, timeZone: true },
      where: { id: { in: [...organizationIds] } },
    });

    const zones = new Map(schools.map(({ id, timeZone }) => [id, timeZone]));
    return (id) => ({ ...OPEN, timeZone: (id && zones.get(id)) || OPEN.timeZone });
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

function findRows({ db: client = db, product }: Asked, where: Filter<"organizationContracts">) {
  return client.query.organizationContracts.findMany({
    orderBy: (row) => [desc(row.startsOn), desc(row.createdAt), desc(row.id)],
    where: { ...where, product },
    with: { payments: true, subscription: { columns: { plan: true } } },
  });
}

/** Somebody else's that take the place of one of theirs, also once they're no longer in the same network. */
function findReplacing(asked: Asked, organizationIds: string[]) {
  return findRows(asked, {
    RAW: (row) =>
      sql`${row.replacesIds} && ARRAY(SELECT id FROM subscriptions WHERE reference_id = ANY(${sql.param(organizationIds)}::uuid[]))`,
    organizationId: { notIn: organizationIds },
    state: "agreed",
  });
}

async function readWhere(
  asked: Asked,
  where: Filter<"organizationContracts">,
): Promise<Contract[]> {
  const rows = await findRows(asked, where);

  if (rows.length === 0) {
    return [];
  }

  const { db: client = db, now, product } = asked;
  const organizationIds = [...new Set(rows.flatMap((row) => row.organizationId ?? []))];
  const calendarOf = await readCalendars(client, { organizationIds, product });
  return describeContracts(rows, { calendarOf, now });
}

/**
 * The only way to know anything about a contract: when it runs, where it stops, what's asked for it. A lint rule
 * keeps everything outside this folder from reading the rows, which say only what was agreed. The newest first.
 */
export async function readContracts({
  organizationIds,
  ...asked
}: Asked & { organizationIds: readonly string[] }): Promise<Contract[]> {
  if (organizationIds.length === 0) {
    return [];
  }

  const { db: client = db, now, product } = asked;
  const ids = [...organizationIds];

  const [own, replacing, calendarOf] = await Promise.all([
    findRows(asked, { organizationId: { in: ids } }),
    PRODUCT_CONTRACTS[product].coversOthers ? findReplacing(asked, ids) : [],
    readCalendars(client, { organizationIds, product }),
  ]);

  return describeContracts([...own, ...replacing], { calendarOf, now }).slice(0, own.length);
}

/** Every customer's and whoever asked, for a list or a job that goes through all of them. */
export function readEveryContract(asked: Asked): Promise<Contract[]> {
  return readWhere(asked, {});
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
