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
  const moved = wanted.flatMap((entry, index) => (entry === saved[index] ? [] : [index]));
  const [first] = moved;
  const last = (moved.at(-1) ?? 0) + 1;

  return first === undefined
    ? []
    : [{ id, model, [op]: wanted.slice(first, last), was: { [op]: saved.slice(first, last) } }];
}
