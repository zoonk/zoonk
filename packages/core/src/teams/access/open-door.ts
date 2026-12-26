import {
  type AnyPgColumn,
  type SQL,
  type TransactionClient,
  and,
  asc,
  count,
  max,
  min,
  sql,
  sum,
  tables,
} from "@zoonk/db";
import { type NewValues, type TeamsTable, findRelated, listKeys } from "@zoonk/db/teams-tables";
import { closeWhere, isPlain, matching } from "./matching";

type Tables = typeof tables;
export type TableOf<Name extends TeamsTable> = Tables[Name];
export type AnyTable = TableOf<TeamsTable>;

type Names = { [Name in TeamsTable as Tables[Name]["_"]["name"]]: Name };
export type NameOf<Table extends AnyTable> = Names[Table["_"]["name"]];

export type Saved = Promise<{ rowCount: number | null }>;
type Returns<Table extends AnyTable> = { returning: () => Promise<Table["$inferSelect"][]> };
type NewRow<Table extends AnyTable, Filled extends string> = Omit<Table["$inferInsert"], Filled>;

/** With no upsert: the row in the way could be another company's. */
export type Adding<Table extends AnyTable, Filled extends string = "organizationId"> = {
  values: (
    rows: NewRow<Table, Filled> | readonly NewRow<Table, Filled>[],
  ) => Returns<Table> & Saved & { onConflictDoNothing: () => Returns<Table> & Saved };
};

/** The door's own filter is on it already, so with no `where` it's every row the door reaches. */
export type Changing<Table extends AnyTable> = Returns<Table> &
  Saved & { where: (condition: SQL) => Returns<Table> & Saved };

export type Setting<Table extends AnyTable, Filled extends string = "organizationId"> = {
  set: (values: Omit<NewValues<Table>, Filled>) => Changing<Table>;
};

export type Reads<Name extends TeamsTable> = { query: Pick<TransactionClient["query"], Name> };

export type Counts<Name extends TeamsTable> = {
  $count: (table: TableOf<Name>, condition?: SQL) => Promise<number>;
};

type ColumnOf<Table extends AnyTable> = Extract<keyof Table["$inferSelect"], string>;

type Grouping<By extends string, Max extends string, Min extends string> = {
  by: readonly By[];
  /** The latest or the largest of a column in each group. */
  max?: Max;
  /** The first or the smallest of each. */
  min?: readonly Min[];
  sum?: string;
};

type Group<
  Table extends AnyTable,
  By extends ColumnOf<Table>,
  Max extends ColumnOf<Table>,
  Min extends ColumnOf<Table>,
> = Pick<Table["$inferSelect"], By> & {
  count: number;
  max: Table["$inferSelect"][Max] | null;
  min: { [Column in Min]: Table["$inferSelect"][Column] | null };
  sum: number;
};

export type Groups<Name extends TeamsTable> = {
  /** How many rows there are of each, since a `select` could read any other table too. */
  $groups: <
    Table extends TableOf<Name>,
    By extends ColumnOf<Table>,
    Max extends ColumnOf<Table> = never,
    Min extends ColumnOf<Table> = never,
  >(
    table: Table,
    grouping: Grouping<By, Max, Min> & { sum?: ColumnOf<Table> },
    condition?: SQL,
  ) => Promise<Group<Table, By, Max, Min>[]>;
};

export type Adds<Name extends TeamsTable> = {
  insert: <Table extends TableOf<Name>>(table: Table) => Adding<Table>;
};

export type Changes<Name extends TeamsTable> = {
  update: <Table extends TableOf<Name>>(table: Table) => Setting<Table>;
};

export type Deletes<Name extends TeamsTable> = {
  delete: <Table extends TableOf<Name>>(table: Table) => Changing<Table>;
};

export type Args = Record<string, unknown>;

