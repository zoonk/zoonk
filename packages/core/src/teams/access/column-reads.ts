import { type Filter, type SQL } from "@zoonk/db";
import { type TeamsColumn, type TeamsRow, type TeamsTable } from "@zoonk/db/teams-tables";
import { type Where, isPlain } from "./matching";
import { type Args, type Runs, type TableOf } from "./open-door";

/** Conditions on columns alone: one on a relation would answer questions about somebody else. */
export type ColumnFilter<
  Name extends TeamsTable,
  Column extends TeamsColumn<Name> = TeamsColumn<Name>,
> = Pick<Filter<Name>, Column> & {
  AND?: ColumnFilter<Name, Column>[];
  NOT?: ColumnFilter<Name, Column>;
  OR?: ColumnFilter<Name, Column>[];
};

type ColumnArgs<Name extends TeamsTable, Column extends TeamsColumn<Name>> = {
  limit?: number;
  offset?: number;
  orderBy?:
    | Partial<Record<Column, "asc" | "desc">>
    | ((row: Pick<TableOf<Name>, Extract<Column, keyof TableOf<Name>>>) => SQL[]);
  where?: ColumnFilter<Name, Column>;
};

type Shown<Name extends TeamsTable, Column extends TeamsColumn<Name>> = Pick<
  TeamsRow<Name>,
  Column
>;

export type ColumnReads<
  Name extends TeamsTable,
  Column extends TeamsColumn<Name> = TeamsColumn<Name>,
> = {
  findFirst: (args?: ColumnArgs<Name, Column>) => Promise<Shown<Name, Column> | undefined>;
  findMany: (args?: ColumnArgs<Name, Column>) => Promise<Shown<Name, Column>[]>;
};

const JOINS = new Set(["AND", "NOT", "OR"]);

function refuse(name: string): never {
  throw new TypeError(`\`${name}\` isn't shown here.`);
}

/** The types say it first. This is for whatever got past them. */
export function keepToColumns(where: unknown, columns: ReadonlySet<string>): Where {
  if (!isPlain(where)) {
    return refuse("SQL");
  }

  for (const [key, value] of Object.entries(where)) {
    if (JOINS.has(key)) {
      [value].flat().forEach((one) => keepToColumns(one, columns));
    } else if (!columns.has(key)) {
      refuse(key);
    }
  }

  return where;
}

function sortBy(orderBy: unknown, columns: ReadonlySet<string>): unknown {
  if (typeof orderBy !== "function") {
    return keepToColumns(orderBy, columns);
  }

  return (row: object): unknown => {
    const shown = new Proxy(row, {
      get: (table, key): unknown =>
        typeof key === "string" && columns.has(key) ? Reflect.get(table, key) : refuse(String(key)),
    });

    const sorted: unknown = Reflect.apply(orderBy, undefined, [shown]);
    return sorted;
  };
}

/** `shows` is all that comes back, whatever is asked, and `by` all that a read finds or sorts by. */
export function openColumns(
  reads: Runs,
  { by, shows }: { by: readonly string[]; shows: readonly string[] },
): Runs {
  const allowed = new Set(by);

  const keep = ({ limit, offset, orderBy, where, ...others }: Args): Args => {
    const [other] = Object.keys(others);

    return other
      ? refuse(other)
      : {
          columns: Object.fromEntries(shows.map((column) => [column, true])),
          ...(limit !== undefined && { limit }),
          ...(offset !== undefined && { offset }),
          ...(orderBy !== undefined && { orderBy: sortBy(orderBy, allowed) }),
          ...(where !== undefined && { where: keepToColumns(where, allowed) }),
        };
  };

  return {
    findFirst: (args = {}) => reads.findFirst(keep(args)),
    findMany: (args = {}) => reads.findMany(keep(args)),
  };
}
