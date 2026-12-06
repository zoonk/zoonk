import { type DataObservation } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { type DataCell } from "./data-grids";

type PrintedValue = Pick<DataObservation, "status" | "value">;

const SUPPRESSED_MARKS = new Set(["x", "c", "f", "conf", "confidential", "suppressed"]);
const MISSING_MARKS = new Set(["", "-", "—", "–", ".", "..", "...", "…", "na", "n/a", "null", ":"]);

const FOOTNOTE_MARK = /(?:\s*(?:\([\p{L}\d]{1,3}\)|\[[\p{L}\d]{1,3}\]|[¹²³⁰-⁹ᵃ-ᶻ]+|\*+))+$/u;
const MACHINE_NUMBER = /^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu;

const VALID_AMOUNT =
  /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+|\d{1,3}(?<group>[., '’])\d{3}(?:\k<group>\d{3})*(?:(?!\k<group>)[.,]\d+)?)$/u;

function cleanPrinted(printed: string): string {
  return printed.replace(FOOTNOTE_MARK, "").replaceAll("−", "-").trim();
}

function readNumber({
  cell,
  language,
  machineNumbers,
}: {
  cell: DataCell;
  language: string;
  machineNumbers: boolean;
}): number | null {
  if (cell.machine !== null) {
    return cell.machine;
  }

  const text = cleanPrinted(cell.printed).replace(/\s*[%‰]$/u, "");

  if (machineNumbers && MACHINE_NUMBER.test(text)) {
    return Number(text);
  }

  return VALID_AMOUNT.test(text)
    ? parseLocalizedNumber({ locale: language, text: text.replaceAll(/['’]/gu, "") })
    : null;
}

function isSuppressed(printed: string): boolean {
  const mark = printed
    .trim()
    .replaceAll(/^[[(]|[\])]$/gu, "")
    .replace(/\.$/u, "")
    .toLowerCase();

  return SUPPRESSED_MARKS.has(mark) || SUPPRESSED_MARKS.has(cleanPrinted(mark));
}

export function readPrintedValue(input: {
  categorical: boolean;
  cell: DataCell;
  language: string;
  machineNumbers: boolean;
}): PrintedValue {
  const { printed } = input.cell;

  if (isSuppressed(printed)) {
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