/** Whose rows of one table a door opens. */
type Rule = {
  /** On every new row and every change, over whatever was sent. */
  filled: object;
  /** A `Filter` of that table. */
  filter: object;
  prepare?: (args: Args) => Args;
};

export type Rules = Readonly<Partial<Record<TeamsTable, Rule>>>;

export function both(filter: object, where: unknown): object {
  if (where === undefined) {
    return filter;
  }

  if (!isPlain(where)) {
    throw new TypeError("A read finds rows by a filter, not by SQL.");
  }

  return { AND: [filter, where] };
}

/** A filter as `query` takes it, for everything else. */
export function toCondition(name: TeamsTable, filter: object): SQL {
  const match = matching[name];
  return match(filter);
}

type Filtered = { where: (condition: SQL | undefined) => unknown };

/** On before anybody can run it, and still on under whatever they add. */
function keepTo<Query extends Filtered>(query: Query, filter: SQL): Query {
  const narrow = query.where.bind(query);
  narrow(filter);

  query.where = (condition) => {
    if (!condition) {
      throw new TypeError("This condition is empty. Leave `where` out to change every row.");
    }

    return narrow(and(filter, condition));
  };

  return query;
}

export type Runs = {
  findFirst: (args?: Args) => Promise<object | undefined>;
  findMany: (args?: Args) => Promise<object[]>;
};

type Changed = Saved & { where: (condition: SQL) => Saved };

type GroupRows = (
  table: AnyTable,
  grouping: Grouping<string, string, string>,
  condition?: SQL,
) => Promise<object[]>;

export type OpenDoor = {
  $count: (table: AnyTable, condition?: SQL) => Promise<number>;
  $groups: GroupRows;
  delete: (table: AnyTable) => Changed;
  insert: (table: AnyTable) => { values: (rows: object) => Saved };
  query: Record<TeamsTable, Runs>;
  update: (table: AnyTable) => { set: (values: object) => Changed };
};

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `rules` says which of them a door opens.
const NAMES = new Map(
  Object.entries(tables).map(([name, table]) => [table, name]),
) as unknown as ReadonlyMap<AnyTable, TeamsTable>;

export function findName(table: AnyTable): TeamsTable {
  const name = NAMES.get(table);

  if (!name) {
    throw new TypeError("No door opens that table.");
  }

  return name;
}

export function groupRows(tx: TransactionClient): GroupRows {
  return async (table, { by, max: top, min: firsts = [], sum: added }, condition) => {
    const find = (name: string): AnyPgColumn => {
      // oxlint-disable-next-line typescript/no-unsafe-assignment -- A table holds its columns by name.
      const column: AnyPgColumn | undefined = Reflect.get(table, name);

      if (!column) {
        throw new TypeError(`That table has no ${name}.`);
      }

      return column;
    };

    const groups = by.map((name) => [name, find(name)] as const);

    return tx
      .select({
        ...Object.fromEntries(groups),
        count: count(),
        ...(firsts.length > 0 && {
          min: Object.fromEntries(firsts.map((name) => [name, min(find(name))])),
        }),
        max: top === undefined ? sql`null` : max(find(top)),
        sum: added === undefined ? sql`0` : sql`coalesce(${sum(find(added))}, 0)`.mapWith(Number),
      })
      .from(table)
      .where(condition)
      .groupBy(...groups.map(([, column]) => column))
      .orderBy(...groups.map(([, column]) => column));
  };
}

type Row = Record<string, AnyPgColumn>;

function toList(sorted: unknown): unknown[] {
  return Array.isArray(sorted) ? sorted : [sorted];
}

/**
 * Two rows alike in what a list is sorted by come in either order, another one each time it's read. So every list ends on
 * what no two rows have alike, and one nobody sorted comes as its rows were made.
 */
