/** What splits or reopens a cell in some spreadsheet, quoted or not. */
const CELL_BREAKS = /["\p{Cc}\p{Zl}\p{Zp}]+/gu;

/** A spreadsheet runs a cell that starts like a formula, and people write their own names. */
const FORMULA = /^[=+\-@]/u;

function csvField(value: string): string {
  const text = value.replaceAll(CELL_BREAKS, " ").trim();
  return `"${FORMULA.test(text) ? `'${text}` : text}"`;
}

export function csvLine(fields: readonly string[]): string {
  return `${fields.map((field) => csvField(field)).join(",")}\r\n`;
}
