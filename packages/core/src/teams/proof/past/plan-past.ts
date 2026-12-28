import { normalizeHeader } from "../../joining/list/column-words";
import {
  isAlmostName,
  isWholeName,
  normalizeName,
  toAnyOrder,
} from "../../joining/list/person-name";
import { type Named, areApart, areTwo } from "../../joining/list/same-person";
import { type PastLine } from "./read-past";

export type PastPerson = { email: string | null; id: string; name: string; number: string | null };

/** `line` is their place on the list, to take it out by. */
type PastTaker = {
  doneOn: string | null;
  /** The question of who they are, when it's still open. */
  doubt: string | null;
  line: number;
  name: string;
  personId: string;
  validUntil: string | null;
};

type PastKind = {
  key: string;
  suggestedId: string | null;
  takers: PastTaker[];
  title: string | null;
};

type PastDoubt = { id: string; listed: string; person: { id: string; name: string } };

export type PastPlan = {
  doubts: PastDoubt[];
  found: { key: string; line: PastLine; person: PastPerson; place: number }[];
  kinds: PastKind[];
  /** Where on the list each line of somebody the company doesn't have is. */
  strangerPlaces: number[];
  strangers: string[];
  /** `written` is what the list has in place of a day. */
  withoutDay: { name: string; training: string | null; written: string | null }[];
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
 * The same email or number is the same person, and so is a whole name only one of them has, unless their emails or
 * numbers say they're two. `namesakes` are the
 * people with the line's last name, `sameFirst` with its first one, for a slip in the last, and `turned` with its names
 * in any order: nobody else's name is compared, or a big company's list would never end.
 */
function match(
  line: PastLine,
  {
    namesakes,
    people,
    sameFirst,
    turned,
  }: {
    namesakes: readonly PastPerson[];
    people: readonly PastPerson[];
    sameFirst: readonly PastPerson[];
    turned: readonly PastPerson[];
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

  if (only && named.length === 1 && isWholeName(line.name) && !areApart(line, only)) {
    return { person: only };
  }

  const near = namesakes.filter((person) => {
    const other = normalizeName(person.name);
    return other === name || isShortOf(name, other);
  });

  const slips = sameFirst.filter((person) => isAlmostName(line.name, person.name));
  const alike = [near, slips, turned].find((some) => some.length > 0) ?? [];

  return alike.length === 1 && alike[0] ? { doubt: alike[0] } : {};
}

function toDoubtId({ email, name, number }: PastLine, person: PastPerson): string {
  return [normalizeName(name), email, number, person.id].filter(Boolean).join(":");
}

/** With what tells them apart, or two people of one name would read the same. */
function toDoubtName({ email, name, number }: Named, other: Named): string {
  return [
    name,
    areTwo(email, other.email) ? email : null,
    areTwo(number, other.number) ? number : null,
  ]
    .filter(Boolean)
    .join(", ");
}

function namesOf(lines: readonly PastLine[]): string[] {
  return [...new Set(lines.map(({ name }) => name))];
}

export function planPast({
  answers = {},
  lines,
  people,
  suggest = () => null,
}: {
  answers?: Readonly<Record<string, boolean>>;
  lines: readonly PastLine[];
  people: readonly PastPerson[];
  /** What a training on the list may count for, by its name there. */
  suggest?: (title: string | null) => string | null;
}): PastPlan {
  const placed = lines.map((line, place) => ({ line, place }));
  const taken = placed.filter(({ line }) => line.doneOn !== null || line.isTaken);
  const byLastName = Map.groupBy(people, ({ name }) => getLastName(name));
  const byFirstName = Map.groupBy(people, ({ name }) => getFirstName(name));
  const byAnyOrder = Map.groupBy(people, ({ name }) => toAnyOrder(name));

  const matches = taken.map(({ line, place }) => ({
    line,
    place,
    ...match(line, {
      namesakes: byLastName.get(getLastName(line.name)) ?? [],
      people,
      sameFirst: byFirstName.get(getFirstName(line.name)) ?? [],
      turned: byAnyOrder.get(toAnyOrder(line.name)) ?? [],
    }),
  }));

  const doubts = new Map(
    matches.flatMap(({ doubt, line }): [string, PastDoubt][] => {
      const id = doubt && toDoubtId(line, doubt);

      return doubt && id && answers[id] === undefined
        ? [
            [
              id,
              {
                id,
                listed: toDoubtName(line, doubt),
                person: { id: doubt.id, name: toDoubtName(doubt, line) },
              },
            ],
          ]
        : [];
    }),
  );

  const found = matches.flatMap(({ doubt, line, person, place }) => {
    const settled = person ?? (doubt && answers[toDoubtId(line, doubt)] ? doubt : null);
    return settled ? [{ doubt: null, key: toKey(line), line, person: settled, place }] : [];
  });

  const waiting = matches.flatMap(({ doubt, line, place }) =>
    doubt && doubts.has(toDoubtId(line, doubt))
      ? [{ doubt: toDoubtId(line, doubt), key: toKey(line), line, person: doubt, place }]
      : [],
  );

  // One that only a doubt has is asked about too, or a yes to it would add nothing.
  const listed = Map.groupBy([...found, ...waiting], ({ key }) => key);

  const kinds = [...listed].map(([key, some]): PastKind => {
    const title = some[0]?.line.training ?? null;

    return {
      key,
      suggestedId: suggest(title),
      takers: some.map(({ doubt, line: { doneOn, validUntil }, person: { id, name }, place }) => ({
        doneOn,
        doubt,
        line: place,
        name,
        personId: id,
        validUntil,
      })),
      title,
    };
  });

  const isListed = new Set([...found, ...waiting].map(({ place }) => place));

  const strangers = taken.filter(({ place }) => !isListed.has(place));

  return {
    doubts: [...doubts.values()],
    found,
    kinds: kinds.toSorted(
      (a, b) => b.takers.length - a.takers.length || a.key.localeCompare(b.key),
    ),
    strangerPlaces: strangers.map(({ place }) => place),
    strangers: namesOf(strangers.map(({ line }) => line)),
    withoutDay: lines
      .filter(({ doneOn, isTaken }) => doneOn === null && !isTaken)
      .map(({ name, training, unclear }) => ({ name, training, written: unclear })),
  };
}
