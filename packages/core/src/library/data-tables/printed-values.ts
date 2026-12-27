import { type DataObservation } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { type DataCell } from "./data-grids";

type PrintedValue = Pick<DataObservation, "status" | "value">;

const SUPPRESSED_LETTERS = new Set(["x", "c", "f"]);
const SUPPRESSED_WORDS = new Set(["conf", "confidential", "suppressed"]);
const MISSING_MARKS = new Set(["", "-", "—", "–", ".", "..", "...", "…", "na", "n/a", "null", ":"]);

const FOOTNOTE_MARK = /(?:\s*(?:\([\p{L}\d]{1,3}\)|\[[\p{L}\d]{1,3}\]|[¹²³⁰-⁹ᵃ-ᶻ]+|\*+))+$/u;
/** "1.234" can be one thousand or one point two; "0.760" and "1234.567" can only be decimals. */
const AMBIGUOUS_AMOUNT = /^[+-]?[1-9]\d{0,2}[.,]\d{3}$/u;

const VALID_AMOUNT =
  /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+|\d{1,3}(?<group>[., '’])\d{3}(?:\k<group>\d{3})*(?:(?!\k<group>)[.,]\d+)?)$/u;

function cleanPrinted(printed: string): string {
  return printed.replace(FOOTNOTE_MARK, "").replaceAll("−", "-").trim();
}

function readNumber({ cell, language }: { cell: DataCell; language: string }): number | null {
  if (cell.machine !== null) {
    return cell.machine;
  }

  const text = cleanPrinted(cell.printed).replace(/\s*[%‰]$/u, "");

  return VALID_AMOUNT.test(text) && !AMBIGUOUS_AMOUNT.test(text)
    ? parseLocalizedNumber({ locale: language, text: text.replaceAll(/['’]/gu, "") })
    : null;
}

function isSuppressed({ lettered, printed }: { lettered: boolean; printed: string }): boolean {
  const mark = printed
    .trim()
    .replaceAll(/^[[(]|[\])]$/gu, "")
    .replace(/\.$/u, "")
    .toLowerCase();

  return [mark, cleanPrinted(mark)].some(
    (text) => SUPPRESSED_WORDS.has(text) || (!lettered && SUPPRESSED_LETTERS.has(text)),
  );
}

/** Whether the table's categories are letters, such as grades from A to F, so C and F are two of them. */
export function hasLetterCategories(printed: readonly string[]): boolean {
  return printed
    .map((text) => cleanPrinted(text).toLowerCase())
    .some((text) => /^\p{L}$/u.test(text) && !SUPPRESSED_LETTERS.has(text));
}

export function readPrintedValue(input: {
  categorical: boolean;
  cell: DataCell;
  language: string;
  /** See `hasLetterCategories`. */
  lettered?: boolean;
}): PrintedValue {
  const { printed } = input.cell;

  if (isSuppressed({ lettered: input.categorical && Boolean(input.lettered), printed })) {
    return { status: "suppressed", value: null };
  }

  if (input.categorical) {
    const label = printed.trim().toLowerCase();
    return { status: MISSING_MARKS.has(label) ? "missing" : "value", value: null };
  }

  const value = readNumber(input);

  return value !== null && Number.isFinite(value)
    ? { status: "value", value }
    : { status: "missing", value: null };
}
