import { normalizeHeader } from "./column-words";
import { type TeamDoubt, findTeamDoubts, joinTeams } from "./near-teams";
import { type ListedPerson } from "./read-people";

/** Somebody of a list, once for however many lines they're on. */
export type PlannedPerson = Omit<ListedPerson, "row" | "team"> & {
  rows: number[];
  teams: string[];
};

/** Somebody the company already has. */
export type KnownPerson = {
  email: string | null;
  firstDay: string | null;
  fromList: boolean;
  /** They came in, so their email is the one they sign in with. */
  hasCome: boolean;
  id: string;
  /** Nothing this list says changes them. */
  isFixed: boolean;
  language: string | null;
  name: string;
  number: string | null;
  place: string | null;
  teams: string[];
};

type Side = { email: string | null; name: string; team: string | null };

/** Two that may be one person. Nobody's joined to somebody else on a name alone. */
type Doubt = {
  first: Side;
  id: string;
  /** Whoever the company has already, when the first is one of them. */
  knownId: string | null;
  /** The line that joins the other one when they are. */
  row: number;
  second: Side;
};

export type PersonChange = {
  after: Partial<
    Pick<KnownPerson, "email" | "firstDay" | "language" | "name" | "number" | "place">
  >;
  id: string;
  name: string;
  teams: string[];
};

export type ListPlan = {
  added: PlannedPerson[];
  changed: PersonChange[];
  doubts: Doubt[];
  /** Nobody is there yet but whoever opened the company. */
  isFirst: boolean;
  /** On an earlier list and not on this one, when this one is of everybody. They stay unless somebody says otherwise. */
  missing: { id: string; name: string }[];
  /** The teams it makes, by name. */
  newTeams: string[];
  same: number;
  teamDoubts: TeamDoubt[];
};

/** The first of the lines somebody is on. */
export function firstRowOf({ rows }: { rows: readonly number[] }): number {
  return rows[0] ?? 0;
}

/** What somebody answered to each doubt: whether it's the same person. */
export type Answers = Readonly<Record<string, boolean>>;

const MIN_SHORT_NAME = 3;

type Named = { email: string | null; name: string; number: string | null };

function sharesId(a: Named, b: Named): boolean {
  return (a.email !== null && a.email === b.email) || (a.number !== null && a.number === b.number);
}

function haveTwoNumbers(a: Named, b: Named): boolean {
  return a.number !== null && b.number !== null && a.number !== b.number;
}

/** Two different emails, or two different numbers, are two people whatever their names. */
function areApart(a: Named, b: Named): boolean {
  return (a.email !== null && b.email !== null && a.email !== b.email) || haveTwoNumbers(a, b);
}

/** The same name, or a short form of it, as Dan is of Daniel. */
function soundAlike(a: string, b: string): boolean {
  const [one, two] = [a, b].map((name) => normalizeHeader(name).split(" "));

  if (!one || !two) {
    return false;
  }

  if (one.join(" ") === two.join(" ")) {
    return true;
  }

  const [short = "", long = ""] = [one[0] ?? "", two[0] ?? ""].toSorted(
    (x, y) => x.length - y.length,
  );

  return (
    one.length > 1 &&
    two.length > 1 &&
    one.at(-1) === two.at(-1) &&
    short.length >= MIN_SHORT_NAME &&
    long.startsWith(short)
  );
}

function isSureSame(a: Named, b: Named): boolean {
  return sharesId(a, b) && soundAlike(a.name, b.name);
}

function mayBeSame(a: Named, b: Named): boolean {
  return sharesId(a, b) || (!areApart(a, b) && soundAlike(a.name, b.name));
}

/** One whole name with another email: a list from payroll often has the one people use at home. */
function hasOneName(a: Named, b: Named): boolean {
  return !haveTwoNumbers(a, b) && normalizeHeader(a.name) === normalizeHeader(b.name);
}

