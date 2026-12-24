import { type AnyExpression } from "@prisma/orm-family-sql/relational-core/ast";
import { type Expression } from "@prisma/orm-family-sql/relational-core/expression";
import { type ModelAccessor } from "@prisma/orm-postgres/orm-client";
import { type Contract, type FieldOutputTypes } from "./generated/contract/contract";
import { type FilterTools } from "./json-filter";

type ModelName = Extract<keyof FieldOutputTypes["public"], string>;
type Condition = AnyExpression | Expression<{ codecId: "pg/bool@1"; nullable: boolean }>;

/** A condition on one model's rows, to share between queries: `prisma.orm.public.Goal.where(sharedGoals(id))`. */
export type Filter<Name extends ModelName> = (
  row: ModelAccessor<Contract, Name, "public">,
  tools: FilterTools,
) => Condition;
