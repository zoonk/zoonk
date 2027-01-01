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

type Who = { ids: readonly string[]; names: readonly string[] };

/** These people, as a list would name them. */
export function toListed(
  people: readonly { familyName: string | null; givenName: string; id: string }[],
): Who {
  return {
    ids: people.map(({ id }) => id),
    names: people.map((one) => [one.givenName, one.familyName].filter(Boolean).join(" ")),
  };
}

/** The lines these people came from, that name one of them or that somebody said is theirs, by number. */
function findLines({ answers, duolingo, lines, sheets }: ImportContent, { ids, names }: Who) {
  const isTheirs = findNames(names);

  const known = new Set([
    ...ids.flatMap((id) => lines?.[id] ?? []),
    ...Object.entries(answers.rows).flatMap(([id, { name = "" }]) => (isTheirs(name) ? [id] : [])),
  ]);

  const isFound = (id: string, text: string) => known.has(id) || isTheirs(text);

  // One account is one student, whatever each of their classes calls them.
  const accounts = new Set(
    duolingo?.flatMap(({ account, name }, index) =>
      isFound(toRowId(index), name) ? [account] : [],
    ),
  );

  const rows = new Set([
    ...known,
    ...sheets.flatMap((sheet, at) =>
      sheet.rows.flatMap((row, index) => {
        const id = `${at}.${index + 1}`;
        return isFound(id, row.join(" ")) ? [id] : [];
      }),
    ),
    ...(duolingo ?? []).flatMap(({ account }, index) =>
      accounts.has(account) ? [toRowId(index)] : [],
    ),
  ]);

  return { accounts, rows };
}

function pick<Value>(
  rows: Record<string, Value>,
  keeps: (id: string) => boolean,
): Record<string, Value> {
  return Object.fromEntries(Object.entries(rows).filter(([id]) => keeps(id)));
}

/** Every other line is empty and stays where it was, since an answer finds its line by its number. */
function cutList(
  { answers, duolingo, filled, lines, sheets, ...rest }: ImportContent,
  keeps: {
    account: (account: number) => boolean;
    person: (id: string) => boolean;
    row: (id: string) => boolean;
  },
): ImportContent {
  return {
    ...rest,
    answers: { ...answers, rows: pick(answers.rows, keeps.row) },
    duolingo: duolingo?.map((line) => (keeps.account(line.account) ? line : { ...line, name: "" })),
    filled: filled.filter(({ id }) => keeps.person(id)),
    lines: lines && pick(lines, keeps.person),
    sheets: sheets.map(({ name, rows }, sheet) => ({
      name,
      rows: rows.map((row, index) =>
        keeps.row(`${sheet}.${index + 1}`) ? row : row.map(() => ""),
      ),
    })),
  };
}

/** A list without these people. The others keep their lines, and so does a held student whose line names one of them. */
export function forgetLines(
  list: ImportContent,
  { held, who }: { held: Who; who: Who },
): ImportContent {
  const { accounts, rows } = findLines(list, who);
  const kept = findLines(list, held);

  return cutList(list, {
    account: (account) => !accounts.has(account) || kept.accounts.has(account),
    person: (id) => !who.ids.includes(id),
    row: (id) => !rows.has(id) || kept.rows.has(id),
  });
}

/** What a list says of these people and nobody else. Null when it doesn't name them. */
export function findTheirLines(list: ImportContent, who: Who): ImportContent | null {
  const { accounts, rows } = findLines(list, who);
  const isNamed = rows.size > 0 || list.filled.some(({ id }) => who.ids.includes(id));

  return isNamed
    ? cutList(list, {
        account: (account) => accounts.has(account),
        person: (id) => who.ids.includes(id),
        row: (id) => rows.has(id),
      })
    : null;
}
