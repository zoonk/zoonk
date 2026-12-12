import { stripWrappingQuotes } from "@zoonk/utils/string";
import { type MatchColumnsStepContent } from "../../library/steps/contract/language-exercises";

/** Assign shuffled cards to non-answer rows. Repeated labels can make a perfect assignment impossible. */
export function hideMatchPairs({
  pairs,
  right,
}: {
  pairs: MatchColumnsStepContent["pairs"];
  right: string[];
}): string[] {
  const answers = new Map<string, Set<string>>();

  for (const pair of pairs) {
    const left = stripWrappingQuotes(pair.left);
    const labels = answers.get(left) ?? new Set<string>();
    labels.add(stripWrappingQuotes(pair.right));
    answers.set(left, labels);
  }

  const choices = pairs.map((pair) => {
    const labels = answers.get(stripWrappingQuotes(pair.left));
    return right.flatMap((text, index) => (labels?.has(stripWrappingQuotes(text)) ? [] : [index]));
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
