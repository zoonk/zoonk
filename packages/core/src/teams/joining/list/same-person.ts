import { isAlmostName, normalizeName, toAnyOrder } from "./person-name";

const MIN_SHORT_NAME = 3;

export type Named = { email: string | null; name: string; number: string | null };

function sharesId(a: Named, b: Named): boolean {
  return (a.email !== null && a.email === b.email) || (a.number !== null && a.number === b.number);
}

function haveTwoNumbers(a: Named, b: Named): boolean {
  return a.number !== null && b.number !== null && a.number !== b.number;
}

/** Two different emails, or two different numbers, are two people whatever their names. */
export function areApart(a: Named, b: Named): boolean {
  return (a.email !== null && b.email !== null && a.email !== b.email) || haveTwoNumbers(a, b);
}

function soundAlike(a: string, b: string): boolean {
  const [one, two] = [a, b].map((name) => normalizeName(name).split(" "));

  if (!one || !two) {
    return false;
  }

  if (toAnyOrder(a) === toAnyOrder(b)) {
    return true;
  }

  const [short = "", long = ""] = [one[0] ?? "", two[0] ?? ""].toSorted(
    (x, y) => x.length - y.length,
  );

  return (
    one.length > 1 &&
    two.length > 1 &&
    one.at(-1) === two.at(-1) &&
    short.length >= MIN_SHORT_NAME &&
    long.startsWith(short)
  );
}

export function isSureSame(a: Named, b: Named): boolean {
  return sharesId(a, b) && soundAlike(a.name, b.name);
}

export function mayBeSame(a: Named, b: Named): boolean {
  return sharesId(a, b) || (!areApart(a, b) && soundAlike(a.name, b.name));
}

/** A list from payroll often has the email people use at home. */
export function hasOneName(a: Named, b: Named): boolean {
  return !haveTwoNumbers(a, b) && normalizeName(a.name) === normalizeName(b.name);
}

/** One name, and no email or number that tells them apart. */
export function isSameName(a: Named, b: Named): boolean {
  return !areApart(a, b) && normalizeName(a.name) === normalizeName(b.name);
}

export function keysOf({ email, name, number }: Named): string[] {
  return [
    email,
    number && `#${number}`,
    normalizeName(name).split(" ").at(-1),
    `~${toAnyOrder(name)}`,
  ].filter((key): key is string => Boolean(key));
}

/** A slip in their last name still leaves them the first one. */
export function nearKeysOf(person: Named): string[] {
  return [...keysOf(person), `^${normalizeName(person.name).split(" ")[0]}`];
}

/** Asked of whoever nothing else tells apart from them. */
export function isSlipOf(a: Named, b: Named): boolean {
  return !areApart(a, b) && isAlmostName(a.name, b.name);
}
