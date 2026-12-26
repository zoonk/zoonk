import { type Finding } from "./school-unit-contract";

type Swap = NonNullable<Finding["swap"]>;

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

/** The words a reader quoted and the ones they'd put there. Null when words alone don't put it right. */
export function toSwap({
  quote,
  replacement,
}: {
  quote: string;
  replacement: string | null;
}): Finding["swap"] {
  return replacement === null ? null : { from: quote, to: replacement };
}

/** What a writer made and the models that did. Its words are in everything else. */
export type Drafted = { models: string[] };

/** The draft with what its readers' words put right, and what's left for its writer. */
export type Swapped<Draft extends Drafted, Found extends Finding> = { draft: Draft; left: Found[] };

type SwapChange<Draft> = { after: Draft; before: Draft };

/** Whether a reader's words pass the writer's own rules: they never add a problem that stops it. */
export function staysAsSound<Draft>(check: (draft: Draft) => readonly Pick<Finding, "stops">[]) {
  const countStops = (draft: Draft) => check(draft).filter(({ stops }) => stops).length;

  return ({ after, before }: SwapChange<Draft>): boolean => countStops(after) <= countStops(before);
}

/**
 * Puts a reader's own words where they said the draft's were wrong, so a sentence is never a reason
 * to write a whole piece again. A quote that isn't there once, word for word, is left for the writer, and so
 * are words that `keeps` refuses: then the old ones stay.
 */
export function swapWords<Draft extends Drafted, Found extends Finding>({
  draft,
  findings,
  keeps,
}: {
  draft: Draft;
  findings: readonly Found[];
  /** Whether the draft is as sound with the new words as it was. */
  keeps: (change: SwapChange<Draft>) => boolean;
}): Swapped<Draft, Found> {
  return findings.reduce<Swapped<Draft, Found>>(
    (done, finding) => {
      const { swap } = finding;
      const { models, ...pieces } = done.draft;

      const isFound =
        swap && swap.from.length >= MIN_QUOTE && countIn({ from: swap.from, value: pieces }) === 1;

      const after = isFound ? { ...swapIn({ swap, value: done.draft }), models } : null;

      return after && keeps({ after, before: done.draft })
        ? { draft: after, left: done.left }
        : { draft: done.draft, left: [...done.left, finding] };
    },
    { draft, left: [] },
  );
}
