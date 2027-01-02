import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { TEAMS_COMPANY_TABLES, TEAMS_OWN_TABLES, type TeamsTable } from "@zoonk/db/teams-tables";
import { type CountsTeam, openTeamCount } from "./count-team";
import { type FindsEarlier, openEarlierRows } from "./earlier-rows";
import {
  type Adds,
  type Changes,
  type Counts,
  type Deletes,
  type Groups,
  type Reads,
  type Rules,
  groupRows,
  openDoor,
  openTable,
} from "./open-door";
import { type FindsLooks, openLooks } from "./open-looks";

const TABLES: readonly TeamsTable[] = [...TEAMS_COMPANY_TABLES, ...TEAMS_OWN_TABLES];

export type SystemDb = Adds<TeamsTable> &
  Changes<TeamsTable> &
  Counts<TeamsTable> &
  CountsTeam &
  Deletes<TeamsTable> &
  FindsEarlier &
  FindsLooks &
  Groups<TeamsTable> &
  Reads<TeamsTable>;

/**
 * Both kinds of table, of one company. Only the files the lint rule `zoonk/teams-doors` names may open it:
 * what joins a person's own to the company's, and what nobody asked for by hand.
 */
export function systemDb(tx: TransactionClient, organizationId: string): SystemDb {
  const whose = { organizationId };

  const rules: Rules = Object.fromEntries(
    TABLES.map((name) => [name, { filled: whose, filter: whose }]),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Every table its type names is in `rules`.
  return {
    ...openDoor(tx, rules),
    ...openEarlierRows(tx, organizationId),
    ...openLooks(tx, whose),
    ...openTeamCount(tx, organizationId),
  } as unknown as SystemDb;
}

type EveryCompanyDb = Groups<TeamsTable> & Reads<TeamsTable>;

/** To read what a sweep has to do. Each change then opens its own company. */
export function everyCompanyDb(tx: TransactionClient): EveryCompanyDb {
  const query = Object.fromEntries(TABLES.map((name) => [name, openTable(tx, name)]));

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What its type says of a group's columns.
  return { $groups: groupRows(tx), query } as unknown as EveryCompanyDb;
}
