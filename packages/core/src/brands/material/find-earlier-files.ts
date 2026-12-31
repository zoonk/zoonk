import { toCodeLines } from "./_utils/code-lines";
import { type Material, type MaterialBlock } from "./material-contract";

/** A page that repeats less of a file than this shows a part of it, not how it's left. */
const NEARLY_WHOLE = 0.5;

function findLastState(name: string, blocks: readonly MaterialBlock[]): MaterialBlock | undefined {
  const states = blocks.filter((block) => block.kind === "file" && block.name === name);
  const longest = Math.max(0, ...states.map(({ code }) => toCodeLines(code).length));
  return states.findLast(({ code }) => toCodeLines(code).length >= longest * NEARLY_WHOLE);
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
  const earlier = before.flatMap((lesson) => lesson.blocks);

  return [...names]
    .flatMap((name) => findLastState(name, earlier) ?? [])
    .map((block, index) => ({ ...block, number: blocks.length + index + 1 }));
}
