import { normalizeHeader } from "./column-words";

/** Words this short are a name of their own: Shop A and Shop B, Team 1 and Team 2. */
const SHORT = 3;
const LONG = 8;

/** Past this the column holds something else than teams, and nobody would answer so many questions. */
const MOST_NEW = 300;

type InTeams = { leads: { lead: string; team: string }[]; name: string; teams: string[] };

export type TeamDoubt = { id: string; people: string[]; sameAs: string; team: string };

function isWithin(a: string, b: string, most: number): boolean {
  if (a === b) {
    return true;
  }

  if (most === 0 || Math.abs(a.length - b.length) > most) {
    return false;
  }

  const same = Math.min(a.length, b.length);

  const start = Array.from({ length: same }, (_, index) => index).find(
    (index) => a.charAt(index) !== b.charAt(index),
  );

  const [restA, restB] = [a.slice(start ?? same), b.slice(start ?? same)];

  const isSwapped =
    Math.min(restA.length, restB.length) > 1 &&
    restA.startsWith(restB.charAt(1)) &&
    restB.startsWith(restA.charAt(1));

  return (
    isWithin(restA.slice(1), restB, most - 1) ||
    isWithin(restA, restB.slice(1), most - 1) ||
    isWithin(restA.slice(1), restB.slice(1), most - 1) ||
    (isSwapped && isWithin(restA.slice(2), restB.slice(2), most - 1))
  );
}

export function isAlmostWord(a: string, b: string): boolean {
  const length = Math.min(a.length, b.length);

  // A number is never a slip: Shop 114 isn't Shop 115.
  if (length <= SHORT || /\d/u.test(a + b)) {
    return a === b;
  }

  return isWithin(a, b, length >= LONG ? 2 : 1);
}

function isAlmost(a: string, b: string): boolean {
  if (a.replaceAll(" ", "") === b.replaceAll(" ", "")) {
    return true;
  }

  const [one, two] = [a.split(" "), b.split(" ")];

  return (
    one.length === two.length && one.every((word, index) => isAlmostWord(word, two[index] ?? ""))
  );
}

export function findTeamDoubts(
  listed: readonly Pick<InTeams, "name" | "teams">[],
  { teams }: { teams: readonly string[] },
): TeamDoubt[] {
  const known = new Map(teams.map((team) => [normalizeHeader(team), team]));

  const made = [
    ...Map.groupBy(
      listed.flatMap(({ name, teams: theirs }) => theirs.map((team) => ({ name, team }))),
      ({ team }) => normalizeHeader(team),
    ),
  ]
    .filter(([key]) => !known.has(key))
    .toSorted(([, a], [, b]) => b.length - a.length);

  if (made.length > MOST_NEW) {
    return [];
  }

  const sure = new Map(known);
  const doubts: TeamDoubt[] = [];

  for (const [key, people] of made) {
    const team = people.at(-1)?.team ?? "";
    const near = [...sure].find(([other]) => isAlmost(key, other));

    if (near) {
      const names = [...new Set(people.map(({ name }) => name))];
      doubts.push({ id: `team:${key}`, people: names, sameAs: near[1], team });
    } else {
      sure.set(key, team);
    }
  }

  return doubts;
}

export function joinTeams<Line extends InTeams>(
  listed: readonly Line[],
  { answers, doubts }: { answers: Readonly<Record<string, boolean>>; doubts: readonly TeamDoubt[] },
): Line[] {
  const into = new Map(
    doubts.flatMap(({ id, sameAs, team }) =>
      answers[id] === true ? [[normalizeHeader(team), sameAs] as const] : [],
    ),
  );

  const toTeam = (team: string) => into.get(normalizeHeader(team)) ?? team;

  return listed.map((line) => ({
    ...line,
    leads: line.leads.map(({ lead, team }) => ({ lead, team: toTeam(team) })),
    teams: [...new Set(line.teams.map((team) => toTeam(team)))],
  }));
}
