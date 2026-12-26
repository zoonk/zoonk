import { normalizeHeader } from "./column-words";
import { type TeamDoubt, findTeamDoubts, joinTeams } from "./near-teams";
import { normalizeName } from "./person-name";
import { type ListedPerson } from "./read-people";
import {
  type Named,
  hasOneName,
  isSlipOf,
  isSureSame,
  keysOf,
  mayBeSame,
  nearKeysOf,
} from "./same-person";

export type PlannedPerson = Omit<ListedPerson, "mistyped" | "row" | "team" | "unread"> & {
  rows: number[];
  teams: string[];
};

export type KnownPerson = {
  email: string | null;
  firstDay: string | null;
  fromList: boolean;
  hasCome: boolean;
  id: string;
  isFixed: boolean;
  language: string | null;
  name: string;
  number: string | null;
  place: string | null;
  teams: string[];
};

type Side = { email: string | null; name: string; team: string | null };

/** Nobody's joined to somebody else on a name alone. */
type Doubt = { first: Side; id: string; knownId: string | null; row: number; second: Side };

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
  isFirst: boolean;
  /** Whoever has no email but this one, which can't be right. */
  mistyped: { email: string; name: string }[];
  /** On an earlier list and not on this one, when this one is of everybody. They stay unless somebody says otherwise. */
  missing: { id: string; name: string }[];
  newTeams: string[];
  same: number;
  teamDoubts: TeamDoubt[];
  /** What stood beside people and says nothing we know: the words of a line or two, or only that there was something. */
  unread: { hasColumns: boolean; words: string[] };
};

export function firstRowOf({ rows }: { rows: readonly number[] }): number {
  return rows[0] ?? 0;
}

export type Answers = Readonly<Record<string, boolean>>;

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

function addPerson(
  { doubts, people }: Joined,
  { answers, near, person }: { answers: Answers; near: readonly number[]; person: PlannedPerson },
): { index: number; person: PlannedPerson } {
  const find = (isSame: (a: Named, b: Named) => boolean) =>
    near.find((index) => people[index] && isSame(people[index], person));

  const sure = find(isSureSame);
  const index = sure ?? find(mayBeSame);
  const other = index === undefined ? undefined : people[index];

  if (index === undefined || !other) {
    return { index: people.length, person };
  }

  const id = lineDoubtId(other, person);

  if (sure === undefined) {
    doubts.push({
      first: toSide(other),
      id,
      knownId: null,
      row: firstRowOf(person),
      second: toSide(person),
    });
  }

  return sure !== undefined || answers[id] === true
    ? { index, person: merge(other, person) }
    : { index: people.length, person: withoutIdsOf(person, [other]) };
}

function toPlanned({
  mistyped: _mistyped,
  row,
  team,
  unread: _unread,
  ...person
}: ListedPerson): PlannedPerson {
  return { ...person, rows: [row], teams: team ? [team] : [] };
}

/** Many lines, so each is compared only with the ones that share an email, a number or a last name. */
function joinLines(lines: readonly ListedPerson[], answers: Answers): Joined {
  const joined: Joined = { doubts: [], people: [] };
  const placesOf = new Map<string, Set<number>>();

  for (const line of lines) {
    const listed = toPlanned(line);
    const places = new Set(keysOf(listed).flatMap((key) => [...(placesOf.get(key) ?? [])]));
    const near = [...places].toSorted((a, b) => a - b);
    const { index, person } = addPerson(joined, { answers, near, person: listed });
    joined.people[index] = person;

    for (const key of keysOf(person)) {
      placesOf.set(key, (placesOf.get(key) ?? new Set()).add(index));
    }
  }

  return joined;
}

function indexKnown(known: readonly KnownPerson[]): (person: Named) => KnownPerson[] {
  const byKey = Map.groupBy(
    known.flatMap((other, index) => nearKeysOf(other).map((key) => ({ index, key, other }))),
    ({ key }) => key,
  );

  return (person) => {
    const near = nearKeysOf(person).flatMap((key) => byKey.get(key) ?? []);
    return near.toSorted((a, b) => a.index - b.index).map(({ other }) => other);
  };
}

