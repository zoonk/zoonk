/** What splits or reopens a cell in some spreadsheet, quoted or not. */
const CELL_BREAKS = /[,;"\p{Cc}\p{Zl}\p{Zp}]+/gu;

/** A spreadsheet runs a cell that starts like a formula, and people write their own names. */
const FORMULA = /^[=+\-@]/u;

function toField(value: string): string {
  const text = value.replaceAll(CELL_BREAKS, " ").trim();
  return `"${FORMULA.test(text) ? `'${text}` : text}"`;
}

/** One row of a file somebody opens in a spreadsheet. */
export function toCsvLine(fields: readonly string[]): string {
  return `${fields.map((field) => toField(field)).join(",")}\r\n`;
}

/** Tells a spreadsheet the file's letters are UTF-8, so an accent in a name survives. */
export const CSV_START = "\uFEFF";
