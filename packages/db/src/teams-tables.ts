import { type Relation, getColumns } from "drizzle-orm";
import { type PgTable, type PgUpdateSetSource, getTableConfig } from "drizzle-orm/pg-core";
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

const ANY: Readonly<
  Record<string, { relations: Readonly<Record<string, Relation>>; table: PgTable }>
> = relations;

const KEYS = new Map<string, readonly string[]>();

function findKeys(name: string): readonly string[] {
  const table = ANY[name]?.table;

  if (!table) {
    throw new TypeError(`There's no table ${name}.`);
  }

  const { primaryKeys } = getTableConfig(table);
  const keys = new Set(primaryKeys.flatMap(({ columns }) => columns.map((column) => column.name)));

  return Object.entries(getColumns(table)).flatMap(([key, column]) =>
    column.primary || keys.has(column.name) ? [key] : [],
  );
}

/**
 * What no two rows of a table have alike, by the names its columns go by here. Found once for each table: Drizzle puts
 * its whole description together again each time, and every read asks.
 */
export function listKeys(name: string): readonly string[] {
  const keys = KEYS.get(name) ?? findKeys(name);
  KEYS.set(name, keys);
  return keys;
}

/** The table a relation leads to, and whether it brings a list. */
export function findRelated(name: string, relation: string): { isList: boolean; name: string } {
  const found = ANY[name]?.relations[relation];

  if (!found) {
    throw new TypeError(`${name} has no ${relation}.`);
  }

  return { isList: found.relationType === "many", name: found.targetTableName };
}

/** What an update may set: a value, or SQL that works one out. */
export type NewValues<Table extends Tables[TeamsTable]> = PgUpdateSetSource<Table>;
