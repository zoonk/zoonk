import { type TransactionClient } from "@zoonk/db";
import {
  type TeamsColumn,
  type TeamsModel,
  type TeamsRow,
  type TeamsWhere,
} from "@zoonk/db/teams-models";
import { type Where, openTable } from "./door-table";

type ColumnWhere<Model extends TeamsModel, Column extends TeamsColumn<Model>> = {
  [Key in Extract<Column, keyof TeamsWhere<Model>>]?: TeamsWhere<Model>[Key];
};

/** Conditions on columns alone: one on a relation would answer questions about somebody else. */
export type ScalarWhere<Model extends TeamsModel, Column extends TeamsColumn<Model>> = ColumnWhere<
  Model,
  Column
> & {
  AND?: readonly ScalarWhere<Model, Column>[];
  NOT?: readonly ScalarWhere<Model, Column>[];
  OR?: readonly ScalarWhere<Model, Column>[];
};

type ScalarArgs<Model extends TeamsModel, Column extends TeamsColumn<Model>> = {
  orderBy?: readonly Partial<Record<Column, "asc" | "desc">>[];
  skip?: number;
  take?: number;
  where?: ScalarWhere<Model, Column>;
};

type Shown<Model extends TeamsModel, Column extends TeamsColumn<Model>> = Pick<
  TeamsRow<Model>,
  Extract<Column, keyof TeamsRow<Model>>
>;

/** Reads of one table that bring back these columns and lead nowhere else. */
export type ScalarReads<
  Model extends TeamsModel,
  Column extends TeamsColumn<Model> = TeamsColumn<Model>,
> = {
  count: (args?: { where?: ScalarWhere<Model, Column> }) => Promise<number>;
  findFirst: (args?: ScalarArgs<Model, Column>) => Promise<Shown<Model, Column> | null>;
  findMany: (args?: ScalarArgs<Model, Column>) => Promise<Shown<Model, Column>[]>;
};

export function openScalarReads<Model extends TeamsModel, Column extends TeamsColumn<Model>>({
  columns,
  filter,
  model,
  tx,
}: {
  columns: readonly Column[];
  filter: Where;
  model: Model;
  tx: TransactionClient;
}): ScalarReads<Model, Column> {
  const select = Object.fromEntries(columns.map((column) => [column, true]));

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The table's own reads, with the columns fixed here.
  const table = openTable({ filled: {}, filter, model, tx }) as {
    count: (args: object) => Promise<number>;
    findFirst: (args: object) => Promise<Shown<Model, Column> | null>;
    findMany: (args: object) => Promise<Shown<Model, Column>[]>;
  };

  return {
    count: (args = {}) => table.count({ where: args.where }),
    findFirst: (args = {}) => table.findFirst({ ...args, select }),
    findMany: (args = {}) => table.findMany({ ...args, select }),
  };
}
