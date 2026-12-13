import { sumLanguageModelUsage } from "@zoonk/ai/provenance/combine-task-provenance";
import { type GenerateItemsParams, generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type DrawingRequest, groupDrawingRequests } from "@zoonk/ai/tasks/items/item-schemas";

type WrittenItems = Awaited<ReturnType<typeof generateItems>>;

/**
 * Writes the questions a first call asked to show with a drawing, one call per family, as the
 * workflow does. A drawing call that fails is left out, as in production.
 */
export async function writeDrawings({
  params,
  requests,
}: {
  params: GenerateItemsParams;
  requests: readonly DrawingRequest[];
}): Promise<WrittenItems[]> {
  const drawn = await Promise.allSettled(
    groupDrawingRequests(requests).map((drawing) => generateItems({ ...params, drawing })),
  );

  return drawn.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

/**
 * The questions the workflow stores: a first call and the drawings it asked for. `requests` keeps
 * what the first call asked to draw, so a reader sees which questions came from a drawing call.
 */
export async function generateItemsWithDrawings(
  params: GenerateItemsParams,
): Promise<WrittenItems> {
  const first = await generateItems(params);
  const drawn = await writeDrawings({ params, requests: first.data.requests });

  return {
    ...first,
    data: {
      items: [...first.data.items, ...drawn.flatMap((write) => write.data.items)],
      requests: first.data.requests,
    },
    usage: sumLanguageModelUsage([first.usage, ...drawn.map((write) => write.usage)]),
  };
}
