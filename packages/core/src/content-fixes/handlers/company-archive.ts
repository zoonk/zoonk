import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { type FixScope } from "../_utils/fix-scope";
import { type FixUnit, type Resolution, refuse } from "../_utils/resolved-change";
import { type FixContext, type PlanRoots, defineFixHandler, idSchema } from "./fix-handler";

/** `{ model, id, restore: true }`, whose state is the one every archived row of the model has. */
function restoreSchema<State>(model: string, state: State) {
  return z
    .strictObject({ id: idSchema, model: z.literal(model), restore: z.literal(true) })
    .transform(({ id }) => ({ id: idSchema.parse(id), state }));
}

type ArchiveOp = "archive" | "restore";

type Archived<Model extends string, Op extends ArchiveOp, State> = {
  id: string;
  model: Model;
  op: Op;
  /** What archiving takes away, so restoring puts back exactly that. */
  state: State;
};

/**
 * Takes a company's row out of everything that lists it, and its undo. The row, and what people did
 * with it, stay.
 */
export function archiveHandlers<Model extends string, State>(spec: {
  /** Undefined when there's no row; `problem` when it can't be archived now, `gone` when it can't come back. */
  load: (
    db: TransactionClient,
    id: string,
    scope: FixScope,
  ) => Promise<{ archived: boolean; gone?: string; problem?: string; state: State } | undefined>;
  model: Model;
  planRoots?: (id: string, state: State) => PlanRoots;
  /** For what can be put back later by its id alone, since archiving takes nothing else away. */
  restoring?: { rules: string; state: State };
  rules: string;
  state: z.ZodType<State>;
  table: string;
  unit: (id: string) => FixUnit;
  write: (
    tx: TransactionClient,
    change: { archived: boolean; id: string; state: State },
    context: FixContext,
  ) => Promise<unknown>;
}) {
  async function archive(
    db: TransactionClient,
    id: string,
    scope: FixScope,
  ): Promise<Resolution<Archived<Model, "archive", State>>> {
    const row = await spec.load(db, id, scope);

    if (!row || row.archived) {
      return refuse(`This ${spec.model} is already archived.`);
    }

    return row.problem
      ? refuse(row.problem)
      : {
          effects: [],
          ok: true,
          stored: { id, model: spec.model, op: "archive", state: row.state },
          unit: spec.unit(id),
        };
  }

  async function restore(
    db: TransactionClient,
    { id, state }: { id: string; state: State },
    scope: FixScope,
  ): Promise<Resolution<Archived<Model, "restore", State>>> {
    const row = await spec.load(db, id, scope);

    if (row?.gone) {
      return refuse(row.gone);
    }

    return row?.archived
      ? {
          effects: [],
          ok: true,
          stored: { id, model: spec.model, op: "restore", state },
          unit: spec.unit(id),
        }
      : refuse(`This ${spec.model} isn't archived.`);
  }

  function handler<Op extends ArchiveOp>(op: Op) {
    return {
      async apply(
        tx: TransactionClient,
        { id, state }: Archived<Model, Op, State>,
        context: FixContext,
      ) {
        await spec.write(tx, { archived: op === "archive", id, state }, context);
      },
      audience: "company" as const,
      model: spec.model,
      op,
      planRoots: ({ id, state }: Archived<Model, Op, State>) => spec.planRoots?.(id, state) ?? {},
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Zod can't infer an object of generic parts.
      stored: z.object({
        id: idSchema,
        model: z.literal(spec.model),
        op: z.literal(op),
        state: spec.state,
      }) as unknown as z.ZodType<Archived<Model, Op, State>>,
      table: spec.table,
      targets: ({ id }: { id: string }) => [{ id, model: spec.model, part: "archived" }],
    };
  }

  return {
    archive: defineFixHandler({
      ...handler("archive"),
      proposal: {
        rules: `{ model: "${spec.model}", id, archive: true }. ${spec.rules}`,
        schema: z
          .strictObject({ archive: z.literal(true), id: idSchema, model: z.literal(spec.model) })
          .transform(({ id }) => ({ id: idSchema.parse(id) })),
      },
      resolve: (db, proposed, scope) => archive(db, proposed.id, scope),
      revert: (db, stored, _context, scope) => restore(db, stored, scope),
      toProposed: ({ id }) => ({ id }),
    }),
    restore: defineFixHandler({
      ...handler("restore"),
      named: ({ id }: { id: string; state: State }) => id,
      proposal: spec.restoring && {
        rules: `{ model: "${spec.model}", id, restore: true }. ${spec.restoring.rules}`,
        schema: restoreSchema(spec.model, spec.restoring.state),
      },
      resolve: (db, proposed: { id: string; state: State }, scope) => restore(db, proposed, scope),
      revert: (db, stored, _context, scope) => archive(db, stored.id, scope),
      toProposed: ({ id, state }) => ({ id, state }),
    }),
    /** What undoes creating a row. */
    undoCreate: archive,
  };
}
