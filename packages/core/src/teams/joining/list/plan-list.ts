import { normalizeHeader } from "./column-words";
import {
  type KnownPerson,
  type PersonChange,
  type PlannedPerson,
  findChange,
  withChange,
} from "./find-change";
import { type NewLead, findLeads } from "./find-leads";
import {
  type Answers,
  type Doubt,
  type Line,
  firstRowOf,
  joinLines,
  merge,
  withoutIdsOf,
} from "./join-lines";
import { matchKnown } from "./match-known";
import { type TeamDoubt, findTeamDoubts, joinTeams } from "./near-teams";
import { type ListedPerson } from "./read-people";

export type ListPlan = {
  added: PlannedPerson[];
  changed: PersonChange[];
  doubts: Doubt[];
  isFirst: boolean;
  /** Whoever leads one of these teams from now on, and is somebody there or on the list. */
  leads: NewLead[];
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

/** What stands for somebody on the page before the list is added: their line, or who they are already. */
function keyOfLine(person: { id: string } | { rows: readonly number[] }): string {
  return "id" in person ? person.id : String(firstRowOf(person));
}

/** Somebody on two tabs has it on each, and it's said once. */
function findNotDays(listed: readonly ListedPerson[]): { day: string; name: string }[] {
  const days = listed.flatMap(({ name, notDay }) => (notDay ? [{ day: notDay, name }] : []));
  return [...new Map(days.map((one) => [`${one.day}:${one.name}`, one])).values()];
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
  const { doubts: knownDoubts, knownOf } = matchKnown(people, { answers, known });
  const matched = people.map((person) => ({ known: knownOf.get(person) ?? null, person }));

  const found = new Set(matched.flatMap((match) => (match.known ? [match.known.id] : [])));

  const linesOf = new Map<KnownPerson, Line>();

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
    // Of two addresses that are theirs, the one we have stays.
    const email = line.emails.find((one) => one === person.email) ?? line.email;
    return findChange(withoutIdsOf({ ...line, email }, others), person);
  });

  const changed = changes.filter(
    ({ after, id, teams }) => !isOut.has(id) && (Object.keys(after).length > 0 || teams.length > 0),
  );

  const added = matched
    .filter((match) => !match.known && !isOut.has(keyOfLine(match.person)))
    .map(({ person: { emails: _emails, leads: _leads, phone: _phone, ...person } }) =>
      withoutIdsOf(person, known),
    );

  const changeOf = new Map(changed.map((change) => [change.id, change]));

  // As they'll be once it's added, so whoever leads by an email it brings leads at once.
  const knownAfter = known.map((person) => withChange(person, changeOf.get(person.id)));

  const leads = findLeads(
    matched
      .filter(({ known: match }) => !match?.isFixed)
      .map(({ known: match, person }) => ({ ...person, line: keyOfLine(match ?? person) }))
      .filter(({ line }) => !isOut.has(line)),
    [...knownAfter, ...added.map((person) => ({ ...person, leads: [] }))],
  );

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
    doubts: [...doubts, ...knownDoubts],
    isFirst: known.length <= 1,
    leads,
    missing: isOfEverybody ? missing.map(({ id, name }) => ({ id, name })) : [],
    mistyped,
    newTeams: [...inTeams].flatMap(([id, inIt]) =>
      had.has(id)
        ? []
        : [{ id, lines: inIt.map(({ line }) => line), name: inIt.at(-1)?.team ?? "" }],
    ),
    same: changes.filter(
      ({ after, name, teams }) =>
        Object.keys(after).length + teams.length === 0 && !leads.some((lead) => lead.name === name),
    ).length,
    teamDoubts,
    unread: {
      columns: [...columns],
      days: findNotDays(listed),
      hasColumns: listed.some(({ unread }) => unread === ""),
      words: [...new Set([...listed.flatMap(({ unread }) => unread || []), ...unused])],
    },
  };
}