/** Two people can't sign in with one email or have one number, so the second comes without it. */
function withoutIdsOf(person: PlannedPerson, others: readonly Named[]): PlannedPerson {
  return {
    ...person,
    email: others.some(({ email }) => email === person.email) ? null : person.email,
    number: others.some(({ number }) => number === person.number) ? null : person.number,
  };
}

function merge(into: PlannedPerson, person: PlannedPerson): PlannedPerson {
  return {
    email: into.email ?? person.email,
    firstDay: into.firstDay ?? person.firstDay,
    language: into.language ?? person.language,
    lead: into.lead ?? person.lead,
    name: into.name.length >= person.name.length ? into.name : person.name,
    number: into.number ?? person.number,
    place: into.place ?? person.place,
    rows: [...into.rows, ...person.rows],
    teams: [...new Set([...into.teams, ...person.teams])],
  };
}

function toSide({
  email,
  name,
  teams,
}: {
  email: string | null;
  name: string;
  teams: readonly string[];
}): Side {
  return { email, name, team: teams[0] ?? null };
}

function lineDoubtId(a: PlannedPerson, b: PlannedPerson): string {
  return `${firstRowOf(a)}-${firstRowOf(b)}`;
}

type Joined = { doubts: Doubt[]; people: PlannedPerson[] };

/** Puts one more person beside the ones before: joined to whom they surely are, or to whom somebody said. */
function addPerson({ doubts, people }: Joined, person: PlannedPerson, answers: Answers): Joined {
  const sure = people.findIndex((other) => isSureSame(other, person));
  const maybe = sure === -1 ? people.findIndex((other) => mayBeSame(other, person)) : -1;
  const other = people[sure === -1 ? maybe : sure];

  if (!other) {
    return { doubts, people: [...people, person] };
  }

  const id = lineDoubtId(other, person);

  const asked =
    sure === -1
      ? [
          {
            first: toSide(other),
            id,
            knownId: null,
            row: firstRowOf(person),
            second: toSide(person),
          },
        ]
      : [];

  if (sure !== -1 || answers[id] === true) {
    return {
      doubts: [...doubts, ...asked],
      people: people.map((one) => (one === other ? merge(one, person) : one)),
    };
  }

  return { doubts: [...doubts, ...asked], people: [...people, withoutIdsOf(person, [other])] };
}

function toPlanned({ row, team, ...person }: ListedPerson): PlannedPerson {
  return { ...person, rows: [row], teams: team ? [team] : [] };
}

function keysOf({ email, name, number }: Named): string[] {
  return [email, number && `#${number}`, normalizeHeader(name).split(" ").at(-1)].filter(
    (key): key is string => Boolean(key),
  );
}

/** Many lines, so each is compared only with the ones that share an email, a number or a last name. */
function joinLines(listed: readonly ListedPerson[], answers: Answers): Joined {
  const near = Map.groupBy(
    listed.flatMap((person) => keysOf(person).map((key) => ({ key, person }))),
    ({ key }) => key,
  );

  const alone = listed.filter((person) =>
    keysOf(person).every((key) => (near.get(key)?.length ?? 0) === 1),
  );

  const isAlone = new Set(alone);
  const compared = listed.filter((person) => !isAlone.has(person));

  const joined = compared.reduce<Joined>(
    (before, person) => addPerson(before, toPlanned(person), answers),
    { doubts: [], people: [] },
  );

  return {
    doubts: joined.doubts,
    people: [...alone.map((person) => toPlanned(person)), ...joined.people].toSorted(
      (a, b) => firstRowOf(a) - firstRowOf(b),
    ),
  };
}

type Match = { doubt: Doubt | null; known: KnownPerson | null };

function findKnown(
  person: PlannedPerson,
  {
    answers,
    known,
    people,
  }: { answers: Answers; known: readonly KnownPerson[]; people: readonly PlannedPerson[] },
): Match {
  const sure = known.find((other) => isSureSame(person, other));

  if (sure) {
    return { doubt: null, known: sure };
  }

  const maybe =
    known.find((other) => mayBeSame(person, other)) ??
    known.find(
      (other) => hasOneName(person, other) && !people.some((listed) => isSureSame(listed, other)),
    );

  if (!maybe) {
    return { doubt: null, known: null };
  }

  const id = `${maybe.id}-${firstRowOf(person)}`;

  return {
    doubt: {
      first: toSide(maybe),
      id,
      knownId: maybe.id,
      row: firstRowOf(person),
      second: toSide(person),
    },
    known: answers[id] === true ? maybe : null,
  };
}

