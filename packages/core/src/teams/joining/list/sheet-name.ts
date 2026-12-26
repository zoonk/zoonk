import { isMonthWord } from "../../proof/_utils/printed-day";
import { normalizeHeader } from "./column-words";

/** What a workbook calls a sheet nobody named, and a year, which says nothing of who or what is on it. */
const UNNAMED_SHEET =
  /^(?:sheet|plan|planilha|página|hoja|tabelle|blatt|feuil(?:le)?|foglio|arkusz|sayfa|シート|시트)?\s*\d*(?:\s*\(\d+\))?$/iu;

export function isUnnamedSheet(name: string | null): boolean {
  return UNNAMED_SHEET.test((name ?? "").trim());
}

const YEARS = /(?:19|20)\d{2}/gu;
/** "Q1", "2T", "3º trimestre", "IV kwartał", "第1四半期", "1분기". */
const QUARTER =
  /^(?:[qt][1-4]|[1-4][qt]|(?:[1-4]|iv|i{1,3})?(?:o|e|er|er?e|st|nd|rd|th)? ?(?:quarter|quartal|trimestre|trimestr|kwartal|ceyrek)(?: ?(?:[1-4]|iv|i{1,3}))?|第?[1-4]四半期|[1-4]분기)$/u;
/** Between the parts of a date, and what our languages write after a number: "enero de 2026", "2026년 1월". */
const JOINS = /^(?:\d{1,2}|d[ei]|del?|of|(?:\d{0,4}[年月日년월일]){1,3})$/u;

/** Nothing but a month, a year, a date or a quarter, in our ten languages: a list for each time and not a team. */
export function isTime(name: string): boolean {
  const words = normalizeHeader(name).normalize("NFC");
  const rest = words.replaceAll(YEARS, " ").trim();

  if (QUARTER.test(rest.replaceAll(/\s+/gu, " "))) {
    return true;
  }

  const parts = rest.split(/\s+/u).filter(Boolean);
  const isOnlyTime = parts.every((part) => isMonthWord(part) || JOINS.test(part));
  const saysOne = rest !== words || parts.length > 1 || parts.some((part) => /\p{L}/u.test(part));

  return isOnlyTime && saysOne;
}
