import { type KnownPerson, type PlannedPerson } from "./find-change";
import { isWholeName } from "./person-name";
import { type ListedPerson } from "./read-people";
import { isNamedByAddress, isOneName } from "./same-person";

export type Led = { lead: string; team: string };

/** What a line says until the list is planned: a lead goes to the team. */
export type Line = PlannedPerson & { leads: Led[] };

/** Somebody on the list who isn't added before they have an email of their own. */
export type NeedsEmail = {
  /** Who has the address written beside them. */
  isOf: string | null;
  name: string;
  row: number;
  sheet: string | null;
  /** What stood for their email: one with a slip, or somebody else's. */
  written: string | null;
};

type Somebody = {
  /** Theirs already, or the first one the list has of them. */
  email: string;
  known: KnownPerson | null;
  lines: ListedPerson[];
  name: string;
};

/** Of two lines that say something else of one person, the later one is so. */
function lastOf<Key extends keyof ListedPerson>(lines: readonly ListedPerson[], key: Key) {
  return lines.map((line) => line[key]).findLast((value) => value !== null) ?? null;
}

function pickName({ known, lines }: Somebody): string {
  const written = lines.filter((line) => !isNamedByAddress(line));

  // An address alone says no name, and one that's a word can be made whole by it.
  if (written.length === 0 && known && isWholeName(known.name)) {
    return known.name;
  }

  return (written.length > 0 ? written : lines)
    .map(({ name }) => name)
    .reduce((longest, name) => (name.length > longest.length ? name : longest));
}

function toLine(somebody: Somebody, hasNumber: (number: string) => boolean): Line {
  const lines = somebody.lines.toSorted((a, b) => a.row - b.row);
  const number = lastOf(lines, "number");
  // Of two addresses that are theirs, the one we have stays.
  const isSaved = lines.some(({ email }) => email === somebody.email);

  return {
    email: isSaved ? somebody.email : (lastOf(lines, "email") ?? somebody.email),
    firstDay: lastOf(lines, "firstDay"),
    language: lastOf(lines, "language"),
    leads: lines.flatMap(({ leads }) => leads),
    name: pickName({ ...somebody, lines }),
    number: number !== null && hasNumber(number) ? number : null,
    place: lastOf(lines, "place"),
    rows: lines.map(({ row }) => row),
    teams: [...new Set(lines.flatMap(({ teams }) => teams))],
  };
}

function keep(people: Map<string, Somebody>, key: string | null, somebody: Somebody): void {
  if (key !== null && !people.has(key)) {
    people.set(key, somebody);
  }
}

/**
 * Who each line is: whoever has its email, or its number at the company, or whoever somebody said it is. Whoever has
 * none of them here is new, and needs an email of their own to come in. The lines with one are read first, so it never
 * depends on which comes first.
 */
export function findWho(
  listed: readonly ListedPerson[],
  known: readonly KnownPerson[],
  /** Who somebody said a line is, by its row. */
  said: ReadonlyMap<number, string> = new Map(),
): { needEmail: NeedsEmail[]; people: { known: KnownPerson | null; line: Line }[] } {
  const everybody = known.map((person): Somebody => {
    const { email, name } = person;
    return { email, known: person, lines: [], name };
  });

  const byEmail = new Map(everybody.map((one) => [one.email, one]));
  const byNumber = new Map<string, Somebody>();

  for (const one of everybody) {
    keep(byNumber, one.known?.number ?? null, one);
  }

  const byId = new Map(everybody.map((one) => [one.known?.id, one]));
  const needEmail: NeedsEmail[] = [];

  const addNew = ({ email, name }: { email: string; name: string }) => {
    const one = { email, known: null, lines: [], name };
    everybody.push(one);
    return one;
  };

  for (const line of [
    ...listed.filter(({ email }) => email !== null),
    ...listed.filter(({ email }) => email === null),
  ]) {
    const { email, mistyped, name, number, row, sheet } = line;
    const has = email === null ? undefined : byEmail.get(email);
    const numbered = number === null ? undefined : byNumber.get(number);
    const near = has ?? numbered ?? byId.get(said.get(row));
    const isThem = near && (isNamedByAddress(line) || isOneName(near.name, name));
    const one = isThem ? near : email !== null && !has && addNew({ email, name });

    if (one) {
      one.lines.push(line);
      keep(byEmail, email, one);
      keep(byNumber, number, one);
    } else {
      needEmail.push({ isOf: has?.name ?? null, name, row, sheet, written: email ?? mistyped });
    }
  }

  return {
    needEmail: needEmail.toSorted((a, b) => a.row - b.row),
    people: everybody
      .filter(({ lines }) => lines.length > 0)
      .map((one) => ({
        known: one.known,
        line: toLine(one, (number) => byNumber.get(number) === one),
      }))
      .toSorted((a, b) => firstRowOf(a.line) - firstRowOf(b.line)),
  };
}

export function firstRowOf({ rows }: { rows: readonly number[] }): number {
  return rows[0] ?? 0;
}
