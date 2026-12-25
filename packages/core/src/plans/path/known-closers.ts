import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { loadSavedPlan } from "../../learner/facts/saved-plan";
import { hasSavedPath } from "./compute-path";
import { isCloser } from "./path-item";
import { loadPathItems } from "./path-items";
import { listPathStages } from "./path-stages";

/**
 * Call in the write that found lessons known: what closes a block or a stage whose every lesson is
 * known has nothing left to ask, so it's known too. A rebuilt path says the same, and brings it back
 * once one of those lessons is to do again.
 */
export async function exemptKnownClosers(
  tx: TransactionClient,
  { goalId }: { goalId: string },
): Promise<void> {
  const saved = await loadSavedPlan(goalId, tx);

  if (!saved || !hasSavedPath(saved.inputsKey)) {
    return;
  }

  const items = (await loadPathItems({ client: tx, goalId, saved })) ?? [];

  const known = listPathStages(items).flatMap(({ blocks, items: rows }) =>
    blocks.flatMap(({ closer, lessons }) => {
      const covered = (closer?.kind === "boss" ? rows : lessons).filter((row) => !isCloser(row));

      return closer?.id &&
        closer.status === "todo" &&
        covered.some((row) => row.status === "testedOut") &&
        covered.every((row) => row.status === "testedOut" || row.status === "skipped")
        ? [closer.id]
        : [];
    }),
  );

  if (known.length > 0) {
    await tx
      .update(tables.planItems)
      .set({ status: "testedOut" })
      .where(matching.planItems({ id: { in: [...known] }, status: "todo" }));
  }
}
