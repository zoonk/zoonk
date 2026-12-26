import { normalizeHeader } from "./column-words";
import { type KnownPerson, type PersonChange, type PlannedPerson, findChange } from "./find-change";
import { type TeamDoubt, findTeamDoubts, joinTeams } from "./near-teams";
import { isWholeName } from "./person-name";
import { type ListedPerson } from "./read-people";
import {
  type Named,
  hasOneName,
  isSameName,
  isSlipOf,
  isSureSame,
  keysOf,
  mayBeSame,
  nearKeysOf,
} from "./same-person";

type Side = { email: string | null; name: string; team: string | null };

/** Nobody's joined to somebody else on a name alone. */
type Doubt = {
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

export type ListPlan = {
  added: PlannedPerson[];
  changed: PersonChange[];
  doubts: Doubt[];
  isFirst: boolean;
  /** Whoever has no email but this one, which can't be right. */
  mistyped: { email: string; name: string }[];
  /** On an earlier list and not on this one, when this one is of everybody. They stay unless somebody says otherwise. */
  missing: { id: string; name: string }[];
  /** `lines` are whoever is in it, by `keyOfLine`. Taken out by its id, nobody goes in it. */
  newTeams: { id: string; lines: string[]; name: string }[];
  same: number;
  teamDoubts: TeamDoubt[];
  /** What stood beside people and says nothing we know: the words of a line or two, or only that there was something. */
  unread: {
    columns: string[];
    days: { day: string; name: string }[];
    hasColumns: boolean;
    words: string[];
  };
};

export function firstRowOf({ rows }: { rows: readonly number[] }): number {
  return rows[0] ?? 0;
}

/** What stands for somebody on the page before the list is added: their line, or who they are already. */
function keyOfLine(person: { id: string } | { rows: readonly number[] }): string {
  return "id" in person ? person.id : String(firstRowOf(person));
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
    leads: [...into.leads, ...person.leads],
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

/** One whole name on two lines, for two teams, and nothing that tells them apart. */
function isOnTwice(one: PlannedPerson, other: PlannedPerson): boolean {
  return (
    isWholeName(one.name) &&
    isSameName(one, other) &&
    (!one.firstDay || !other.firstDay || one.firstDay === other.firstDay) &&
    other.teams.some((team) => !one.teams.includes(team))
  );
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
      into: firstRowOf(other),
      isLikely: isOnTwice(other, person),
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
  lead: _lead,
  mistyped: _mistyped,
  notDay: _notDay,
  row,
  sheet: _sheet,
  unread: _unread,
  ...person
}: ListedPerson): PlannedPerson {
  return { ...person, rows: [row] };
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
      into: null,
      isLikely: isWholeName(person.name) && isSameName(person, maybe),
      knownId: maybe.id,
      row: firstRowOf(person),
      second: toSide(person),
    },
    known: answers[id] === true ? maybe : null,
  };
}

function toNewTeamId(team: string): string {
  return `new:${normalizeHeader(team)}`;
}

/**
 * The same function answers the page and does the import, so nothing happens that wasn't shown.
 *
 * A file is taken to be of everybody, and a few pasted names aren't, unless they hold most of the ones listed
 * before.
 */
export function planList({
  answers = {},
  columns = [],
  isFile = true,
  isWhole = true,
  known,
  listed,
  out = [],
  seenIds = [],
  teams: hadTeams = [],
  unused = [],
}: {
  answers?: Answers;
  /** The names of the ones we didn't use. */
  columns?: readonly string[];
  isFile?: boolean;
  /** Only one we read all of can say that somebody isn't on it. */
  isWhole?: boolean;
  known: readonly KnownPerson[];
  listed: readonly ListedPerson[];
  /** Lines and new teams somebody took out, as `keyOfLine` and the team's `id` say them. */
  out?: readonly string[];
  /** Whoever is written on it, and not as one of its people. */
  seenIds?: readonly string[];
  teams?: readonly string[];
  /** The sheets nobody was read from, and the names that stand elsewhere. */
  unused?: readonly string[];
}): ListPlan {
  const isOut = new Set(out);
  const teamDoubts = findTeamDoubts(listed, { teams: hadTeams });

  const lines = joinTeams(listed, { answers, doubts: teamDoubts }).map((line) => ({
    ...line,
    teams: line.teams.filter((team) => !isOut.has(toNewTeamId(team))),
  }));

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
    ({ after, id, teams }) => !isOut.has(id) && (Object.keys(after).length > 0 || teams.length > 0),
  );

  const added = matched
    .filter((match) => !match.known && !isOut.has(keyOfLine(match.person)))
    .map(({ person }) => withoutIdsOf(person, known));

  const before = known.filter(({ fromList }) => fromList);
  const seen = new Set(seenIds);
  const missing = before.filter(({ id }) => !found.has(id) && !seen.has(id));
  const isOfEverybody = isWhole && (isFile || missing.length * 2 < before.length);

  const slips = new Map(listed.flatMap(({ mistyped, row }) => (mistyped ? [[row, mistyped]] : [])));

  const mistyped = matched.flatMap(({ known: match, person }) => {
    const email = person.rows.flatMap((row) => slips.get(row) ?? [])[0];
    return email && !person.email && !match?.email ? [{ email, name: person.name }] : [];
  });

  const had = new Set(hadTeams.map((team) => toNewTeamId(team)));

  const inTeams = Map.groupBy(
    [...added, ...changed].flatMap((person) =>
      person.teams.map((team) => ({ line: keyOfLine(person), team })),
    ),
    ({ team }) => toNewTeamId(team),
  );

  return {
    added,
    changed,
    doubts: [...doubts, ...matched.flatMap(({ doubt }) => (doubt ? [doubt] : []))],
    isFirst: known.length <= 1,
    missing: isOfEverybody ? missing.map(({ id, name }) => ({ id, name })) : [],
    mistyped,
    newTeams: [...inTeams].flatMap(([id, inIt]) =>
      had.has(id)
        ? []
        : [{ id, lines: inIt.map(({ line }) => line), name: inIt.at(-1)?.team ?? "" }],
    ),
    same: changes.filter(({ after, teams }) => Object.keys(after).length + teams.length === 0)
      .length,
    teamDoubts,
    unread: {
      columns: [...columns],
      days: listed.flatMap(({ name, notDay }) => (notDay ? [{ day: notDay, name }] : [])),
      hasColumns: listed.some(({ unread }) => unread === ""),
      words: [...new Set([...listed.flatMap(({ unread }) => unread || []), ...unused])],
    },
  };
}
