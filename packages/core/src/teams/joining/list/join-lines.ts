import { type PlannedPerson } from "./find-change";
import { type ListedPerson } from "./read-people";
import {
  type Named,
  type Said,
  findPlainlySame,
  haveOneWholeName,
  isSureSame,
  keysOf,
  mayBeSame,
} from "./same-person";

type Side = Said & { team: string | null };

export type Led = { lead: string; team: string };

/** What a line says until the list is planned: a phone tells people apart, and a lead goes to the team. */
export type Line = PlannedPerson & {
  /** Every one it says. More than one once two lines are one person, and `email` is the first. */
  emails: string[];
  leads: Led[];
  phone: string | null;
};

/** Nobody's joined to somebody else on a name alone. */
export type Doubt = {
  first: Side;
  id: string;
  /** The line it's asked about, when both are on the list. */
  into: number | null;
  /** One whole name and nothing against it, so the page starts with a yes. */
  isLikely: boolean;
  knownId: string | null;
  row: number;
  second: Side;
};

export type Answers = Readonly<Record<string, boolean>>;

export function firstRowOf({ rows }: { rows: readonly number[] }): number {
  return rows[0] ?? 0;
}

/** Two people can't sign in with one email or have one number, so the second comes without it. */
export function withoutIdsOf<Person extends PlannedPerson>(
  person: Person,
  others: readonly Named[],
): Person {
  return {
    ...person,
    email: others.some(({ email }) => email === person.email) ? null : person.email,
    number: others.some(({ number }) => number === person.number) ? null : person.number,
  };
}

export function merge(into: Line, person: Line): Line {
  return {
    email: into.email ?? person.email,
    emails: [...into.emails, ...person.emails],
    firstDay: into.firstDay ?? person.firstDay,
    language: into.language ?? person.language,
    leads: [...into.leads, ...person.leads],
    name: into.name.length >= person.name.length ? into.name : person.name,
    number: into.number ?? person.number,
    phone: into.phone ?? person.phone,
    place: into.place ?? person.place,
    rows: [...into.rows, ...person.rows],
    teams: [...new Set([...into.teams, ...person.teams])],
  };
}

export function toSide({
  email,
  firstDay,
  name,
  number,
  phone = null,
  teams,
}: Omit<Said, "phone"> & { phone?: string | null; teams: readonly string[] }): Side {
  return { email, firstDay, name, number, phone, team: teams[0] ?? null };
}

function lineDoubtId(a: PlannedPerson, b: PlannedPerson): string {
  return `${firstRowOf(a)}-${firstRowOf(b)}`;
}

type Joined = { doubts: Doubt[]; people: Line[] };

/** One of the lines before is them for sure, or may be, which is asked and starts as no. */
function addPerson(
  { doubts, people }: Joined,
  {
    answers,
    near,
    person,
    plainAt,
  }: {
    answers: Answers;
    near: readonly number[];
    person: Line;
    /** Where the lines are that plainly are this person. */
    plainAt: number | undefined;
  },
): { index: number; person: Line } {
  const find = (isSame: (a: Named, b: Named) => boolean) =>
    near.find((index) => people[index] && isSame(people[index], person));

  const sure = find(isSureSame) ?? plainAt;
  const index = sure ?? find(mayBeSame) ?? find(haveOneWholeName);
  const other = index === undefined ? undefined : people[index];

  if (index === undefined || !other) {
    return { index: people.length, person };
  }

  const id = lineDoubtId(other, person);

  if (sure === undefined) {
    doubts.push({
      first: toSide(other),
      id,
      into: firstRowOf(other),
      isLikely: false,
      knownId: null,
      row: firstRowOf(person),
      second: toSide(person),
    });
  }

  return sure !== undefined || answers[id] === true
    ? { index, person: merge(other, person) }
    : { index: people.length, person: withoutIdsOf(person, [other]) };
}

function toLine({
  lead: _lead,
  mistyped: _mistyped,
  notDay: _notDay,
  row,
  sheet: _sheet,
  unread: _unread,
  ...person
}: ListedPerson): Line {
  return { ...person, emails: person.email ? [person.email] : [], rows: [row] };
}

/** Many lines, so each is compared only with the ones that share an email, a number or a last name. */
export function joinLines(listed: readonly ListedPerson[], answers: Answers): Joined {
  const joined: Joined = { doubts: [], people: [] };
  const placesOf = new Map<string, Set<number>>();
  const lines = listed.map((line) => toLine(line));
  const plainOf = findPlainlySame(lines);
  const plainAt = new Map<string, number>();

  for (const line of lines) {
    const places = new Set(keysOf(line).flatMap((key) => [...(placesOf.get(key) ?? [])]));
    const near = [...places].toSorted((a, b) => a - b);
    const plain = plainOf.get(line) ?? "";

    const { index, person } = addPerson(joined, {
      answers,
      near,
      person: line,
      plainAt: plainAt.get(plain),
    });

    joined.people[index] = person;

    if (plain) {
      plainAt.set(plain, plainAt.get(plain) ?? index);
    }

    for (const key of keysOf(person)) {
      placesOf.set(key, (placesOf.get(key) ?? new Set()).add(index));
    }
  }

  return joined;
}
