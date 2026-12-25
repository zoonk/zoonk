import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { renameNamedValues } from "./rename-named-values";
import {
  type ExamRenames,
  renameGraphNames,
  renameList,
  renameSettingNames,
} from "./rename-stored-names";

type AreaNames = Pick<ExamRenames, "areas" | "topics">;

const ITEM_NAME_KEYS = new Set(["area"]);

function renameSnapshot(plan: unknown, names: AreaNames): unknown {
  if (!isJsonObject(plan) || !isJsonObject(plan.state)) {
    return plan;
  }

  return {
    ...plan,
    items: renameNamedValues(plan.items, names.areas, ITEM_NAME_KEYS),
    state: {
      ...plan.state,
      graph: renameGraphNames(plan.state.graph, names),
      settings: renameSettingNames(plan.state.settings, names.areas),
    },
    ...(plan.testFocus !== undefined && { testFocus: renameList(plan.testFocus, names.areas) }),
  };
}

/** Undo restores a plan's saved copy, so the copy takes the exam's new names with the plan. */
export async function renameOpenUndo(
  tx: TransactionClient,
  planId: string,
  renames: readonly AreaNames[],
): Promise<void> {
  const snapshots = await tx.query.planChangeSnapshots.findMany({
    columns: { id: true, plan: true },
    where: { change: { planId } },
  });

  await Promise.all(
    snapshots.map(async (snapshot) => {
      const plan = renames.reduce<unknown>(
        (renamed, names) => renameSnapshot(renamed, names),
        snapshot.plan,
      );

      if (!isDeepStrictEqual(plan, snapshot.plan)) {
        foundRow(
          await tx
            .update(tables.planChangeSnapshots)
            .set({ plan: z.record(z.string(), z.json()).parse(plan) })
            .where(eq(tables.planChangeSnapshots.id, snapshot.id))
            .returning({ id: tables.planChangeSnapshots.id }),
        );
      }
    }),
  );
}
