const CELL = /^[A-Z]{1,3}\d+$/iu;

/** Inputs named like spreadsheet cells (A1, B2) mean a spreadsheet formula; others are algebra. */
export function isSpreadsheetFormula(names: readonly string[]): boolean {
  return names.length > 0 && names.every((name) => CELL.test(name));
}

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
