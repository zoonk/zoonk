import { combineTaskProvenance } from "@zoonk/ai/provenance/combine-task-provenance";
import { type TaskProvenance } from "@zoonk/ai/provenance/task-provenance";
import { type ItemDrawing } from "@zoonk/ai/tasks/items/generate-items";
import {
  type DrawingRequest,
  type GeneratedItem,
  groupDrawingRequests,
} from "@zoonk/ai/tasks/items/item-schemas";
import { settle } from "../_shared/workflow-report";

type ItemWrite = { items: GeneratedItem[]; provenance: TaskProvenance };

type DrawingWrites = {
  requests: readonly DrawingRequest[];
  writeDrawing: (drawing: ItemDrawing) => Promise<ItemWrite>;
};

function settledWrites(results: readonly PromiseSettledResult<ItemWrite>[]): ItemWrite[] {
  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

/** A drawing that fails is reported, and the rest go on without it. */
function settleDrawings({ requests, writeDrawing }: DrawingWrites) {
  return settle(
    "itemDrawings",
    groupDrawingRequests(requests).map((drawing) => writeDrawing(drawing)),
  );
}

/**
 * Writes the questions a first call asked to show with a drawing, one step per family. A drawing
 * that fails is left out, so the first call's other questions still store.
 */
export async function writeRequestedDrawings(input: DrawingWrites): Promise<ItemWrite[]> {
  return settledWrites(await settleDrawings(input));
}

/**
 * A first call's questions with the drawn ones it asked for, under one provenance, so they're
 * checked and stored together. When its drawings fail and it wrote nothing else, the failure is
 * the write's, so the caller counts it as one.
 */
export async function writeItemsWithDrawings({
  first,
  writeDrawing,
}: {
  first: ItemWrite & { requests: readonly DrawingRequest[] };
  writeDrawing: DrawingWrites["writeDrawing"];
}): Promise<ItemWrite> {
  const results = await settleDrawings({ requests: first.requests, writeDrawing });
  const drawn = settledWrites(results);
  const failure = results.find((result) => result.status === "rejected");

  if (first.items.length === 0 && drawn.length === 0 && failure) {
    throw failure.reason;
  }

  if (drawn.length === 0) {
    return { items: first.items, provenance: first.provenance };
  }

  const writes = [first, ...drawn];

  return {
    items: writes.flatMap((write) => write.items),
    provenance: combineTaskProvenance(writes.map((write) => write.provenance)),
  };
}
