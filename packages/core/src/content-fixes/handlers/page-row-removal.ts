import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { type FixUnit, type Json, type Resolution, refuse } from "../_utils/resolved-change";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";

type Loaded<State> = {
  /** What it says now, which goes with it. */
  fields: Record<string, Json>;
  /** Everything else that puts it back as it was. */
  state: State;
  unit: FixUnit;
};

/** Deletes a part of a company's page, and its undo. */
export function pageRowRemoval<Model extends string, State>(spec: {
  /** The part of its state only the change being undone knows, such as where something was before it. */
  kept?: (state: State) => Partial<State>;
  load: (db: TransactionClient, id: string) => Promise<Loaded<State> | undefined>;
  model: Model;
  putBack: (
    tx: TransactionClient,
    row: { fields: Record<string, Json>; id: string; state: State },
  ) => Promise<unknown>;
  remove: (tx: TransactionClient, row: { id: string; state: State }) => Promise<unknown>;
  rules: string;
  state: z.ZodType<State>;
  table: string;
}) {
  function toStored<Op extends "putBack" | "remove">(op: Op) {
    return z.object({
      fields: z.array(fieldChangeSchema),
      id: idSchema,
      model: z.literal(spec.model),
      op: z.literal(op),
      state: spec.state,
      unit: z.object({ id: idSchema, kind: z.enum(["brandPage", "organization", "product"]) }),
    });
  }

  const removal = toStored("remove");
  const comeback = toStored("putBack");
  type Removal = z.infer<typeof removal>;
  type Comeback = z.infer<typeof comeback>;
  const targets = ({ id }: { id: string }) => [{ id, model: spec.model, part: "removed" }];

  async function remove(
    db: TransactionClient,
    { id, kept }: { id: string; kept?: Partial<State> },
  ): Promise<Resolution<Removal>> {
    const loaded = await spec.load(db, id);

    if (!loaded) {
      return refuse(`No ${spec.model} with id ${id}.`);
    }

    const { fields, state, unit } = loaded;

    return {
      effects: [],
      ok: true,
      stored: removal.parse({
        fields: Object.entries(fields).map(([field, before]) => ({ after: null, before, field })),
        id,
        model: spec.model,
        op: "remove",
        state: { ...state, ...kept },
        unit,
      }),
      unit,
    };
  }

  async function putBack(
    db: TransactionClient,
    { fields, id, state, unit }: Pick<Removal, "fields" | "id" | "state" | "unit">,
  ): Promise<Resolution<Comeback>> {
    if (await spec.load(db, id)) {
      return refuse(`This ${spec.model} is there again.`);
    }

    return {
      effects: [],
      ok: true,
      stored: comeback.parse({
        fields: fields.map(({ after, before, field }) => ({
          after: before ?? after,
          before: null,
          field,
        })),
        id,
        model: spec.model,
        op: "putBack",
        state,
        unit,
      }),
      unit,
    };
  }

  const shared = { audience: "company" as const, model: spec.model, table: spec.table, targets };

  return {
    putBack: defineFixHandler<Model, Comeback, Comeback>({
      ...shared,
      apply: async (tx, { fields, id, state }) => {
        await spec.putBack(tx, {
          fields: Object.fromEntries(fields.map(({ after, field }) => [field, after])),
          id,
          state,
        });
      },
      lockIds: () => [],
      named: ({ unit }) => unit.id,
      op: "putBack",
      resolve: (db, proposed) => putBack(db, proposed),
      revert: (db, { id }) => remove(db, { id }),
      stored: comeback,
      toProposed: (stored) => stored,
    }),
    remove: defineFixHandler<Model, { id: string; kept?: Partial<State> }, Removal>({
      ...shared,
      apply: async (tx, { id, state }) => {
        await spec.remove(tx, { id, state });
      },
      op: "remove",
      proposal: {
        rules: `{ model: "${spec.model}", id, remove: true }. ${spec.rules}`,
        schema: z
          .strictObject({ id: idSchema, model: z.literal(spec.model), remove: z.literal(true) })
          .transform(({ id }) => ({ id: idSchema.parse(id) })),
      },
      resolve: (db, proposed) => remove(db, proposed),
      revert: (db, stored) => putBack(db, stored),
      stored: removal,
      toProposed: ({ id, state }) => ({ id, kept: spec.kept?.(state) }),
      undoes: ({ unit }) => unit.id,
    }),
    /** What undoes adding one. */
    undoCreate: remove,
  };
}
