import { cutPeopleHeader, matchColumns } from "./match-columns";
import { isWholeName, normalizeName } from "./person-name";
import { type ListedPerson, readPeople } from "./read-people";
import { type Sheet } from "./read-rows";

function areOne(one: ListedPerson, other: ListedPerson): boolean {
  return (
    (!one.email || !other.email || one.email === other.email) &&
    (!one.number || !other.number || one.number === other.number)
  );
}

function fillFrom(one: ListedPerson, other: ListedPerson): ListedPerson {
  return {
    ...one,
    email: one.email ?? other.email,
    firstDay: one.firstDay ?? other.firstDay,
    language: one.language ?? other.language,
    lead: one.lead ?? other.lead,
    number: one.number ?? other.number,
    place: one.place ?? other.place,
    team: one.team ?? other.team,
  };
}

/** A workbook has a sheet for each year, with the same people: a whole name that's once in each is one of them. */
function joinSheets(sheets: readonly (readonly ListedPerson[])[]): ListedPerson[] {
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
        joined[at] = fillFrom(before, person);
      } else {
        joined.push(person);
      }
    }
  }

  return joined;
}

export function readPeopleSheets(
  sheets: readonly Sheet[],
  { country, teams = [], today }: { country: string; teams?: readonly string[]; today: Date },
): ListedPerson[] {
  const read = sheets.flatMap(({ name, rows }) => {
    const cut = cutPeopleHeader(rows);
    const matched = matchColumns(cut, { teams });
    const people = matched ? readPeople(matched, { country, today }) : [];
    return people.length > 0 ? [{ isNamed: cut.above.length > 0, name, people }] : [];
  });

  // Beside a sheet that names its columns, one that doesn't is somebody's notes.
  const named = read.filter(({ isNamed }) => isNamed);
  const [longest] = read.toSorted((a, b) => b.people.length - a.people.length);
  const kept = named.length > 0 ? named : [longest].filter((sheet) => sheet !== undefined);

  return joinSheets(
    kept.map(({ name, people }) =>
      people.map((person) => ({ ...person, sheet: kept.length > 1 ? name : null })),
    ),
  ).map((person, row) => ({ ...person, row }));
}
