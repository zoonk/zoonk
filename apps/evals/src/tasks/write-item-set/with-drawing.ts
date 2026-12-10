import { sumLanguageModelUsage } from "@zoonk/ai/provenance/combine-task-provenance";
import {
  type WriteItemSetParams,
  type WrittenItemSet,
  writeItemSet,
} from "@zoonk/ai/tasks/items/write-item-set";

/** The set the workflow stores: a text or case set, or the set a second call writes around the drawing the first asked for. */
export async function writeItemSetWithDrawing(params: WriteItemSetParams) {
  const first = await writeItemSet(params);
  const { request, set } = first.data;

  if (!request) {
    return { ...first, data: readSet(set) };
  }

  const drawn = await writeItemSet({
    ...params,
    drawing: { family: request.kind, reading: request.reading },
  });

  return {
    ...drawn,
    data: readSet(drawn.data.set),
    usage: sumLanguageModelUsage([first.usage, drawn.usage]),
  };
}

function readSet(set: WrittenItemSet | null): WrittenItemSet {
  if (!set) {
    throw new Error("The writer returned no set.");
  }

  return set;
}
