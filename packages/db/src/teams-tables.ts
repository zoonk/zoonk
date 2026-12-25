import { getColumns } from "drizzle-orm";
import { type PgUpdateSetSource } from "drizzle-orm/pg-core";
import { relations } from "./tables/relations";
import { type tables } from "./index";

type Tables = typeof tables;
type TableName = keyof typeof relations;

/** A person's own, hung from their account: nothing a company reads may name one. */
export const TEAMS_OWN_TABLES = [
  "practiceLines",
  "practiceRuns",
  "teamsOwnAnswers",
  "teamsOwnParts",
  "teamsSavedLessons",
] as const;

export type TeamsOwnTable = (typeof TEAMS_OWN_TABLES)[number];
export type TeamsCompanyTable = Exclude<Extract<TableName, `teams${string}`>, TeamsOwnTable>;
export type TeamsTable = TeamsCompanyTable | TeamsOwnTable;

const ownNames: ReadonlySet<string> = new Set(TEAMS_OWN_TABLES);

export function isTeamsTable(name: string): name is TeamsTable {
  return isTeamsCompanyTable(name) || ownNames.has(name);
}

export function isTeamsCompanyTable(name: string): name is TeamsCompanyTable {
  return name.startsWith("teams") && Object.hasOwn(relations, name) && !ownNames.has(name);
}

export const TEAMS_COMPANY_TABLES: readonly TeamsCompanyTable[] = Object.keys(relations).filter(
  (name) => isTeamsCompanyTable(name),
);

export type TeamsRow<Name extends TeamsTable> = Tables[Name]["$inferSelect"];
export type TeamsColumn<Name extends TeamsTable> = Extract<keyof TeamsRow<Name>, string>;

export function listColumns(name: TeamsTable): string[] {
  return Object.keys(getColumns(relations[name].table));
}

/** What an update may set: a value, or SQL that works one out. */
export type NewValues<Table extends Tables[TeamsTable]> = PgUpdateSetSource<Table>;
