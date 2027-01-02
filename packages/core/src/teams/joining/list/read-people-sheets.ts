import { isDeepStrictEqual } from "node:util";
import { type Dropped } from "../_utils/list-contract";
import { type KnownPerson } from "./find-change";
import { findSeen } from "./find-seen";
import { cutPeopleHeader, matchColumns } from "./match-columns";
import { normalizeName } from "./person-name";
import { type ListedPerson, readPeople } from "./read-people";
import { type ReadSheets, type Sheet } from "./read-rows";
import { isTime, isUnnamedSheet } from "./sheet-name";

type Asked = { country: string; teams?: readonly string[]; today: Date };

/** The ones that hold people, and what to call what's left of them: a sheet by its name, or whoever is on it. */
function pickSheets(sheets: readonly Sheet[], { country, teams = [], today }: Asked) {
  const read = sheets.map(({ isAside = false, name, rows }) => {
    const cut = cutPeopleHeader(rows);
    const matched = matchColumns(cut, { teams });
    const found = matched ? readPeople(matched, { country, today }) : [];
    // Beside a table a line is as likely its title, so only an address there says it's about somebody.
    const people = isAside ? found.filter(({ email }) => email !== null) : found;

    return {
      columns: matched?.columns,
      columnsLeft: matched?.unused ?? [],
      isNamed: cut.above.length > 0,
      left: found.filter((person) => !people.includes(person)).map((person) => person.name),
      name,
      names: found.map((person) => person.name),
      people,
    };
  });

  const withPeople = read.filter(({ people }) => people.length > 0);
  const named = withPeople.filter(({ isNamed }) => isNamed);
  const longest = withPeople.toSorted((a, b) => b.people.length - a.people.length).slice(0, 1);
  const sure = named.length > 0 ? named : longest;

  // One that doesn't name its columns goes on from one that does, as a branch's own sheet, or is somebody's notes.
  const isKept = (sheet: (typeof read)[number]) =>
    sure.includes(sheet) ||
    (sheet.people.length > 0 &&
      sure.some(({ columns }) => isDeepStrictEqual(columns, sheet.columns)));

  const kept = read.filter((sheet) => isKept(sheet));

  return {
    columns: [...new Set(kept.flatMap(({ columnsLeft }) => columnsLeft))],
    kept,
    unused: read.flatMap((sheet) => {
      const all = sheet.name ? [sheet.name] : sheet.names;
      return isKept(sheet) ? sheet.left : all;
    }),
  };
}

type Tab = ReturnType<typeof pickSheets>["kept"][number];

/** Two different emails, or two different numbers, are two people whatever their names. */
function agree(a: ListedPerson, b: ListedPerson): boolean {
  return (["email", "firstDay", "number"] as const).every(
    (key) => a[key] === null || b[key] === null || a[key] === b[key],
  );
}

/** One list, copied for something else than who works where: whoever is on one is on each, and is the same person. */
function haveTheSamePeople(tabs: readonly Tab[]): boolean {
  const byName = tabs.map(({ people }) => Map.groupBy(people, ({ name }) => normalizeName(name)));

  return tabs.every(({ people }) =>
    people.every((person) =>
      byName.every((named) =>
        named.get(normalizeName(person.name))?.some((other) => agree(person, other)),
      ),
    ),
  );
}

/**
 * Every line as it stands, and who's on two of them is for `planList` to say. A team in a column holds. On a tab that
 * has no such column, the team is what the tab is called, unless that's a time or nobody named it.
 */
export function readPeopleSheets(sheets: readonly Sheet[], asked: Asked): ListedPerson[] {
  const { kept } = pickSheets(sheets, asked);
  const areTeams = kept.length > 1 && !haveTheSamePeople(kept);

  const lines = kept.flatMap(({ columns, name, people }) => {
    const sheet = kept.length > 1 ? name : null;

    const isTeam =
      areTeams && columns?.team === undefined && !isUnnamedSheet(name) && !isTime(name ?? "");

    return people.map((person) =>
      sheet && isTeam
        ? {
            ...person,
            leads: person.lead ? [{ lead: person.lead, team: sheet }] : [],
            sheet,
            teams: [sheet],
          }
        : { ...person, sheet },
    );
  });

  return lines.map((line, row) => ({ ...line, row }));
}

/**
 * All that's kept of a list until somebody adds it. Whoever of the company is written on it and wasn't read as one of
 * its people is named, so nobody is said to be missing from a list they're on.
 */
export function readDropped(
  { isWhole, sheets }: ReadSheets,
  { known, ...asked }: Asked & { known: readonly Pick<KnownPerson, "email" | "id" | "name">[] },
): Dropped {
  const listed = readPeopleSheets(sheets, asked);
  const picked = pickSheets(sheets, asked);

  const readAs = new Set(listed.map(({ name }) => normalizeName(name)));

  const lead = new Set(
    listed.flatMap((person) => (person.lead ? [normalizeName(person.lead)] : [])),
  );

  const seen = findSeen(sheets, known).filter(({ name }) => !readAs.has(normalizeName(name)));

  return {
    columns: picked.columns,
    isWhole,
    listed,
    seenIds: seen.map(({ id }) => id),
    unused: [
      ...picked.unused,
      ...seen.flatMap(({ name }) => (lead.has(normalizeName(name)) ? [] : [name])),
    ],
  };
}