function isNewer<Value>(listed: Value | null, saved: Value | null): listed is Value {
  return listed !== null && listed !== saved;
}

function findChange(person: PlannedPerson, known: KnownPerson): PersonChange {
  const { email, firstDay, language, name, number, place } = person;

  if (known.isFixed) {
    return { after: {}, id: known.id, name: known.name, teams: [] };
  }

  // An email once signed in with is theirs. Before that, a newer list puts a wrong one right.
  const isOpen = known.email === null || !known.hasCome;

  const after = {
    ...(isOpen && isNewer(email, known.email) && { email }),
    ...(isNewer(firstDay, known.firstDay) && { firstDay }),
    ...(isNewer<string>(language, known.language) && { language }),
    ...(normalizeHeader(name) !== normalizeHeader(known.name) && { name }),
    ...(isNewer(number, known.number) && { number }),
    ...(isNewer(place, known.place) && { place }),
  };

  const had = new Set(known.teams.map((team) => normalizeHeader(team)));
  const isMoved = person.teams.some((team) => !had.has(normalizeHeader(team)));

  return { after, id: known.id, name: known.name, teams: isMoved ? person.teams : [] };
}

/**
 * What a list would do: who's new, who changes, who's on an earlier one and not here, and only the doubts. The
 * same function answers the page and does the import, so nothing happens that wasn't shown.
 *
 * A file is taken to be of everybody, and a few pasted names aren't, unless they hold most of the ones listed before.
 */
export function planList({
  answers = {},
  isFile = true,
  known,
  listed,
  teams: hadTeams = [],
}: {
  answers?: Answers;
  isFile?: boolean;
  known: readonly KnownPerson[];
  listed: readonly ListedPerson[];
  /** The company's own, by name. */
  teams?: readonly string[];
}): ListPlan {
  const teamDoubts = findTeamDoubts(listed, { teams: hadTeams });
  const lines = joinTeams(listed, { answers, doubts: teamDoubts });
  const { doubts, people } = joinLines(lines, answers);

  const matched = people.map((person) => ({
    ...findKnown(person, { answers, known, people }),
    person,
  }));

  const found = new Set(matched.flatMap((match) => (match.known ? [match.known.id] : [])));

  const changes = matched.flatMap((match) =>
    match.known
      ? [
          findChange(
            withoutIdsOf(
              match.person,
              known.filter(({ id }) => id !== match.known?.id),
            ),
            match.known,
          ),
        ]
      : [],
  );

  const changed = changes.filter(
    ({ after, teams }) => Object.keys(after).length > 0 || teams.length > 0,
  );

  const added = matched.flatMap((match) =>
    match.known ? [] : [withoutIdsOf(match.person, known)],
  );

  const before = known.filter(({ fromList }) => fromList);
  const missing = before.filter(({ id }) => !found.has(id));
  const isOfEverybody = isFile || missing.length * 2 < before.length;

  const teams = [
    ...new Map(
      people.flatMap((person) => person.teams).map((team) => [normalizeHeader(team), team]),
    ).values(),
  ];

  const had = new Set(hadTeams.map((team) => normalizeHeader(team)));

  return {
    added,
    changed,
    doubts: [...doubts, ...matched.flatMap(({ doubt }) => (doubt ? [doubt] : []))],
    isFirst: known.length <= 1,
    missing: isOfEverybody ? missing.map(({ id, name }) => ({ id, name })) : [],
    newTeams: teams.filter((team) => !had.has(normalizeHeader(team))),
    same: changes.length - changed.length,
    teamDoubts,
  };
}
