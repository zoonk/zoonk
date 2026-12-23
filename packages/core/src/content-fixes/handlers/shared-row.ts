import { isDeepStrictEqual } from "node:util";
import { type Sql, type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { type FixScope } from "../_utils/fix-scope";
import {
  type FixUnit,
  type Json,
  type Resolution,
  changedFields,
  refuse,
} from "../_utils/resolved-change";
import { type ContentFixEffect } from "../contract";
import {
  type FieldChange,
  type FixAudience,
  type FixContext,
  type PlanRoots,
  defineFixHandler,
  fieldChangeSchema,
  fieldTargets,
  idSchema,
  setFieldsSchema,
  toRevertedSet,
  toSetProposal,
} from "./fix-handler";

type Rows = { next: Record<string, Json>; row: Record<string, Json> };

/** A row's rules are about what an edit changes: a value that no longer fits blocks no other edit. */
export function changesField({ next, row }: Rows, field: string): boolean {
  return !isDeepStrictEqual(row[field] ?? null, next[field] ?? null);
}

type Loaded = { row: Record<string, Json>; unit: FixUnit; problem?: string; roots?: PlanRoots };

export function sharedRowHandler<Model extends string, Op extends string = "set">(spec: {
  audience?: FixAudience;
  /** What a company's AI reads instead of `rules`. */
  company?: { rules: string };
  model: Model;
  /** The ids the proposer chose inside `fields`, beside the row's own. */
  named?: (values: Record<string, Json>) => unknown;
  op?: Op;
  table: Sql;
  fields: Record<string, z.ZodType>;
  rules: string;
  /** What the edit also keeps, such as part of a list the proposer couldn't see. */
  complete?: (
    row: Record<string, Json>,
    values: Record<string, Json>,
    db: TransactionClient,
  ) => Promise<Record<string, Json>>;
  effects?: (unit: FixUnit) => ContentFixEffect[];
  load: (db: TransactionClient, id: string, scope: FixScope) => Promise<Loaded | null>;
  validate?: (
    row: Record<string, Json>,
    next: Record<string, Json>,
    context: { db: TransactionClient; id: string; scope: FixScope },
  ) => string | null | Promise<string | null>;
  write: (
    tx: TransactionClient,
    id: string,
    values: Record<string, Json>,
    context: FixContext,
  ) => Promise<unknown>;
}) {
  const operation = spec.op ?? "set";

  type Stored = {
    model: Model;
    op: Op | "set";
    id: string;
    fields: FieldChange[];
    roots: PlanRoots;
  };

  async function resolve(
    db: TransactionClient,
    proposed: { model: Model; id: string; set: Record<string, Json> },
    scope: FixScope,
  ): Promise<Resolution<Stored>> {
    const loaded = await spec.load(db, proposed.id, scope);

    if (!loaded) {
      return refuse(`No ${spec.model} with id ${proposed.id}.`);
    }

    if (loaded.problem) {
      return refuse(loaded.problem);
    }

    const parsed = z.strictObject(spec.fields).partial().safeParse(proposed.set);

    if (!parsed.success) {
      return refuse(parsed.error.message);
    }

    const asked = z.record(z.string(), z.json()).parse(parsed.data);
    const values = (await spec.complete?.(loaded.row, asked, db)) ?? asked;

    const problem = await spec.validate?.(
      loaded.row,
      { ...loaded.row, ...values },
      { db, id: proposed.id, scope },
    );

    if (problem) {
      return refuse(problem);
    }

    const fields = changedFields(loaded.row, Object.entries(values));

    if (fields.length === 0) {
      return refuse("These values are already stored.");
    }

    return {
      effects: spec.effects?.(loaded.unit) ?? [],
      ok: true,
      stored: {
        fields,
        id: proposed.id,
        model: spec.model,
        op: operation,
        roots: loaded.roots ?? {},
      },
      unit: loaded.unit,
    };
  }

  return defineFixHandler({
    apply: async (tx, stored, context) => {
      await spec.write(
        tx,
        stored.id,
        Object.fromEntries(stored.fields.map(({ field, after }) => [field, after])),
        context,
      );
    },
    audience: spec.audience,
    model: spec.model,
    named: ({ id, set }) => [id, spec.named?.(set)],
    op: operation,
    planRoots: (stored) => stored.roots,
    proposal: {
      ...(spec.company && { company: spec.company }),
      fields: Object.keys(spec.fields),
      rules: spec.rules,
      schema: z
        .strictObject({ id: idSchema, model: z.literal(spec.model) })
        .extend({ [operation]: setFieldsSchema })
        .transform((value) => ({
          id: idSchema.parse(value.id),
          model: spec.model,
          set: setFieldsSchema.parse(value[operation]),
        })),
    },
    resolve,
    revert: (db, stored, _context, scope) => resolve(db, toRevertedSet(stored), scope),
    stored: z.object({
      fields: z.array(fieldChangeSchema).min(1),
      id: idSchema,
      model: z.literal(spec.model),
      op: z.literal(operation),
      roots: z.object({
        blueprintIds: z.array(idSchema).optional(),
        chapterIds: z.array(idSchema).optional(),
        courseIds: z.array(idSchema).optional(),
        itemIds: z.array(idSchema).optional(),
        lessonIds: z.array(idSchema).optional(),
        skillIds: z.array(idSchema).optional(),
      }),
    }),
    table: spec.table,
    targets: fieldTargets,
    toProposed: toSetProposal,
  });
}
