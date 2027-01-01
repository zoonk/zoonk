import { toSchoolSearch } from "../official-schools/official-school";
import { toRowId } from "./duolingo";
import { type ImportContent } from "./import-content";

const toParts = (text: string) => text.split(/\s+/u).filter(Boolean);

/** "O'Neil" is one word and also two, since a list and a school each write it in their own way. */
const toWords = (part: string) =>
  [part, ...part.split(/[^\p{L}\p{N}]+/u)].map((word) => toSchoolSearch(word)).filter(Boolean);

/** Whether some words say one of these names whole. Part of a longer word is somebody else: "Ana" isn't in "Mariana". */
function findNames(names: readonly string[]): (text: string) => boolean {
  const searched = names
    .map((name) =>
      toParts(name).flatMap((part) => (toWords(part).length > 0 ? [toWords(part)] : [])),
    )
    .filter((parts) => parts.length > 0);

  return (text) => {
    const words = new Set(toParts(text).flatMap((part) => toWords(part)));

    return searched.some((parts) =>
      parts.every(
        ([whole = "", ...split]) =>
          words.has(whole) || (split.length > 1 && split.every((word) => words.has(word))),
      ),
    );
  };
}

/**
 * A list without these people: every line they came from, that names one of them or that somebody said is theirs is
 * empty and stays where it was, since an answer finds its line by its number. The others keep theirs.
 */
export function forgetLines(
  { answers, duolingo, filled, lines, sheets, ...rest }: ImportContent,
  { ids, names }: { ids: readonly string[]; names: readonly string[] },
): ImportContent {
  const isTheirs = findNames(names);

  const known = new Set([
    ...ids.flatMap((id) => lines?.[id] ?? []),
    ...Object.entries(answers.rows).flatMap(([id, { name = "" }]) => (isTheirs(name) ? [id] : [])),
  ]);

  const isGone = (id: string, text: string) => known.has(id) || isTheirs(text);

  // One account is one student, whatever each of their classes calls them.
  const accounts = new Set(
    duolingo?.flatMap(({ account, name }, index) =>
      isGone(toRowId(index), name) ? [account] : [],
    ),
  );

  const gone = new Set([
    ...known,
    ...sheets.flatMap(({ rows }, sheet) =>
      rows.flatMap((row, index) => {
        const id = `${sheet}.${index + 1}`;
        return isGone(id, row.join(" ")) ? [id] : [];
      }),
    ),
    ...(duolingo ?? []).flatMap(({ account }, index) =>
      accounts.has(account) ? [toRowId(index)] : [],
    ),
  ]);

  return {
    ...rest,
    answers: {
      ...answers,
      rows: Object.fromEntries(Object.entries(answers.rows).filter(([id]) => !gone.has(id))),
    },
    duolingo: duolingo?.map((line) => (accounts.has(line.account) ? { ...line, name: "" } : line)),
    filled: filled.filter(({ id }) => !ids.includes(id)),
    lines: lines && Object.fromEntries(Object.entries(lines).filter(([id]) => !ids.includes(id))),
    sheets: sheets.map(({ name, rows }, sheet) => ({
      name,
      rows: rows.map((row, index) => (gone.has(`${sheet}.${index + 1}`) ? row.map(() => "") : row)),
    })),
  };
}
