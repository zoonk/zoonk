import { param } from "@prisma/orm-postgres/runtime";
import { type Transaction, prisma } from "./database";
import { outsidePrerender } from "./outside-prerender";

type Scalar = Date | bigint | boolean | number | string | null;
type SqlValue = Scalar | Sql | readonly Scalar[];

/** SQL text with its values apart, so a fragment can sit inside another and no value is ever read as SQL. */
export class Sql {
  readonly strings: readonly string[];
  readonly values: readonly (Scalar | readonly Scalar[])[];

  constructor(strings: readonly string[], values: readonly SqlValue[]) {
    const flatStrings = [strings[0] ?? ""];
    const flatValues: (Scalar | readonly Scalar[])[] = [];

    for (const [index, value] of values.entries()) {
      const after = strings[index + 1] ?? "";

      if (value instanceof Sql) {
        flatStrings[flatStrings.length - 1] += value.strings[0] ?? "";
        flatStrings.push(...value.strings.slice(1));
        flatValues.push(...value.values);
        flatStrings[flatStrings.length - 1] += after;
      } else {
        flatValues.push(value);
        flatStrings.push(after);
      }
    }

    this.strings = flatStrings;
    this.values = flatValues;
  }
}

export function sql(strings: TemplateStringsArray, ...values: SqlValue[]): Sql {
  return new Sql(strings, values);
}

function toText(value: Scalar): string | null {
  if (value === null) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : String(value);
}

/** PostgreSQL's own text for a list. The query casts it (`${ids}::uuid[]`), since a parameter arrives as text. */
function toArrayText(values: readonly Scalar[]): string {
  const items = values.map((value) => {
    const text = toText(value);
    return text === null ? "NULL" : `"${text.replaceAll(/["\\]/gu, String.raw`\$&`)}"`;
  });

  return `{${items.join(",")}}`;
}

function isList(value: Scalar | readonly Scalar[]): value is readonly Scalar[] {
  return Array.isArray(value);
}

function toParameter(value: Scalar | readonly Scalar[]) {
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "bigint") {
    return value;
  }

  return param(isList(value) ? toArrayText(value) : toText(value), { codecId: "pg/text@1" });
}

type Runner = Pick<Transaction, "execute" | "query" | "raw">;
type RowSpec = Parameters<ReturnType<Runner["raw"]["sql"]>["returnsRow"]>[0];

function toRaw(runner: Runner, { strings, values }: Sql) {
  const template = Object.assign([...strings], { raw: [...strings] });
  return runner.raw.sql(template, ...values.map((value) => toParameter(value)));
}

/** Runs a query that returns rows, reading each column named in `columns` through its codec. */
export async function queryRows<const Row extends RowSpec>(
  query: Sql,
  columns: Row,
  runner: Runner = prisma,
) {
  await outsidePrerender();
  return runner.query(toRaw(runner, query).returnsRow(columns).build());
}

/** Runs a write that returns no rows, and answers how many it changed. */
export async function executeSql(query: Sql, runner: Runner = prisma): Promise<number> {
  await outsidePrerender();
  const { affectedRows } = await runner.execute(toRaw(runner, query).affectedCount().build());
  return affectedRows;
}

/** A table or column name to put in SQL, quoted, for a query whose names vary. */
export function sqlName(name: string): Sql {
  return new Sql([`"${name.replaceAll('"', '""')}"`], []);
}
