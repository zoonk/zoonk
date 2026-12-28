import { type SeenEdit } from "@zoonk/core/brands/changes/publish-edits";

/**
 * Ids in a new order, from the first to the last that trade places, so nothing else is in the edit.
 * None when it's the order they were in.
 */
export function orderEdit({
  id,
  model,
  op,
  saved,
  wanted,
}: {
  id: string;
  model: "BrandPage" | "Product";
  op: "setCourses" | "setProducts" | "setTopics" | "setUses";
  saved: readonly string[];
  wanted: readonly string[];
}): SeenEdit[] {
  const isMoved = (entry: string, index: number) => entry !== saved[index];
  const [first, last] = [wanted.findIndex(isMoved), wanted.findLastIndex(isMoved) + 1];

  return first === -1
    ? []
    : [{ id, model, [op]: wanted.slice(first, last), was: { [op]: saved.slice(first, last) } }];
}
