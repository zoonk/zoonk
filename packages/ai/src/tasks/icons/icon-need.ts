/**
 * All a drawing is made from, since every lesson that asks for the name shares it: `searchWords`,
 * which the library keeps as the icon's tags, say which thing the name means.
 */
export type IconNeed = { name: string; searchWords: string[] };

const MAX_NAME_WORDS = 4;
const MAX_SEARCH_WORDS = 5;
const ENGLISH_WORDS = /^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*)*$/u;
const LEADING_ARTICLE = /^(?:an?|the) /u;

/**
 * Lowercase English words, so a name is the same key whoever wrote it. Null for anything else:
 * digits, another script or a long phrase can't be a shared icon's name.
 */
export function normalizeIconName(name: string): string | null {
  const cleaned = name
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll(/[.,;:!?"“”()]/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .replace(LEADING_ARTICLE, "");

  const words = cleaned.split(" ").length;

  return ENGLISH_WORDS.test(cleaned) && words <= MAX_NAME_WORDS ? cleaned : null;
}

export function toIconNeed(
  need: { name: string; searchWords: readonly string[] } | null | undefined,
): IconNeed | null {
  const name = need ? normalizeIconName(need.name) : null;

  if (!need || !name) {
    return null;
  }

  const searchWords = [
    ...new Set(need.searchWords.flatMap((word) => normalizeIconName(word) ?? [])),
  ].filter((word) => word !== name);

  return { name, searchWords: searchWords.slice(0, MAX_SEARCH_WORDS) };
}

/**
 * The need under the first of its own words that says which one it is, such as "drawing compass"
 * for a compass, when the library's icon of its name shows something else. Null without one.
 */
export function toExactNeed(need: IconNeed): IconNeed | null {
  const exact = need.searchWords.find((words) => ` ${words} `.includes(` ${need.name} `));
  return exact ? { ...need, name: exact } : null;
}
