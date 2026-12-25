import { isSpreadsheetFormula } from "@zoonk/core/library/activities/templates/_utils/pattern-checks";

export function formulaPlaceholder(names: readonly string[]): string {
  const [first = "x", second] = names;

  if (isSpreadsheetFormula(names)) {
    return `=${first}*${second ?? "2"}`;
  }

  const doubled = first.length === 1 ? `2${first}` : `2 × ${first}`;
  return `${doubled} + ${second ?? "1"}`;
}

export function shownFormula({ names, solution }: { names: readonly string[]; solution: string }) {
  const formula = solution.trim().replace(/^=/u, "");
  return isSpreadsheetFormula(names) ? `=${formula}` : formula;
}
