import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { TEAMS_COMPANY_MODELS, TEAMS_OWN_MODELS, type TeamsModel } from "@zoonk/db/teams-models";
import { type CountsTeam, openTeamCount } from "./count-team";
import { type TeamsReads, type TeamsWrites, openTable, toDelegateName } from "./door-table";
import { type FindsEarlier, openEarlierRows } from "./earlier-rows";

const MODELS: readonly TeamsModel[] = [...TEAMS_COMPANY_MODELS, ...TEAMS_OWN_MODELS];

export type SystemDb = CountsTeam &
  FindsEarlier & {
    [Model in TeamsModel as Uncapitalize<Model>]: TeamsReads<Model> & TeamsWrites<Model>;
  };

/**
 * Both kinds of table, of one company. Only the files the lint rule `zoonk/teams-doors` names may open it:
 * what joins a person's own to the company's, and what nobody asked for by hand.
 */
export function systemDb(tx: TransactionClient, organizationId: string): SystemDb {
  const tables = MODELS.map((model) => [
    toDelegateName(model),
    openTable({ filled: { organizationId }, filter: { organizationId }, model, tx }),
  ]);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One table for each model, with what its type names.
  return {
    ...Object.fromEntries(tables),
    ...openEarlierRows(tx, organizationId),
    ...openTeamCount(tx, organizationId),
  } as SystemDb;
}

type EveryCompanyDb = { [Model in TeamsModel as Uncapitalize<Model>]: TeamsReads<Model> };

/** To read what a sweep has to do. Each change then opens its own company. */
export function everyCompanyDb(tx: TransactionClient): EveryCompanyDb {
  return tx;
}
