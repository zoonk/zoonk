import { type TransactionClient, sql } from "@zoonk/db";
import { z } from "zod";
import { type FixScope, isForTeam } from "../_utils/fix-scope";
import {
  type FixUnit,
  type Json,
  type Resolution,
  refuse,
  toJson,
} from "../_utils/resolved-change";
import { type ContentFixMediaNeed } from "../media-schema";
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
  /** By hand only: the id it gets, so sending it again finds it instead of adding another. */
  id?: string;
};

/**
 * Adds a row to a company. Its id is chosen when the change is proposed, so the review, the
 * approval and the undo all name the same row; `row` is `fields` with the ids of what comes with it.
 */
export function createHandler<Model extends string, Fields, Row>(spec: {
  example?: Json;
  fields: z.ZodType<Fields>;
  model: Model;
  /** The part of `fields` whose ids name rows; all of it unless it holds ids of its own. */
  named?: (fields: Fields) => unknown;
  /** What the change writes, or why it can't. Given what it allocated before, it allocates the same. */
  prepare: (
    db: TransactionClient,
    change: {
      allocated?: Row;
      fields: Fields;
      id: string;
      organizationId: string;
      scope: FixScope;
    },
  ) => Promise<{ problem: string } | { media?: ContentFixMediaNeed[]; row: Row }>;
  planRoots?: (row: Row) => PlanRoots;
  row: z.ZodType<Row>;
  rules: string;
  table: string;
  /** Its rules at a company that trains its people. */
  teams?: { example?: Json; rules: string };
  toFields: (row: Row) => Fields;
  undo: (
    db: TransactionClient,
    id: string,
    scope: FixScope,
    row: Row,
  ) => Promise<Resolution<unknown>>;
  /** What people read of it that others can change, so undoing it never takes their words along. */
  writes?: readonly string[];
  unit: (
    id: string,
    row: Row,
    company: { db: TransactionClient; organizationId: string },
  ) => FixUnit | Promise<FixUnit>;
  write: (
    tx: TransactionClient,
    created: { id: string; organizationId: string; row: Row },
    context: FixContext,
  ) => Promise<unknown>;
}) {
  async function isTaken(db: TransactionClient, id: string): Promise<boolean> {
    const rows = (
      await db.execute<{ id: string }>(
        sql`SELECT id FROM ${sql.identifier(spec.table)} WHERE id = ${id}::uuid`,
      )
    ).rows;

    return rows.length > 0;
  }

  async function resolve(
    db: TransactionClient,
    { allocated, fields, id: chosen }: Proposed<Fields, Model, Row>,
    scope: FixScope,
  ): Promise<Resolution<Created<Model, Row>>> {
    if (scope.kind === "staff") {
      return refuse(`Only a company adds a ${spec.model} this way.`);
    }

    const { organizationId, seesTeam } = scope;

    if (!seesTeam && isForTeam(fields)) {
      return refuse(TEAM_IS_OFF);
    }

    if (chosen && !scope.byHand) {
      return refuse("id: leave it out, since Zoonk names what you add.");
    }

    const named = allocated?.id ?? chosen;

    if (named && (await isTaken(db, named))) {
      return refuse("id: something has it already.");
    }

    const id = named ?? (await newRowId(db));

    const prepared = await spec.prepare(db, {
      allocated: allocated?.row,
      fields,
      id,
      organizationId,
      scope,
    });

    if ("problem" in prepared) {
      return refuse(prepared.problem);
    }

    return {
      effects: [],
      media: prepared.media,
      ok: true,
      stored: { id, model: spec.model, op: "create", organizationId, row: prepared.row },
      unit: await spec.unit(id, prepared.row, { db, organizationId }),
    };
  }

  return defineFixHandler<Model, Proposed<Fields, Model, Row>, Created<Model, Row>>({
    apply: async (tx, stored, context) => {
      await spec.write(tx, stored, context);
    },
    audience: "company",
    lockIds: () => [],
    model: spec.model,
    named: ({ fields }) => (spec.named ? spec.named(fields) : toJson(fields)),
    op: "create",
    planRoots: ({ row }) => spec.planRoots?.(row) ?? {},
    proposal: {
      example: spec.example,
      rules: spec.rules,
      schema: z
        .strictObject({
          create: spec.fields,
          id: idSchema.optional(),
          model: z.literal(spec.model),
        })
        .transform((value) => ({
          fields: spec.fields.parse(value.create),
          id: idSchema.optional().parse(value.id),
        })),
      teams: spec.teams,
    },
    resolve,
    revert: (db, stored, _context, scope) => spec.undo(db, stored.id, scope, stored.row),
    stored: z.object({
      id: idSchema,
      model: z.literal(spec.model),
      op: z.literal("create"),
      organizationId: idSchema,
      row: spec.row,
    }),
    table: spec.table,
    targets: ({ id }) =>
      ["created", ...(spec.writes ?? [])].map((part) => ({ id, model: spec.model, part })),
    toProposed: (stored) => ({ allocated: stored, fields: spec.toFields(stored.row) }),
  });
}
