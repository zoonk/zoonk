import { normalizeHeader } from "../../joining/list/column-words";
import { isAlmostName, isWholeName, normalizeName } from "../../joining/list/person-name";
import { type NamedTraining, findLikeliest } from "./find-likeliest";
import { type PastLine } from "./read-past";

export type PastPerson = { email: string | null; id: string; name: string; number: string | null };

type PastKind = {
  from: string | null;
  key: string;
  people: number;
  suggestedId: string | null;
  title: string | null;
  until: string | null;
};

type PastDoubt = { id: string; listed: string; person: { id: string; name: string } };

export type PastPlan = {
  doubts: PastDoubt[];
  found: { key: string; line: PastLine; personId: string }[];
  kinds: PastKind[];
  strangers: string[];
  withoutDay: string[];
};

const WHOLE_LIST = "list";

function toKey({ training }: PastLine): string {
  return training ? normalizeHeader(training) || WHOLE_LIST : WHOLE_LIST;
}

function isShortOf(short: string, whole: string): boolean {
  const [one = "", ...rest] = short.split(" ");
  const [other = "", ...more] = whole.split(" ");

  return (
    rest.length > 0 &&
    more.length > 0 &&
    rest.at(-1) === more.at(-1) &&
    (one.startsWith(other) || other.startsWith(one))
  );
}

type Match = { doubt?: PastPerson; person?: PastPerson };

function getLastName(name: string): string {
  return normalizeName(name).split(" ").at(-1) ?? "";
}

function getFirstName(name: string): string {
  return normalizeName(name).split(" ")[0] ?? "";
}

/**
 * The same email or number is the same person, and so is a whole name only one of them has. `namesakes` are the
 * people with the line's last name, and `sameFirst` with its first one, for a slip in the last: nobody else's name is
 * compared, or a big company's list would never end.
 */
function match(
  line: PastLine,
  {
    namesakes,
    people,
    sameFirst,
  }: {
    namesakes: readonly PastPerson[];
    people: readonly PastPerson[];
    sameFirst: readonly PastPerson[];
  },
): Match {
  const byId = people.find(
    ({ email, number }) =>
      (email !== null && email === line.email) || (number !== null && number === line.number),
  );

  if (byId) {
    return { person: byId };
  }

  const name = normalizeName(line.name);
  const named = namesakes.filter((person) => normalizeName(person.name) === name);
  const [only] = named;

  if (only && named.length === 1 && isWholeName(line.name)) {
    return { person: only };
  }

  const near = namesakes.filter((person) => {
    const other = normalizeName(person.name);
    return other === name || isShortOf(name, other);
  });

  const alike =
    near.length > 0 ? near : sameFirst.filter((person) => isAlmostName(line.name, person.name));

  return alike.length === 1 && alike[0] ? { doubt: alike[0] } : {};
}

function toDoubtId(line: PastLine, person: PastPerson): string {
  return `${normalizeName(line.name)}:${person.id}`;
}

function namesOf(lines: readonly PastLine[]): string[] {
  return [...new Set(lines.map(({ name }) => name))];
}

export function planPast({
  answers = {},
  lines,
  people,
  places,
}: {
  answers?: Readonly<Record<string, boolean>>;
  lines: readonly PastLine[];
  people: readonly PastPerson[];
  places: readonly NamedTraining[];
}): PastPlan {
  const dated = lines.filter(({ doneOn }) => doneOn !== null);
  const byLastName = Map.groupBy(people, ({ name }) => getLastName(name));
  const byFirstName = Map.groupBy(people, ({ name }) => getFirstName(name));

  const matches = dated.map((line) => ({
    line,
    ...match(line, {
      namesakes: byLastName.get(getLastName(line.name)) ?? [],
      people,
      sameFirst: byFirstName.get(getFirstName(line.name)) ?? [],
    }),
  }));

  const doubts = new Map(
    matches.flatMap(({ doubt, line }): [string, PastDoubt][] => {
      const id = doubt && toDoubtId(line, doubt);

      return doubt && id && answers[id] === undefined
        ? [[id, { id, listed: line.name, person: { id: doubt.id, name: doubt.name } }]]
        : [];
    }),
  );

  const found = matches.flatMap(({ doubt, line, person }) => {
    const settled = person ?? (doubt && answers[toDoubtId(line, doubt)] ? doubt : null);
    return settled ? [{ key: toKey(line), line, personId: settled.id }] : [];
  });

  const waiting = matches.flatMap(({ doubt, line }) =>
    doubt && doubts.has(toDoubtId(line, doubt))
      ? [{ key: toKey(line), line, personId: doubt.id }]
      : [],
  );

  // One that only a doubt has is asked about too, or a yes to it would add nothing.
  const listed = Map.groupBy([...found, ...waiting], ({ key }) => key);

  const kinds = [...listed].map(([key, some]): PastKind => {
    const ends = some.flatMap(({ line }) => line.validUntil ?? []).toSorted();
    const title = some[0]?.line.training ?? null;

    return {
      from: ends[0] ?? null,
      key,
      people: new Set(some.map(({ personId }) => personId)).size,
      suggestedId: findLikeliest(title, places),
      title,
      until: ends.at(-1) ?? null,
    };
  });

  const placed = new Set([...found, ...waiting].map(({ line }) => line));

  return {
    doubts: [...doubts.values()],
    found,
    kinds: kinds.toSorted((a, b) => b.people - a.people || a.key.localeCompare(b.key)),
    strangers: namesOf(dated.filter((line) => !placed.has(line))),
    withoutDay: namesOf(lines.filter(({ doneOn }) => doneOn === null)),
  };
}