type Match = { doubt: Doubt | null; known: KnownPerson | null };

function findSure(person: Named, known: readonly KnownPerson[]): KnownPerson | undefined {
  return known.find((other) => isSureSame(person, other));
}

/** `known` is only whoever could be them, and `taken` whoever another line surely is. */
function findKnown(
  person: PlannedPerson,
  {
    answers,
    known,
    taken,
  }: { answers: Answers; known: readonly KnownPerson[]; taken: ReadonlySet<string> },
): Match {
  const sure = findSure(person, known);

  if (sure) {
    return { doubt: null, known: sure };
  }

  const maybe =
    known.find((other) => mayBeSame(person, other)) ??
    known.find((other) => !taken.has(other.id) && hasOneName(person, other)) ??
    known.find((other) => !taken.has(other.id) && isSlipOf(person, other));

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
    ...(normalizeName(name) !== normalizeName(known.name) && { name }),
    ...(isNewer(number, known.number) && { number }),
    ...(isNewer(place, known.place) && { place }),
  };

  const had = new Set(known.teams.map((team) => normalizeHeader(team)));
  const isMoved = person.teams.some((team) => !had.has(normalizeHeader(team)));

  return { after, id: known.id, name: known.name, teams: isMoved ? person.teams : [] };
}

/**
 * The same function answers the page and does the import, so nothing happens that wasn't shown.
 *
 * A file is taken to be of everybody, and a few pasted names aren't, unless they hold most of the ones listed
 * before.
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
  teams?: readonly string[];
}): ListPlan {
  const teamDoubts = findTeamDoubts(listed, { teams: hadTeams });
  const lines = joinTeams(listed, { answers, doubts: teamDoubts });
  const { doubts, people } = joinLines(lines, answers);
  const listNear = indexKnown(known);

  const taken = new Set(people.flatMap((person) => findSure(person, listNear(person))?.id ?? []));

  const matched = people.map((person) => ({
    ...findKnown(person, { answers, known: listNear(person), taken }),
    person,
  }));

  const found = new Set(matched.flatMap((match) => (match.known ? [match.known.id] : [])));

  const linesOf = new Map<KnownPerson, PlannedPerson>();

  // Two lines somebody said are the same person: whatever the later one says is so.
  for (const { known: person, person: line } of matched) {
    if (person) {
      const earlier = linesOf.get(person) ?? line;
      const teams = line.teams.length > 0 ? line.teams : earlier.teams;
      linesOf.set(person, { ...merge(line, earlier), name: line.name, teams });
    }
  }

  const changes = [...linesOf].map(([person, line]) => {
    const others = known.filter((other) => other !== person);
    return findChange(withoutIdsOf(line, others), person);
  });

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

  const slips = new Map(listed.flatMap(({ mistyped, row }) => (mistyped ? [[row, mistyped]] : [])));

  const mistyped = matched.flatMap(({ known: match, person }) => {
    const email = person.rows.flatMap((row) => slips.get(row) ?? [])[0];
    return email && !person.email && !match?.email ? [{ email, name: person.name }] : [];
  });

  const had = new Set(hadTeams.map((team) => normalizeHeader(team)));

  return {
    added,
    changed,
    doubts: [...doubts, ...matched.flatMap(({ doubt }) => (doubt ? [doubt] : []))],
    isFirst: known.length <= 1,
    missing: isOfEverybody ? missing.map(({ id, name }) => ({ id, name })) : [],
    mistyped,
    newTeams: teams.filter((team) => !had.has(normalizeHeader(team))),
    same: changes.length - changed.length,
    teamDoubts,
    unread: {
      hasColumns: listed.some(({ unread }) => unread === ""),
      words: [...new Set(listed.flatMap(({ unread }) => unread || []))],
    },
  };
}
