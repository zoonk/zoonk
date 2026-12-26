import { isSameNameWord, toNameWords } from "@zoonk/utils/name-words";
import { normalizeString } from "@zoonk/utils/string";

/** What tells two people apart, from a list or from the school's own records. */
export type Comparable = {
  birthDate: string | null;
  classKeys: readonly string[];
  contacts: readonly { address: string }[];
  familyName: string | null;
  givenName: string;
  /** The school has a parent or a guardian for them. */
  hasFamily?: boolean;
  id: string;
  numbers: readonly { label: string; value: string }[];
};

export type Verdict = "apart" | "ask" | "same";

const FEWEST_WORDS = 2;
const SHORTEST_NICKNAME = 3;
/** Two words are shared by many people in one school; three rarely are. */
const RARE_NAME = 3;
export type Person = {
  fullName: string;
  /** Someone the school has already. */
  isHere: boolean;
  person: Comparable;
  words: string[];
};

const DIGITS = /^\d+$/u;

export function toPerson(person: Comparable, isHere: boolean): Person {
  const name = [person.givenName, person.familyName].filter(Boolean).join(" ");
  return { fullName: normalizeString(name), isHere, person, words: toNameWords(name) };
}

/** "Ana 2" is what a practice space calls the second Ana of a class. */
export function hasDigits({ words }: Person): boolean {
  return words.some((word) => DIGITS.test(word));
}

function countWords({ words }: Person): number {
  return words.filter((word) => !DIGITS.test(word)).length;
}

/** One of the two has only a first name, and it's the other's too. */
function shareFirstName(first: Person, second: Person): boolean {
  return (
    Math.min(countWords(first), countWords(second)) < FEWEST_WORDS &&
    first.words[0] === second.words[0]
  );
}

/** "123.456-7" and "1234567" are one number. */
export function toNumberKey(value: string): string {
  return value.replaceAll(/[^\p{L}\p{N}]/gu, "").toUpperCase();
}

/** "J." for "Jane", "Leo" for "Leonard". */
function isShortFor(first: string, second: string): boolean {
  const [short, long] = first.length <= second.length ? [first, second] : [second, first];
  const isShort = short.length === 1 || short.length >= SHORTEST_NICKNAME;
  return (isShort && long.startsWith(short)) || isSameNameWord(first, second);
}

function haveLikeNames(first: Person, second: Person): boolean {
  const [short, long] =
    first.words.length <= second.words.length
      ? [first.words, second.words]
      : [second.words, first.words];

  if (short.length < FEWEST_WORDS) {
    return false;
  }

  const left = new Set(long);

  const everyWordFits = short.every((word) => {
    const fit = left.has(word) ? word : [...left].find((other) => isShortFor(word, other));
    return fit !== undefined && left.delete(fit);
  });

  return everyWordFits && short.some((word) => word.length > 2 && long.includes(word));
}

function compareNumbers(first: Comparable, second: Comparable): "differ" | "match" | "unknown" {
  const same = first.numbers.flatMap(({ label, value }) => {
    const other = second.numbers.find((number) => number.label === label);
    return other ? [toNumberKey(other.value) === toNumberKey(value)] : [];
  });

  if (same.length === 0) {
    return "unknown";
  }

  return same.every(Boolean) ? "match" : "differ";
}

/** A different number or birth date is a different child, and so are two the school has. */
export function clash(first: Person, second: Person): boolean {
  const [one, other] = [first.person, second.person];

  return (
    (first.isHere && second.isHere) ||
    compareNumbers(one, other) === "differ" ||
    (one.birthDate !== null && other.birthDate !== null && one.birthDate !== other.birthDate)
  );
}

function shareOne(first: readonly string[], second: readonly string[]): boolean {
  return first.some((value) => second.includes(value));
}

function shareBirth(first: Comparable, second: Comparable): boolean {
  return first.birthDate !== null && first.birthDate === second.birthDate;
}

function shareContact(first: Comparable, second: Comparable): boolean {
  return shareOne(
    first.contacts.map(({ address }) => address),
    second.contacts.map(({ address }) => address),
  );
}

function shareClass(first: Comparable, second: Comparable): boolean {
  const isUnknown = first.classKeys.length === 0 || second.classKeys.length === 0;
  return isUnknown || shareOne(first.classKeys, second.classKeys);
}

/** "Ana" twice in a list is two children more often than one, and "Ana" may be the school's Ana Lima. */
function compareFirstNames(first: Person, second: Person): Verdict {
  const isOneHere = first.isHere !== second.isHere;
  const isSameClass = shareOne(first.person.classKeys, second.person.classKeys);
  return shareBirth(first.person, second.person) || (isOneHere && isSameClass) ? "ask" : "apart";
}

function compareFullNames(first: Person, second: Person): Verdict {
  const [one, other] = [first.person, second.person];
  const isSameName = first.fullName === second.fullName;
  const isSure = shareBirth(one, other) || shareContact(one, other);

  if (isSure && isSameName) {
    return "same";
  }

  const isRareName = isSameName && first.words.length >= RARE_NAME;
  return isSure || isRareName || shareClass(one, other) ? "ask" : "apart";
}

/** A name alone never makes two rows one person. It takes a number, a birth date or a contact too. */
export function compare(first: Person, second: Person): Verdict {
  const isFirstName = shareFirstName(first, second);

  const isLikeName =
    first.fullName === second.fullName || isFirstName || haveLikeNames(first, second);

  const isSameNumber = compareNumbers(first.person, second.person) === "match";

  if (clash(first, second)) {
    // Their own number and their own name, with another birth date: one of the two is a mistake.
    return isSameNumber && isLikeName && !(first.isHere && second.isHere) ? "ask" : "apart";
  }

  if (isSameNumber) {
    return isLikeName ? "same" : "ask";
  }

  if (!isLikeName) {
    return "apart";
  }

  return isFirstName ? compareFirstNames(first, second) : compareFullNames(first, second);
}
