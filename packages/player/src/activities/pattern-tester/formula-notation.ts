import { isSpreadsheetFormula } from "@zoonk/core/library/activities/templates/_utils/pattern-checks";

/** An example of how to write a formula with this task's inputs, in the notation it uses. */
export function formulaPlaceholder(names: readonly string[]): string {
  const [first = "x", second] = names;

  if (isSpreadsheetFormula(names)) {
    return `=${first}*${second ?? "2"}`;
  }

  const doubled = first.length === 1 ? `2${first}` : `2 × ${first}`;
  return `${doubled} + ${second ?? "1"}`;
}

/** A formula that works, written as the learner would type it. */
export function shownFormula({ names, solution }: { names: readonly string[]; solution: string }) {
  const formula = solution.trim().replace(/^=/u, "");
  return isSpreadsheetFormula(names) ? `=${formula}` : formula;
}
