import { normalizeHeader } from "../../joining/list/column-words";
import { normalizeName } from "../../joining/list/person-name";
import { type PastLine } from "./read-past";

export type PastPerson = { email: string; id: string; name: string; number: string | null };

/** `personId`: who somebody said they are. */
export type SaidLine = PastLine & { personId: string | null };

/** `line` is their place on the list, to take it out by. */
type PastTaker = {
  doneOn: string | null;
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

export type PastPlan = {
  found: { key: string; line: SaidLine; person: PastPerson; place: number }[];
  kinds: PastKind[];
  /** Where on the list each line of somebody the company doesn't have is. */
  strangerPlaces: number[];
  /** Whoever isn't somebody of the company's for sure, by `toWho`. */
  strangers: { id: string; name: string }[];
  /** `written` is what the list has in place of a day. */
  withoutDay: { name: string; training: string | null; written: string | null }[];
};

const WHOLE_LIST = "list";

function toKey({ training }: PastLine): string {
  return training ? normalizeHeader(training) || WHOLE_LIST : WHOLE_LIST;
}

/** One person of a list, whatever trainings they're on it for. */
export function toWho({ email, name, number }: PastLine): string {
  return [normalizeName(name), email, number].filter(Boolean).join(":");
}

/** With what tells them apart, or two people of one name would read the same. */
function toStrangerName({ email, name, number }: PastLine): string {
  return [name, email ?? number].filter(Boolean).join(", ");
}

function isAnother(written: string | null, saved: string | null): boolean {
  return written !== null && saved !== null && written !== saved;
}

/**
 * These lists are from before Zoonk, and often have names alone. Whoever somebody said they are, the same email or
 * number, and a name that only one person has, unless the list has another email or number for them.
 */
function findPerson(
  line: SaidLine,
  { byName, people }: { byName: ReadonlyMap<string, PastPerson[]>; people: readonly PastPerson[] },
): PastPerson | null {
  const { email, number, personId } = line;

  const said = people.find(
    (person) =>
      person.id === personId ||
      person.email === email ||
      (number !== null && person.number === number),
  );

  if (said) {
    return said;
  }

  const [only, ...others] = byName.get(normalizeName(line.name)) ?? [];

  return only &&
    others.length === 0 &&
    !isAnother(email, only.email) &&
    !isAnother(number, only.number)
    ? only
    : null;
}

export function planPast({
  lines,
  people,
  suggest = () => null,
}: {
  lines: readonly SaidLine[];
  people: readonly PastPerson[];
  /** What a training on the list may count for, by its name there. */
  suggest?: (title: string | null) => string | null;
}): PastPlan {
  const placed = lines.map((line, place) => ({ line, place }));
  const taken = placed.filter(({ line }) => line.doneOn !== null || line.isTaken);
  const byName = Map.groupBy(people, ({ name }) => normalizeName(name));

  const matches = taken.map((one) => ({
    ...one,
    key: toKey(one.line),
    person: findPerson(one.line, { byName, people }),
  }));

  const found = matches.flatMap(({ person, ...one }) => (person ? [{ ...one, person }] : []));
  const strangers = matches.filter(({ person }) => person === null);
  const listed = Map.groupBy(found, ({ key }) => key);

  const kinds = [...listed].map(([key, some]): PastKind => {
    const title = some[0]?.line.training ?? null;

    return {
      key,
      suggestedId: suggest(title),
      takers: some.map(({ line: { doneOn, validUntil }, person: { id, name }, place }) => ({
        doneOn,
        line: place,
        name,
        personId: id,
        validUntil,
      })),
      title,
    };
  });

  return {
    found,
    kinds: kinds.toSorted(
      (a, b) => b.takers.length - a.takers.length || a.key.localeCompare(b.key),
    ),
    strangerPlaces: strangers.map(({ place }) => place),
    strangers: [...new Map(strangers.map(({ line }) => [toWho(line), toStrangerName(line)]))].map(
      ([id, name]) => ({ id, name }),
    ),
    withoutDay: lines
      .filter(({ doneOn, isTaken }) => doneOn === null && !isTaken)
      .map(({ name, training, unclear }) => ({ name, training, written: unclear })),
  };
}
