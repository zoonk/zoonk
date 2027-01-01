import { toCodeLines } from "./_utils/code-lines";
import { type Material, type MaterialBlock } from "./material-contract";

/** A page that repeats less of a file than this shows a part of it, not how it's left. */
const NEARLY_WHOLE = 0.5;

function findLastState(states: readonly MaterialBlock[]): MaterialBlock | undefined {
  const sizes = states.map(({ code }) => toCodeLines(code).length);
  const longest = sizes.reduce((most, size) => Math.max(most, size), 0);
  return states[sizes.findLastIndex((size) => size >= longest * NEARLY_WHOLE)];
}

/**
 * The files a lesson works on as the lessons before it leave them, numbered on from its own blocks.
 * `before` holds those lessons' material, the first one first.
 */
export function findEarlierFiles({
  before,
  material: { blocks },
}: {
  before: readonly Material[];
  material: Material;
}): MaterialBlock[] {
  const names = new Set(blocks.map(({ name }) => name).filter(Boolean));

  const earlier = Map.groupBy(
    before.flatMap((lesson) => lesson.blocks.filter(({ kind }) => kind === "file")),
    ({ name }) => name,
  );

  return [...names]
    .flatMap((name) => findLastState(earlier.get(name) ?? []) ?? [])
    .map((block, index) => ({ ...block, number: blocks.length + index + 1 }));
}
