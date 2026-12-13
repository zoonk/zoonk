const LONGEST_WORD = 40;
const ID_LIKE = /^[\da-f-]{8,}$/iu;
const MIXED = /\p{L}\d|\d\p{L}/u;
const LETTERS = /\p{L}{2}/u;

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
    // oxlint-disable-next-line zoonk/no-silent-catch -- A path that isn't valid percent-encoding is searched as typed.
  } catch {
    return segment;
  }
}

/** Ids and codes run letters and digits together; a word someone was looking for doesn't. */
function isWord(segment: string): boolean {
  return LETTERS.test(segment) && !MIXED.test(segment) && !ID_LIKE.test(segment);
}

/**
 * The words a missing page's path was looking for, read from its last segment that isn't an id,
 * such as "exam" from `/plan/exam` or "light waves" from `/courses/light-waves/42`.
 */
export function getNotFoundSearchWord(pathname: string): string {
  const word = pathname
    .split("/")
    .map((segment) =>
      decode(segment)
        .replaceAll(/[-_+.\s]+/gu, " ")
        .trim(),
    )
    .findLast((segment) => isWord(segment));

  return word ? word.slice(0, LONGEST_WORD).trim() : "";
}
