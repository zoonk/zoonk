import { isAlmostName, isWholeName, normalizeName, toAnyOrder } from "./person-name";

const MIN_SHORT_NAME = 3;

export type Named = { email: string | null; name: string; number: string | null };

/** All a line says of who somebody is. */
export type Said = Named & { firstDay: string | null; phone: string | null };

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

export function areTwo(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && a !== b;
}

/** With a country's code or without it, it's one phone. */
function haveTwoPhones(a: Said, b: Said): boolean {
  return (
    areTwo(a.phone, b.phone) &&
    !(a.phone ?? "").endsWith(b.phone ?? "") &&
    !(b.phone ?? "").endsWith(a.phone ?? "")
  );
}

/** Nothing one says of somebody is against what the other does. */
export function agree(a: Said, b: Said): boolean {
  return !areApart(a, b) && !areTwo(a.firstDay, b.firstDay) && !haveTwoPhones(a, b);
}

/**
 * Lines with one whole name are one person when nothing any of them says disagrees. A line that could be either of two
 * people is neither, so nobody's guess depends on which line or which tab comes first. By line, what the ones that are
 * one person share.
 */
export function findPlainlySame<Line extends Said>(
  lines: readonly Line[],
): ReadonlyMap<Line, string> {
  const byName = Map.groupBy(
    lines.filter(({ name }) => isWholeName(name)),
    ({ name }) => normalizeName(name),
  );

  return new Map(
    [...byName].flatMap(([name, all]) => {
      const ways = [
        ...Map.groupBy(all, ({ email, firstDay, number, phone }) =>
          JSON.stringify([email, firstDay, number, phone]),
        ).values(),
      ];

      return ways.flatMap((same) => {
        const [one] = same;

        const others = ways.flatMap(([other], at) =>
          one && other && agree(one, other) ? [at] : [],
        );

        return same.map((line) => [line, `${name}:${others.join(",")}`] as const);
      });
    }),
  );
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

/** Asked also when an email or a number tells them apart: two people have one name less often than one has two. */
export function haveOneWholeName(a: Named, b: Named): boolean {
  return isWholeName(a.name) && normalizeName(a.name) === normalizeName(b.name);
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
