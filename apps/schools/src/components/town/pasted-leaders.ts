import { normalizeForSearch } from "@zoonk/utils/string";

const EMAIL_IN = /[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+/u;

export type TypedLeader = { email: string; name: string };
type Row = { id: string; name: string };
type Line = { cells: string[]; email: string };

/** One line of a spreadsheet: its cells, with the address taken out wherever it is. An empty row has none. */
function readLine(line: string): Line {
  const email = EMAIL_IN.exec(line)?.[0] ?? "";

  const cells = line
    .split(/[\t;]/u)
    .map((cell) => cell.replace(email, "").replaceAll(/[<>"]/gu, "").trim())
    .filter(Boolean);

  return { cells, email };
}

const isEmpty = ({ cells, email }: Line) => cells.length === 0 && email === "";

/** The names of the columns, copied with the rows: there are several, and every other line has an address. */
function isHeader([first, ...rest]: readonly Line[]): boolean {
  const others = rest.filter((line) => !isEmpty(line));
  const isTitles = first !== undefined && first.email === "" && first.cells.length > 1;
  return isTitles && others.length > 0 && others.every(({ email }) => email !== "");
}

/** Schools by name. Two of one name are nobody's to guess between. */
function toIds(schools: readonly Row[]): Map<string, string> {
  return new Map(
    [...Map.groupBy(schools, ({ name }) => normalizeForSearch(name))].flatMap(
      ([name, [only, another]]) => (only && !another ? [[name, only.id] as const] : []),
    ),
  );
}

export type PastedLeaders = {
  leaders: Map<string, TypedLeader>;
  /** Lines nobody can tell the school of, as they read, for somebody to type in themselves. */
  unplaced: string[];
};

/**
 * Principals copied from a spreadsheet, each to their school. A line that names a school is that school's. Where the
 * lines hold only people, they go down in order from where they were pasted, an empty row being a school with nobody.
 * A line with more in it than a person, and no school we know, is left out and said: its place in the list says
 * nothing. Null for an ordinary word or address.
 */
export function readPastedLeaders({
  from,
  schools,
  text,
}: {
  /** The school whose box it was pasted in. */
  from: string;
  schools: readonly Row[];
  text: string;
}): PastedLeaders | null {
  const lines = text.trimEnd().split(/\r?\n/u);

  if (lines.length < 2 && !text.includes("\t")) {
    return null;
  }

  const ids = toIds(schools);
  const findSchool = ({ cells }: Line) => cells.find((cell) => ids.has(normalizeForSearch(cell)));
  const every = lines.map((line) => readLine(line));
  const isTitled = isHeader(every) && !every.slice(0, 1).some((line) => findSchool(line));
  const read = isTitled ? every.slice(1) : every;

  const isInOrder =
    read.every(({ cells }) => cells.length < 2) && !read.some((line) => findSchool(line));

  const start = schools.findIndex(({ id }) => id === from);

  const leaders = new Map<string, TypedLeader>();
  const unplaced: string[] = [];

  for (const [index, line] of read.entries()) {
    const school = findSchool(line);
    const name = line.cells.find((cell) => cell !== school) ?? "";

    const id = isInOrder
      ? schools[Math.max(0, start) + index]?.id
      : ids.get(normalizeForSearch(school ?? ""));

    if (name || line.email) {
      if (id && !leaders.has(id)) {
        leaders.set(id, { email: line.email, name });
      } else {
        unplaced.push(line.cells.join(", ") || line.email);
      }
    }
  }

  return { leaders, unplaced };
}
