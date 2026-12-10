import { combineTaskProvenance } from "@zoonk/ai/provenance/combine-task-provenance";
import { type TaskProvenance } from "@zoonk/ai/provenance/task-provenance";
import { type ItemDrawing } from "@zoonk/ai/tasks/items/generate-items";
import {
  type DrawingRequest,
  type GeneratedItem,
  groupDrawingRequests,
} from "@zoonk/ai/tasks/items/item-schemas";

type ItemWrite = { items: GeneratedItem[]; provenance: TaskProvenance };

/**
 * Writes the questions a first call asked to show with a drawing, one step per family. A drawing
 * that fails is left out, so the first call's other questions still store.
 */
export async function writeRequestedDrawings({
  requests,
  writeDrawing,
}: {
  requests: readonly DrawingRequest[];
  writeDrawing: (drawing: ItemDrawing) => Promise<ItemWrite>;
}): Promise<ItemWrite[]> {
  const drawn = await Promise.allSettled(
    groupDrawingRequests(requests).map((drawing) => writeDrawing(drawing)),
  );

  return drawn.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

/** One provenance for the questions of several calls, so they're checked and stored together. */
export function joinItemWrites([first, ...rest]: [ItemWrite, ...ItemWrite[]]): ItemWrite {
  if (rest.length === 0) {
    return first;
  }

  const writes = [first, ...rest];

  return {
    items: writes.flatMap((write) => write.items),
    provenance: combineTaskProvenance(writes.map((write) => write.provenance)),
  };
}
