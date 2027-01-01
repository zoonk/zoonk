import { type KnownPerson, type PlannedPerson } from "./find-change";
import { isWholeName } from "./person-name";
import { type ListedPerson, nameFromEmail } from "./read-people";
import { isMailboxOf, isOneName, isSameName } from "./same-person";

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

/** A list says who somebody is, and never renames whoever logs in by another name than it has. */
function keepsName({ hasCome, name: saved }: KnownPerson, { email, name }: ListedPerson): boolean {
  return (
    isWholeName(saved) &&
    ((email !== null && name === nameFromEmail(email)) || (hasCome && !isOneName(saved, name)))
  );
}

function pickName({ known, lines }: Somebody): string {
  const written = lines.filter((line) => line.isNamed && !(known && keepsName(known, line)));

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
 * One email is one login, so a line with somebody's email is them only when nothing else on it says otherwise: another
 * number or another name. An address alone names nobody, and whoever logs in with an address that spells the line's
 * name is who it spells, whatever name we have for them.
 */
function isThem(one: Somebody, line: ListedPerson, { sharesEmail }: { sharesEmail: boolean }) {
  const { known, lines } = one;
  const { email, isNamed, name, number } = line;
  const numbers = lines.flatMap(({ number: written }) => written ?? []);

  if (number !== null && numbers.some((written) => written !== number)) {
    return false;
  }

  if (!isNamed) {
    return true;
  }

  if (!sharesEmail) {
    return isOneName(one.name, name);
  }

  if (number !== null && (numbers.includes(number) || known?.number === number)) {
    return true;
  }

  if (known?.hasCome && email && isMailboxOf(name, email) && !isMailboxOf(one.name, email)) {
    return true;
  }

  // A company that numbers its people again still has the same people.
  if (number !== null && known && known.number !== null) {
    return isSameName(one.name, name);
  }

  return isOneName(one.name, name);
}

/** Of two people with one email, whoever it's named after has it. An address alone is whoever's it turns out to be. */
function rankLine({ email, isNamed, name }: ListedPerson): number {
  if (email === null) {
    return 3;
  }

  if (!isNamed) {
    return 2;
  }

  return isMailboxOf(name, email) ? 0 : 1;
}

/**
 * Who each line is: whoever has its email, or its number at the company, or whoever somebody said it is. Whoever has
 * none of them here is new, and needs an email of their own to come in.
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

  // What a person answered goes before any rule. Then whoever has somebody's number and their name is them, before
  // whoever only has their email.
  const isSure = ({ name, number }: ListedPerson) => {
    const one = number === null ? undefined : byNumber.get(number);
    return one !== undefined && isOneName(one.name, name);
  };

  const order = [
    ...listed.filter(({ row }) => said.has(row)),
    ...listed.filter((line) => !said.has(line.row) && isSure(line)),
    ...listed
      .filter((line) => !said.has(line.row) && !isSure(line))
      .toSorted((a, b) => rankLine(a) - rankLine(b)),
  ];

  for (const line of order) {
    const { email, mistyped, name, number, row, sheet } = line;
    const has = email === null ? undefined : byEmail.get(email);
    const numbered = number === null ? undefined : byNumber.get(number);
    const near = has ?? numbered;
    const isNear = near && isThem(near, line, { sharesEmail: near === has });
    const found = byId.get(said.get(row)) ?? (isNear ? near : null);
    const one = found ?? (email !== null && !has && addNew({ email, name }));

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
