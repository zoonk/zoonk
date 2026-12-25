import "server-only";
import { type Filter, type SQL, type TransactionClient, matching, tables } from "@zoonk/db";
import { type SchoolArea } from "./areas";
import { type Grant } from "./grants";
import { type SchoolsDb } from "./in-schools";
import { type Listed, REACH_FILTERS, toScope } from "./reach-filters";
import { type SchoolFacts } from "./school-facts";

type Fields = NonNullable<Parameters<TransactionClient["select"]>[0]>;
type Table = (typeof tables)[Listed];

function selectRows<Selected extends Fields>({
  db,
  fields,
  table,
  where,
}: {
  db: SchoolsDb;
  fields: Selected;
  table: Table;
  where: SQL;
}) {
  return db.select(fields).from(table).where(where);
}

/**
 * The tables a list may read, already cut to what this person reaches: before paging, counting or
 * searching. A list gets this and no database, so it can't be made without it.
 */
export type SchoolReach = {
  [Name in Listed]: Pick<SchoolsDb["query"][Name], "findFirst" | "findMany"> & {
    count: (where?: Filter<Name>) => Promise<number>;
    /** For what's grouped or added up: `reach.enrollments.select({ … }, { … }).groupBy(…)`. */
    select: <Selected extends Fields>(
      fields: Selected,
      where?: Filter<Name>,
    ) => ReturnType<typeof selectRows<Selected>>;
  };
};

/** A function that takes one table's filter, called where only a name says which table it is. */
type Takes<Result> = {
  // oxlint-disable-next-line typescript/method-signature-style -- A property would refuse the other tables' filters.
  take(filter: object): Result;
}["take"];

/** Every way to read one table, cut to the rows that match any of the filters. */
function within({ db, filters, name }: { db: SchoolsDb; filters: object[]; name: Listed }) {
  const query: Record<"findFirst" | "findMany", Takes<unknown>> = db.query[name];
  const toCondition: Takes<SQL> = matching[name];
  // oxlint-disable-next-line import/namespace -- `Listed` names only tables there.
  const table: Table = tables[name];
  const reached = { OR: filters };
  const cut = (where?: object) => (where ? { AND: [reached, where] } : reached);

  return {
    count: (where?: object) => db.$count(table, toCondition(cut(where))),
    findFirst: (config?: { where?: object }) =>
      query.findFirst({ ...config, where: cut(config?.where) }),
    findMany: (config?: { where?: object }) =>
      query.findMany({ ...config, where: cut(config?.where) }),
    select: (fields: Fields, where?: object) =>
      selectRows({ db, fields, table, where: toCondition(cut(where)) }),
  };
}

export function getReach({
  area,
  db,
  grants,
  now,
  schools,
}: {
  area: SchoolArea;
  db: SchoolsDb;
  grants: readonly Grant[];
  now: Date;
  schools: readonly SchoolFacts[];
}): SchoolReach {
  const scope = toScope({ area, grants, now, schools });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `Object.keys` types keys as text.
  const names = Object.keys(REACH_FILTERS) as Listed[];

  const reached = names.map((name) => [
    name,
    within({ db, filters: REACH_FILTERS[name](scope), name }),
  ]);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same methods, with one more condition.
  return Object.fromEntries(reached) as SchoolReach;
}
