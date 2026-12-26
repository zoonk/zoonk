import { isDeepStrictEqual } from "node:util";
import { type Dropped } from "../_utils/list-contract";
import { type KnownPerson } from "./find-change";
import { findSeen } from "./find-seen";
import { cutPeopleHeader, matchColumns } from "./match-columns";
import { isWholeName, normalizeName } from "./person-name";
import { type ListedPerson, readPeople } from "./read-people";
import { type ReadSheets, type Sheet } from "./read-rows";
import { isUnnamedSheet } from "./sheet-name";

function areOne(one: ListedPerson, other: ListedPerson): boolean {
  return (
    (!one.email || !other.email || one.email === other.email) &&
    (!one.number || !other.number || one.number === other.number)
  );
}

type OnTwo = {
  /** Each tab is of other people, so somebody on two is in both of their teams. */
  isInBoth: boolean;
};

function fillFrom(
  one: ListedPerson,
  { isInBoth, other }: OnTwo & { other: ListedPerson },
): ListedPerson {
  const isBoth = isInBoth || one.teams.length === 0;

  return {
    ...one,
    email: one.email ?? other.email,
    firstDay: one.firstDay ?? other.firstDay,
    language: one.language ?? other.language,
    lead: one.lead ?? other.lead,
    leads: isBoth ? [...one.leads, ...other.leads] : one.leads,
    number: one.number ?? other.number,
    place: one.place ?? other.place,
    teams: isBoth ? [...new Set([...one.teams, ...other.teams])] : one.teams,
  };
}

/** A workbook has a sheet for each year, with the same people: a whole name that's once in each is one of them. */
function joinSheets(
  sheets: readonly (readonly ListedPerson[])[],
  { isInBoth }: OnTwo,
): ListedPerson[] {
  const joined: ListedPerson[] = [];

  for (const people of sheets) {
    const placesOf = Map.groupBy(joined.keys(), (at) => normalizeName(joined[at]?.name ?? ""));
    const timesIn = Map.groupBy(people, ({ name }) => normalizeName(name));

    for (const person of people) {
      const name = normalizeName(person.name);
      const [at, ...others] = placesOf.get(name) ?? [];
      const before = at === undefined ? undefined : joined[at];

      const isSame =
        before !== undefined &&
        others.length === 0 &&
        timesIn.get(name)?.length === 1 &&
        isWholeName(person.name) &&
        areOne(before, person);

      if (isSame && at !== undefined) {
        joined[at] = fillFrom(before, { isInBoth, other: person });
      } else {
        joined.push(person);
      }
    }
  }

  return joined;
}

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

/** Of ten people on their tabs, how many are on one alone. The same ones on each are a list for each month. */
const MOST_ON_ONE = 0.8;

export function readPeopleSheets(sheets: readonly Sheet[], asked: Asked): ListedPerson[] {
  const { kept } = pickSheets(sheets, asked);
  // With no column that says it, somebody's team is the tab they're on.
  const isByTab = kept.length > 1 && kept.every(({ columns }) => columns?.team === undefined);

  const onEach = kept.map(({ name, people }) =>
    people.map((person) => ({ ...person, sheet: kept.length > 1 ? name : null })),
  );

  const people = joinSheets(onEach, { isInBoth: false });
  const isInBoth = people.length >= onEach.flat().length * MOST_ON_ONE;

  const inTeams = onEach.map((tab) =>
    tab.map((person) =>
      isByTab && person.sheet && !isUnnamedSheet(person.sheet)
        ? {
            ...person,
            leads: person.lead ? [{ lead: person.lead, team: person.sheet }] : [],
            teams: [person.sheet],
          }
        : person,
    ),
  );

  return (isInBoth ? joinSheets(inTeams, { isInBoth }) : people).map((person, row) => ({
    ...person,
    row,
  }));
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