function endOrder(name: string, orderBy: unknown): unknown {
  const keys = listKeys(name);

  if (typeof orderBy === "function") {
    return (row: Row, operators: unknown): unknown[] => [
      ...toList(Reflect.apply(orderBy, undefined, [row, operators])),
      ...keys.flatMap((key) => (row[key] ? [asc(row[key])] : [])),
    ];
  }

  const given = isPlain(orderBy) ? orderBy : {};
  const others = keys.filter((key) => !Object.hasOwn(given, key));
  return { ...given, ...Object.fromEntries(others.map((key) => [key, "asc"])) };
}

type Asked = { isList: boolean; name: string };

/** Rows a read brings along are found by the same meaning as the ones it asks for, and come in one order too. */
function closeArgs({ isList, name }: Asked, { orderBy, where, with: along, ...args }: Args): Args {
  return {
    ...args,
    ...((isList || orderBy !== undefined) && { orderBy: endOrder(name, orderBy) }),
    ...(where !== undefined && { where: isPlain(where) ? closeWhere(where) : where }),
    ...(along !== undefined && {
      with: isPlain(along)
        ? Object.fromEntries(
            Object.entries(along).map(([key, asked]) => [
              key,
              asked === true || isPlain(asked)
                ? closeArgs(findRelated(name, key), asked === true ? {} : asked)
                : asked,
            ]),
          )
        : along,
    }),
  };
}

/** One table's reads, of whatever company the filter is about. */
export function openTable(tx: TransactionClient, name: TeamsTable): Runs {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One type for the reads of any table.
  const reads = tx.query[name] as unknown as Runs;

  return {
    findFirst: (args = {}) => reads.findFirst(closeArgs({ isList: false, name }, args)),
    findMany: (args = {}) => reads.findMany(closeArgs({ isList: true, name }, args)),
  };
}

function listRules(rules: Rules): [TeamsTable, Rule][] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `Object.entries` types keys as text.
  return Object.entries(rules) as [TeamsTable, Rule][];
}

function addTo(tx: TransactionClient, table: AnyTable): { values: (rows: object[]) => Saved } {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One type for the rows of any table, checked by the door's.
  return tx.insert(table) as unknown as { values: (rows: object[]) => Saved };
}

/**
 * Drizzle's own methods on the tables in `rules` and no other, with each table's filter on them whether or not
 * anybody adds one. What could go around it isn't here: `select`, `execute` or a transaction of its own.
 */
export function openDoor(tx: TransactionClient, rules: Rules): OpenDoor {
  const find = (table: AnyTable) => {
    const name = findName(table);
    const rule = rules[name];

    if (!rule) {
      throw new TypeError(`This door doesn't open ${name}.`);
    }

    return { condition: () => toCondition(name, rule.filter), filled: rule.filled };
  };

  const openReads = (name: TeamsTable, { filter, prepare = (args) => args }: Rule): Runs => {
    const reads = openTable(tx, name);
    const keep = (args: Args) => ({ ...prepare(args), where: both(filter, args.where) });

    return {
      findFirst: (args = {}) => reads.findFirst(keep(args)),
      findMany: (args = {}) => reads.findMany(keep(args)),
    };
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A door's type names no table its rules leave out.
  const query = Object.fromEntries(
    listRules(rules).map(([name, rule]) => [name, openReads(name, rule)]),
  ) as Record<TeamsTable, Runs>;

  return {
    $count: (table, condition) => tx.$count(table, and(find(table).condition(), condition)),
    $groups: (table, grouping, condition) =>
      groupRows(tx)(table, grouping, and(find(table).condition(), condition)),
    delete: (table) => keepTo(tx.delete(table), find(table).condition()),
    insert: (table) => {
      const { filled } = find(table);

      return {
        values: (rows) =>
          addTo(tx, table).values([rows].flat().map((row) => ({ ...row, ...filled }))),
      };
    },
    query,
    update: (table) => {
      const { condition, filled } = find(table);

      return {
        set: (values) => keepTo(tx.update(table).set({ ...values, ...filled }), condition()),
      };
    },
  };
}
