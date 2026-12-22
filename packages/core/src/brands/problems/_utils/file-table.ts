const DELIMITERS = [",", ";", "\t", "|"] as const;
const CELL_BREAK = " | ";
const SAMPLED_ROWS = 40;
const ROWS_AROUND_PEAK = 2;

/** Reads quoted cells whole, so a comma or a line break inside one doesn't split it. */
function parseRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;

  const closeCell = () => {
    rows.at(-1)?.push(cell.trim());
    cell = "";
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text.charAt(index);

    if (quoted && character === '"' && text.charAt(index + 1) === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && character === delimiter) {
      closeCell();
    } else if (!quoted && character === "\n") {
      closeCell();
      rows.push([]);
    } else if (character !== "\r") {
      cell += character;
    }
  }

  closeCell();
  return rows.filter((row) => row.some(Boolean));
}

function pickDelimiter(text: string): string {
  const [header = ""] = text.split("\n", 1);
  const count = (delimiter: string) => header.split(delimiter).length;

  return DELIMITERS.reduce((best, next) => (count(next) > count(best) ? next : best));
}

function toNumber(cell: string): number | null {
  const compact = cell.replaceAll(/[^\d.,-]/gu, "");
  const value = Number(compact.replaceAll(",", ""));
  return /\d/u.test(compact) && !Number.isNaN(value) ? value : null;
}

/** The rows that hold each column's highest and lowest number, which is what a person asks about. */
function listPeaks(rows: readonly string[][]): number[] {
  const columns = Math.max(0, ...rows.map((row) => row.length));

  return Array.from({ length: columns }, (_, column) => column).flatMap((column) => {
    const numbers = rows.flatMap((row, index) => {
      const value = toNumber(row[column] ?? "");
      return value === null ? [] : [{ index, value }];
    });

    const [first, ...rest] = numbers;

    if (!first) {
      return [];
    }

    const high = rest.reduce((best, next) => (next.value > best.value ? next : best), first);
    const low = rest.reduce((best, next) => (next.value < best.value ? next : best), first);
    return [high.index, low.index];
  });
}

function sampleRows(rows: readonly string[][]): number[] {
  const step = Math.max(1, Math.floor(rows.length / SAMPLED_ROWS));

  const near = listPeaks(rows).flatMap((peak) =>
    Array.from(
      { length: ROWS_AROUND_PEAK * 2 + 1 },
      (_, offset) => peak + offset - ROWS_AROUND_PEAK,
    ),
  );

  const even = rows.flatMap((_, index) => (index % step === 0 ? [index] : []));

  return [...new Set([...even, ...near, rows.length - 1])]
    .filter((index) => index >= 0 && index < rows.length)
    .toSorted((a, b) => a - b);
}

/** A table's rows, one a line, with its cells apart, so no two numbers run together. */
export function toTableLines(text: string): string[] {
  return parseRows(text, pickDelimiter(text)).map((row) => row.join(CELL_BREAK));
}

/**
 * A table too long to send whole keeps real rows only: an even sample with every column's highest
 * and lowest and the rows around them, so the peak someone asks about is never cut away.
 */
export function shortenTable({ maxCharacters, text }: { maxCharacters: number; text: string }) {
  const [header = [], ...rows] = parseRows(text, pickDelimiter(text));
  const whole = [header, ...rows].map((row) => row.join(CELL_BREAK)).join("\n");

  if (whole.length <= maxCharacters) {
    return whole;
  }

  const kept = sampleRows(rows).map((index) => (rows[index] ?? []).join(CELL_BREAK));

  return [
    `(${rows.length} rows; these are some of them, with each column's highest and lowest)`,
    header.join(CELL_BREAK),
    ...kept,
  ]
    .join("\n")
    .slice(0, maxCharacters);
}
