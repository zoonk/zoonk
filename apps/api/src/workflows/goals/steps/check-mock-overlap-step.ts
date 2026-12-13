import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { checkMockOverlap } from "@zoonk/core/library/items/check-mock-overlap";

export async function checkMockOverlapStep<Item extends GeneratedItem>(
  input: Parameters<typeof checkMockOverlap<Item>>[0],
) {
  "use step";
  return checkMockOverlap(input);
}
