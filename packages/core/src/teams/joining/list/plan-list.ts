import { normalizeHeader } from "./column-words";
import {
  type KnownPerson,
  type PersonChange,
  type PlannedPerson,
  findChange,
  withChange,
} from "./find-change";
import { type NewLead, findLeads } from "./find-leads";
import { type Namesake, findNamesakes } from "./find-namesakes";
import { type NeedsEmail, findWho, firstRowOf } from "./find-who";
import { type TeamDoubt, findTeamDoubts, joinTeams } from "./near-teams";
import { normalizeName } from "./person-name";
import { type ListedPerson } from "./read-people";

export type ListPlan = {
  added: PlannedPerson[];
  changed: PersonChange[];
  isFirst: boolean;
  /** Whoever leads one of these teams from now on, and is somebody there or on the list. */
  leads: NewLead[];
  /** On an earlier list and not on this one, when this one is of everybody. They stay unless somebody says otherwise. */
  missing: { id: string; name: string }[];
  /** Whoever somebody typed by the name of a person who's there, with another email. */
  namesakes: Namesake[];
  /** Whoever it leaves out until somebody types an email of their own. */
  needEmail: NeedsEmail[];
  /** `lines` are whoever is in it, by `keyOfLine`. Taken out by its id, nobody goes in it. */
  newTeams: { id: string; lines: string[]; name: string }[];
  same: number;
  teamDoubts: TeamDoubt[];
  /** Whoever on it is at the company already, changed or not. */
  there: { id: string; name: string }[];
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
  /** Whether two teams are one, or two people, by the question's id. One left out is two. */
  answers?: Readonly<Record<string, boolean>>;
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

  // A file goes by its emails. What somebody types line by line can be asked about.
  const namesakes = isFile || isWhole ? [] : findNamesakes(findWho(lines, known).people, known);

  const said = new Map(
    namesakes.flatMap(({ id, person, row }) => (answers[id] ? [[row, person.id] as const] : [])),
  );

  const { needEmail, people } = findWho(lines, known, said);

  const changes = people.flatMap(({ known: person, line }) =>
    person ? [findChange(line, person)] : [],
  );

  const changed = changes.filter(
    ({ after, id, teams }) => !isOut.has(id) && (Object.keys(after).length > 0 || teams.length > 0),
  );

  const added = people
    .filter((one) => !one.known && !isOut.has(keyOfLine(one.line)))
    .map(({ line: { leads: _leads, ...person } }) => person);

  const changeOf = new Map(changed.map((change) => [change.id, change]));

  // As they'll be once it's added, so whoever leads by an email it brings leads at once.
  const knownAfter = known.map((person) => withChange(person, changeOf.get(person.id)));

  const leads = findLeads(
    people
      .filter(({ known: person }) => !person?.isFixed)
      .map(({ known: person, line }) => ({ ...line, line: keyOfLine(person ?? line) }))
      .filter(({ line }) => !isOut.has(line)),
    [...knownAfter, ...added.map((person) => ({ ...person, leads: [] }))],
  );

  const before = known.filter(({ fromList }) => fromList);

  const seen = new Set([
    ...seenIds,
    ...people.flatMap(({ known: person }) => (person ? [person.id] : [])),
  ]);

  // Somebody written on it with no email may be anybody of that name, and nobody of it is missing.
  const written = new Set(needEmail.map(({ name }) => normalizeName(name)));

  const missing = before.filter(
    ({ id, name }) => !seen.has(id) && !written.has(normalizeName(name)),
  );

  const isOfEverybody = isWhole && (isFile || missing.length * 2 < before.length);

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
    isFirst: known.length <= 1,
    leads,
    missing: isOfEverybody ? missing.map(({ id, name }) => ({ id, name })) : [],
    namesakes,
    needEmail,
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
    there: people.flatMap(({ known: person }) =>
      person && !isOut.has(person.id) ? [{ id: person.id, name: person.name }] : [],
    ),
    unread: {
      columns: [...columns],
      days: findNotDays(listed),
      hasColumns: listed.some(({ unread }) => unread === ""),
      words: [...new Set([...listed.flatMap(({ unread }) => unread || []), ...unused])],
    },
  };
}
