import { normalizeHeader } from "./column-words";
import { isWholeName, normalizeName, toAnyOrder } from "./person-name";
import { nameFromEmail } from "./read-people";

const MIN_SHORT_NAME = 3;

/** Bia and Beatriz are two here, and Dan Cho is Daniel Cho. */
function isShortOf(short: readonly string[], long: readonly string[]): boolean {
  const [one = "", other = ""] = [short[0] ?? "", long[0] ?? ""].toSorted(
    (a, b) => a.length - b.length,
  );

  return (
    short.length > 1 &&
    long.length > 1 &&
    short.at(-1) === long.at(-1) &&
    one.length >= MIN_SHORT_NAME &&
    other.startsWith(one)
  );
}

/** The same words in any order, and never only some of them. */
export function isSameName(a: string, b: string): boolean {
  return toAnyOrder(a) === toAnyOrder(b);
}

/**
 * Whether two names on one email are one person's. A shop can have one address for everybody, and then each of them
 * needs their own. It never finds anybody: two people of one name are two until they share an email.
 */
export function isOneName(a: string, b: string): boolean {
  const [short, long] = [a, b]
    .map((name) => normalizeName(name).split(" "))
    .toSorted((one, other) => one.length - other.length);

  return (
    isSameName(a, b) ||
    (short !== undefined &&
      long !== undefined &&
      (short.every((word) => long.includes(word)) || isShortOf(short, long)))
  );
}

/** Whether an address is named after somebody: ana.lima@, lima@, alima@, anal@ or limaa@ for Ana Lima. */
export function isMailboxOf(name: string, email: string): boolean {
  const mailbox = normalizeHeader(nameFromEmail(email)).split(" ");
  const words = normalizeHeader(name).split(" ");
  const [given = "", family = ""] = [words[0], words.at(-1)];

  return (
    mailbox.every((word) => words.includes(word)) ||
    [
      `${given}${family}`,
      `${family}${given}`,
      `${given.charAt(0)}${family}`,
      `${given}${family.charAt(0)}`,
      `${family}${given.charAt(0)}`,
    ].includes(mailbox.join(""))
  );
}

/** A whole name that isn't the one we have. */
export function isNewName(name: string, saved: string): boolean {
  return isWholeName(name) && normalizeName(name) !== normalizeName(saved);
}
