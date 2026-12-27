import { normalizeForSearch } from "@zoonk/utils/string";

const EMAIL_IN = /[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+/u;

export type TypedLeader = { email: string; name: string };
type Row = { id: string; name: string };

/** One line of a spreadsheet: its cells, with the address taken out wherever it is. */
function readLine(line: string) {
  const email = EMAIL_IN.exec(line)?.[0] ?? "";

  const cells = line
    .split(/[\t;]/u)
    .map((cell) => cell.replace(email, "").replaceAll(/[<>"]/gu, "").trim())
    .filter(Boolean);

  return { cells, email };
}

/**
 * Principals copied from a spreadsheet, each to their school. A line that names a school is that school's, and one
 * that doesn't is the next in order from where it was pasted. Null for an ordinary word or address.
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
}): Map<string, TypedLeader> | null {
  const lines = text.split(/\r?\n/u).filter((line) => line.trim() !== "");

  if (lines.length < 2 && !text.includes("\t")) {
    return null;
  }

  const byName = new Map(schools.map(({ id, name }) => [normalizeForSearch(name), id]));

  const inOrder = schools.slice(
    Math.max(
      0,
      schools.findIndex(({ id }) => id === from),
    ),
  );

  const read = lines.map((line) => readLine(line));
  const named = read.map(({ cells }) => cells.find((cell) => byName.has(normalizeForSearch(cell))));
  const isNamed = named.some(Boolean);

  return new Map(
    read.flatMap(({ cells, email }, index): [string, TypedLeader][] => {
      const school = named[index];
      const id = isNamed ? byName.get(normalizeForSearch(school ?? "")) : inOrder[index]?.id;
      const name = cells.find((cell) => cell !== school) ?? "";
      return id && (name || email) ? [[id, { email, name }]] : [];
    }),
  );
}
