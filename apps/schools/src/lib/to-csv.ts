/** A spreadsheet runs what starts with one of these, so a name that does is written as text. */
const RUNS = /^[=+\-@\t\r]/u;

function toField(value: string): string {
  const text = RUNS.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
}

/** With the mark that makes Excel read accents. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return `\uFEFF${rows.map((row) => row.map((value) => toField(value)).join(",")).join("\r\n")}\r\n`;
}
