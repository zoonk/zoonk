import { normalizeHeader } from "../../joining/list/column-words";
import { type DateOrder } from "../../joining/list/read-date";
import { hasMonth } from "../_utils/printed-day";
import { PAST_WORDS } from "./past-words";
import { type PastCell, cutDay, readPastCell } from "./read-cell";

/** One of the trainings a single cell names, with what it says of it. */
export type NamedInCell = PastCell & { title: string };

const APART = /[;\n•|]|,(?!\d)/u;
/** "mar/2026", "03/2026" or "2026", which say when and not on which day. */
const PART_OF_A_DAY = /\(?\s*(?:\p{L}{3,}\.?|\d{1,2})\s?[-/. ]\s?(?:\d{4}|\d{2})\s*\)?\s*$/u;
const AROUND = /^[\s()[\]:,.–—-]+|[\s()[\]:,.–—-]+$/gu;
const LETTERS = /\p{L}{2,}/u;
/** Longer than this it's a text, and no training's name. */
const LONGEST_NAME = 300;

const WORDS: ReadonlySet<string> = new Set(
  PAST_WORDS.training
    .map((word) => normalizeHeader(word))
    .filter((word) => !word.includes(" ") && word.length > 2),
);

const PLURALS = ["s", "e", "en", "es", "i", "ns", "lar", "ler"];

/** "Treinamentos feitos" or "Trainings": what stands under it are trainings, each by its name. */
export function isTrainingsHeader(label: string): boolean {
  return normalizeHeader(label)
    .split(" ")
    .some(
      (word) =>
        WORDS.has(word) ||
        PLURALS.some((end) => word.endsWith(end) && WORDS.has(word.slice(0, -end.length))) ||
        // "Capacitações" and "formazioni" change their last letters.
        (word.endsWith("coes") && WORDS.has(`${word.slice(0, -"oes".length)}ao`)),
    );
}

function cutPartOfDay(text: string): string {
  const [part] = PART_OF_A_DAY.exec(text) ?? [];
  return part && (/\d\s?[-/.]\s?\d/u.test(part) || hasMonth(part)) ? text.replace(part, "") : text;
}

/** "NR-32 10/03/2026 LGPD 12/05/2026" has a second one right after the day of the first. */
function cutAfterDays(text: string, order: DateOrder): string[] {
  const found = cutDay(text, order);

  if (!found) {
    return [text];
  }

  const plain = text.normalize("NFKC");
  const end = plain.indexOf(found.written) + found.written.length;
  const rest = plain.slice(end);

  return LETTERS.test(rest) && cutDay(rest, order)
    ? [plain.slice(0, end), ...cutAfterDays(rest, order)]
    : [plain];
}

/** Every training a cell names, each with its own day. None for a cell that only says when. */
export function readNamed(cell: string, order: DateOrder): NamedInCell[] {
  return cell
    .split(APART)
    .map((part) => part.replaceAll(/\s+/gu, " ").trim())
    .filter((part) => part.length <= LONGEST_NAME)
    .flatMap((part) => cutAfterDays(part, order))
    .flatMap((part) => {
      const written = cutDay(part, order)?.written;

      const title = (written ? part.replace(written, " ") : cutPartOfDay(part))
        .replaceAll(/\s+/gu, " ")
        .replaceAll(AROUND, "");

      const said = readPastCell(part.replace(title, " "), order);

      return LETTERS.test(title) && !readPastCell(title, order)
        ? [{ doneOn: null, isTaken: true, validUntil: null, ...said, title }]
        : [];
    });
}
