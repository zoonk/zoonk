import { isWholeName, normalizeName } from "../../joining/list/person-name";

function toWords(name: string): string[] {
  return normalizeName(name).split(" ").filter(Boolean);
}

function ends(words: readonly string[]): string {
  return [words[0] ?? "", words.at(-1) ?? ""].toSorted((a, b) => a.localeCompare(b)).join(" ");
}

/**
 * The first and the last word have to be the same, in either order, since papers leave out or shorten the
 * ones between. It never says yes to a different family name.
 */
export function isSameName(printed: string, name: string): boolean {
  const [one, other] = [toWords(printed), toWords(name)];

  if (one.length === 1 && other.length === 1) {
    return isWholeName(printed) && one[0] === other[0];
  }

  return one.length > 1 && other.length > 1 && ends(one) === ends(other);
}
