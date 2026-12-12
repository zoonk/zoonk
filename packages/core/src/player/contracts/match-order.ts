import { stripWrappingQuotes } from "@zoonk/utils/string";
import { type MatchColumnsStepContent } from "../../library/steps/contract/language-exercises";

/** Assign shuffled cards to non-answer rows. Repeated labels can make a perfect assignment impossible. */
export function hideMatchPairs<T extends string | number>({
  pairs,
  right,
}: {
  pairs: MatchColumnsStepContent["pairs"];
  right: T[];
}): T[] {
  const answers = new Map<string, Set<string>>();

  for (const pair of pairs) {
    const left = stripWrappingQuotes(pair.left);
    const labels = answers.get(left) ?? new Set<string>();
    labels.add(stripWrappingQuotes(pair.right));
    answers.set(left, labels);
  }

  const rightLabels = right.map((card: string | number) =>
    stripWrappingQuotes(typeof card === "number" ? (pairs[card]?.right ?? "") : card),
  );

  const choices = pairs.map((pair) => {
    const labels = answers.get(stripWrappingQuotes(pair.left));

    return rightLabels.flatMap((label, index) => (labels?.has(label) ? [] : [index]));
  });

  const owners = new Map<number, number>();

  function place(row: number, seen: Set<number>): boolean {
    const cards = choices[row] ?? [];
    const free = cards.find((card) => !owners.has(card));

    if (free !== undefined) {
      owners.set(free, row);
      return true;
    }

    for (const card of cards) {
      const owner = owners.get(card);

      if (owner !== undefined && !seen.has(card) && place(owner, seen.add(card))) {
        owners.set(card, row);
        return true;
      }
    }

    return false;
  }

  const remaining = pairs.flatMap((_, row) => (place(row, new Set()) ? [] : [row]));
  const result = [...right];

  for (const [card, text] of right.entries()) {
    const row = owners.get(card) ?? remaining.shift();

    if (row !== undefined) {
      result[row] = text;
    }
  }

  return result;
}
