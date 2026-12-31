import { decodeRouteParam } from "@zoonk/core/navigation/decode-route-param";

const LONGEST_WORD = 40;
const ID_LIKE = /^[\da-f-]{8,}$/iu;
const MIXED = /\p{L}\d|\d\p{L}/u;
const LETTERS = /\p{L}{2}/u;

/** Ids and codes run letters and digits together; a word someone was looking for doesn't. */
function isWord(segment: string): boolean {
  return LETTERS.test(segment) && !MIXED.test(segment) && !ID_LIKE.test(segment);
}

/** A person is found by it as it's written. */
function isUsername(segment: string): boolean {
  return /^@\w+$/u.test(segment);
}

/**
 * The words a missing page's path was looking for, read from its last segment that isn't an id,
 * such as "exam" from `/plan/exam` or "light waves" from `/courses/light-waves/42`.
 */
export function getNotFoundSearchWord(pathname: string): string {
  const word = pathname
    .split("/")
    .map((segment) => decodeRouteParam(segment))
    .map((segment) =>
      isUsername(segment) ? segment : segment.replaceAll(/[-_+.\s]+/gu, " ").trim(),
    )
    .findLast((segment) => isUsername(segment) || isWord(segment));

  return word ? word.slice(0, LONGEST_WORD).trim() : "";
}
