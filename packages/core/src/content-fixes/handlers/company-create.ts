import { type Sql, type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { type FixScope, isForTeam } from "../_utils/fix-scope";
import {
  type FixUnit,
  type Json,
  type Resolution,
  refuse,
  toJson,
} from "../_utils/resolved-change";
import { type FixContext, type PlanRoots, defineFixHandler, idSchema } from "./fix-handler";
import { newRowId } from "./new-row-ids";

const TEAM_IS_OFF =
  "This company keeps team-only content away from AI tools. An owner can allow it in its settings, under Your AI tools.";

type Created<Model extends string, Row> = {
  id: string;
  model: Model;
  op: "create";
  organizationId: string;
  row: Row;
};

type Proposed<Fields, Model extends string, Row> = {
  allocated?: Created<Model, Row>;
  fields: Fields;
};

/**
 * Adds a row to a company. Its id is chosen when the change is proposed, so the review, the
 * approval and the undo all name the same row; `row` is `fields` with the ids of what comes with it.
 */
export function createHandler<Model extends string, Fields, Row>(spec: {
  example?: Json;
  fields: z.ZodType<Fields>;
  model: Model;
  /** What the change writes, or why it can't. Given what it allocated before, it allocates the same. */
  prepare: (
    db: TransactionClient,
    change: { allocated?: Row; fields: Fields; organizationId: string; seesTeam: boolean },
  ) => Promise<{ problem: string } | { row: Row }>;
  planRoots?: (row: Row) => PlanRoots;
  row: z.ZodType<Row>;
  rules: string;
  table: Sql;
  toFields: (row: Row) => Fields;
  undo: (db: TransactionClient, id: string, scope: FixScope) => Promise<Resolution<unknown>>;
  unit: (id: string) => FixUnit;
  write: (
    tx: TransactionClient,
    created: { id: string; organizationId: string; row: Row },
    context: FixContext,
  ) => Promise<unknown>;
}) {
  async function resolve(
    db: TransactionClient,
    { allocated, fields }: Proposed<Fields, Model, Row>,
    scope: FixScope,
  ): Promise<Resolution<Created<Model, Row>>> {
    if (scope.kind === "staff") {
      return refuse(`Only a company adds a ${spec.model} this way.`);
    }

    const { organizationId, seesTeam } = scope;

    if (!seesTeam && isForTeam(fields)) {
      return refuse(TEAM_IS_OFF);
    }

    const prepared = await spec.prepare(db, {
      allocated: allocated?.row,
      fields,
      organizationId,
      seesTeam,
    });

    if ("problem" in prepared) {
      return refuse(prepared.problem);
    }

    const id = allocated?.id ?? (await newRowId(db));

    return {
      effects: [],
      ok: true,
      stored: { id, model: spec.model, op: "create", organizationId, row: prepared.row },
      unit: spec.unit(id),
    };
  }

  return defineFixHandler<Model, Proposed<Fields, Model, Row>, Created<Model, Row>>({
    apply: async (tx, stored, context) => {
      await spec.write(tx, stored, context);
    },
    audience: "company",
    lockIds: () => [],
    model: spec.model,
    named: ({ fields }) => toJson(fields),
    op: "create",
    planRoots: ({ row }) => spec.planRoots?.(row) ?? {},
    proposal: {
      example: spec.example,
      rules: spec.rules,
      schema: z
        .strictObject({ create: spec.fields, model: z.literal(spec.model) })
        .transform((value) => ({ fields: spec.fields.parse(value.create) })),
    },
    resolve,
    revert: (db, stored, _context, scope) => spec.undo(db, stored.id, scope),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Zod can't infer an object of generic parts.
    stored: z.object({
      id: idSchema,
      model: z.literal(spec.model),
      op: z.literal("create"),
      organizationId: idSchema,
      row: spec.row,
    }),
    table: spec.table,
    targets: ({ id }) => [{ id, model: spec.model, part: "created" }],
    toProposed: (stored) => ({ allocated: stored, fields: spec.toFields(stored.row) }),
  });
}
