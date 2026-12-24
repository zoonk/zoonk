import { type DraftedClass } from "./class-draft";
import { type PlanFinding } from "./school-unit-contract";

type Swap = NonNullable<PlanFinding["swap"]>;

/** A quote this short can be a word that means something else elsewhere, such as an option's "4". */
const MIN_QUOTE = 8;

function countIn({ from, value }: { from: string; value: unknown }): number {
  if (typeof value === "string") {
    return value.split(from).length - 1;
  }

  return typeof value === "object" && value !== null
    ? Object.values(value).reduce<number>((sum, entry) => sum + countIn({ from, value: entry }), 0)
    : 0;
}

function swapIn<Value>({ swap, value }: { swap: Swap; value: Value }): Value {
  // `JSON.parse` calls this for every value of the draft, and only its texts can hold the quote.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the words inside its texts change, so it's still a `Value`.
  return JSON.parse(JSON.stringify(value), (_key, entry: unknown) =>
    typeof entry === "string" ? entry.split(swap.from).join(swap.to) : entry,
  ) as Value;
}

/** The class with what its readers' words put right, and what's left for its writer. */
export type SwappedClass = { draft: DraftedClass; left: PlanFinding[] };

/**
 * Puts a reader's own words where they said the class's were wrong, so a sentence is never a reason
 * to write a whole piece again. A quote that isn't there once, word for word, is left for the writer, and so
 * are words that `keeps` refuses: then the old ones stay.
 */
export function swapWords({
  draft,
  findings,
  keeps,
}: {
  draft: DraftedClass;
  findings: readonly PlanFinding[];
  /** Whether the class is as sound with the new words as it was. */
  keeps: (change: { after: DraftedClass; before: DraftedClass }) => boolean;
}): SwappedClass {
  return findings.reduce<SwappedClass>(
    (done, finding) => {
      const { swap } = finding;
      const { models, ...pieces } = done.draft;

      const isFound =
        swap && swap.from.length >= MIN_QUOTE && countIn({ from: swap.from, value: pieces }) === 1;

      const after = isFound ? { models, ...swapIn({ swap, value: pieces }) } : null;

      return after && keeps({ after, before: done.draft })
        ? { draft: after, left: done.left }
        : { draft: done.draft, left: [...done.left, finding] };
    },
    { draft, left: [] },
  );
}
