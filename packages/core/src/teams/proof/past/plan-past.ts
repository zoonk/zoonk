import { normalizeHeader } from "../../joining/list/column-words";
import { type PastLine } from "./read-past";

export type PastPerson = { email: string | null; id: string; name: string; number: string | null };

/** What a company's list has that a past training can be. */
export type PastPlace = { id: string; words: readonly string[] };

type PastKind = {
  /** The day the first of them runs out and the day the last does. Null when no line says. */
  from: string | null;
  key: string;
  /** Everybody it's about, whoever may be somebody else included. */
  people: number;
  /** What we think it is. */
  suggestedId: string | null;
  /** As the list calls it. */
  title: string | null;
  until: string | null;
};

type PastDoubt = { id: string; listed: string; person: { id: string; name: string } };

export type PastPlan = {
  doubts: PastDoubt[];
  found: { key: string; line: PastLine; personId: string }[];
  kinds: PastKind[];
  /** The names on lines about nobody who's on the company's list. */
  strangers: string[];
  /** The names on lines with no day we could read, which prove nothing. */
  withoutDay: string[];
};

const WHOLE_LIST = "list";
const MIN_WORD = 4;
const ENOUGH = 0.5;

function toKey({ training }: PastLine): string {
  return training ? normalizeHeader(training) || WHOLE_LIST : WHOLE_LIST;
}

function toWords(text: string): string[] {
  return normalizeHeader(text)
    .split(" ")
    .filter((word) => word.length >= MIN_WORD);
}

/** The one whose words the title shares the most, when it's at least half of them. */
function suggest(title: string | null, places: readonly PastPlace[]): string | null {
  const said = new Set(toWords(title ?? ""));

  const [best] = places
    .map(({ id, words }) => {
      const shares = words.map((name) => {
        const all = toWords(name);
        const shared = all.filter((word) => said.has(word)).length;
        return all.length === 0 ? 0 : shared / Math.min(all.length, Math.max(1, said.size));
      });

      return { id, share: Math.max(0, ...shares) };
    })
    .toSorted((a, b) => b.share - a.share);

  return best && best.share >= ENOUGH ? best.id : null;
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
  return normalizeHeader(name).split(" ").at(-1) ?? "";
}

/**
 * The same email or number is the same person, and so is a whole name only one of them has. `namesakes` are the
 * people with the line's last name: nobody else's name is compared, or a big company's list would never end.
 */
function match(
  line: PastLine,
  { namesakes, people }: { namesakes: readonly PastPerson[]; people: readonly PastPerson[] },
): Match {
  const byId = people.find(
    ({ email, number }) =>
      (email !== null && email === line.email) || (number !== null && number === line.number),
  );

  if (byId) {
    return { person: byId };
  }

  const name = normalizeHeader(line.name);
  const named = namesakes.filter((person) => normalizeHeader(person.name) === name);
  const [only] = named;

  if (only && named.length === 1 && name.includes(" ")) {
    return { person: only };
  }

  const near = namesakes.filter((person) => {
    const other = normalizeHeader(person.name);
    return other === name || isShortOf(name, other);
  });

  return near.length === 1 && near[0] ? { doubt: near[0] } : {};
}

function toDoubtId(line: PastLine, person: PastPerson): string {
  return `${normalizeHeader(line.name)}:${person.id}`;
}

function namesOf(lines: readonly PastLine[]): string[] {
  return [...new Set(lines.map(({ name }) => name))];
}

/** Where each line goes, and only what somebody has to answer. `answers` are the doubts they settled. */
export function planPast({
  answers = {},
  lines,
  people,
  places,
}: {
  answers?: Readonly<Record<string, boolean>>;
  lines: readonly PastLine[];
  people: readonly PastPerson[];
  places: readonly PastPlace[];
}): PastPlan {
  const dated = lines.filter(({ doneOn }) => doneOn !== null);
  const byLastName = Map.groupBy(people, ({ name }) => getLastName(name));

  const matches = dated.map((line) => ({
    line,
    ...match(line, { namesakes: byLastName.get(getLastName(line.name)) ?? [], people }),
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
      suggestedId: suggest(title, places),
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
