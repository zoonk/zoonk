import { normalizeHeader } from "./column-words";

/** Words this short are a name of their own: Shop A and Shop B, Team 1 and Team 2. */
const SHORT = 3;
/** From here on, two slips in one word are still the same word. */
const LONG = 8;

/** Past this the column holds something else than teams, and nobody would answer so many questions. */
const MOST_NEW = 300;

type InTeam = { name: string; team: string | null };

/** A team a list would make, and the one it's almost the name of. */
export type TeamDoubt = {
  id: string;
  /** Whoever the list puts in it. */
  people: string[];
  /** The one that's there, or that more of the list has. */
  sameAs: string;
  team: string;
};

/** Whether one is the other with at most so many letters missing, added, changed or swapped with the next. */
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

function isAlmostWord(a: string, b: string): boolean {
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

/**
 * The teams a list would make that are almost the name of another. Each is asked about once, against the ones the
 * company has first, and then against the ones more of the list is in.
 */
export function findTeamDoubts(
  listed: readonly InTeam[],
  { teams }: { teams: readonly string[] },
): TeamDoubt[] {
  const known = new Map(teams.map((team) => [normalizeHeader(team), team]));

  const made = [
    ...Map.groupBy(
      listed.flatMap(({ name, team }) => (team ? [{ name, team }] : [])),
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

/** The list with whoever is in a team somebody said is another one put in that one. */
export function joinTeams<Line extends InTeam>(
  listed: readonly Line[],
  { answers, doubts }: { answers: Readonly<Record<string, boolean>>; doubts: readonly TeamDoubt[] },
): Line[] {
  const into = new Map(
    doubts.flatMap(({ id, sameAs, team }) =>
      answers[id] === true ? [[normalizeHeader(team), sameAs] as const] : [],
    ),
  );

  return listed.map((line) => ({
    ...line,
    team: line.team && (into.get(normalizeHeader(line.team)) ?? line.team),
  }));
}
