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

  // The first call's prompts, so a comparison matches a drawn set to its case like any other.
  return {
    data: readSet(drawn.data.set),
    systemPrompt: first.systemPrompt,
    usage: sumLanguageModelUsage([first.usage, drawn.usage]),
    userPrompt: first.userPrompt,
  };
}

function readSet(set: WrittenItemSet | null): WrittenItemSet {
  if (!set) {
    throw new Error("The writer returned no set.");
  }

  return set;
}
