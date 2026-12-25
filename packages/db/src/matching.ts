import { type RelationsFilter, type SQL, relationsFilterToSQL, sql } from "drizzle-orm";
import { relations } from "./tables/relations";

type Relations = typeof relations;
type Name = keyof Relations;

/** A filter `db.query` takes for a table, and `matching` for everything else. */
export type Filter<Table extends Name> = RelationsFilter<Relations[Table], Relations>;

type Matching = { [Table in Name]: (filter: Filter<Table>) => SQL };

function toCondition(name: Name, filter: object): SQL {
  const { relations: tableRelations, table } = relations[name];
  // oxlint-disable-next-line unicorn/no-useless-undefined -- Drizzle's type asks for its optional subqueries.
  const condition = relationsFilterToSQL(table, filter, tableRelations, relations, undefined).sql;

  if (!condition) {
    throw new Error(`This filter on ${name} matches every row`);
  }

  return sql.join(condition);
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `Object.keys` types keys as text.
const names = Object.keys(relations) as Name[];

/**
 * `matching.goals({ userId })`: the filter `db.query` takes, as a condition for `update`, `delete`,
 * `select` and `$count`. A filter with no condition is refused, so a write never reaches every row by
 * accident. One function per table, because a generic one makes TypeScript check a nested filter again
 * at every level, which ran out of memory.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One entry for each name above.
export const matching = Object.fromEntries(
  names.map((name) => [name, (filter: object) => toCondition(name, filter)]),
) as unknown as Matching;
