import { type Scalars } from "@prisma/orm-postgres/components/runtime";
import { type Char, type Varchar } from "@prisma/orm-postgres/contract-types";

/** Prisma tells `varchar(10)` text from any other string, which would make every plain string need a cast. */
type Plain<Value> = [NonNullable<Value>] extends [Char<number> | Varchar<number>]
  ? string | Extract<Value, null>
  : Value;

/** A model's own columns, without its relations. The generated types use it. @lintignore */
export type Row<Model> = { [Column in keyof Scalars<Model>]: Plain<Scalars<Model>[Column]> };
