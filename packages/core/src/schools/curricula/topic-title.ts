/** About what fits two lines of a card. */
const LONGEST = 60;
/** Shorter than this, the words before a comma or a parenthesis say too little. */
const SHORTEST = 16;

/** Where a sentence can stop and still say something. A decimal's point has no space after it. */
const STOPS = /[.;:!?](?=\s)|,(?=\s)|\s(?=\()/gu;

/** The publisher's words cut where they still make sense, for a topic nobody named. @internal */
export function cutTopicText(text: string): string {
  const words = text
    .replaceAll(/[*_`]+/gu, "")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .replace(/[.;:,]$/u, "");

  if (words.length <= LONGEST) {
    return words;
  }

  const stop = [...words.matchAll(STOPS)]
    .map(({ index }) => index)
    .findLast((index) => index >= SHORTEST && index <= LONGEST);

  if (stop !== undefined) {
    return words.slice(0, stop);
  }

  const space = words.lastIndexOf(" ", LONGEST - 1);
  return `${words.slice(0, space > 0 ? space : LONGEST - 1)}…`;
}

/**
 * What a topic is called wherever it's shown: the short name first. The official wording is never a title. With no
 * name yet it's a few of its own words, or its code when its license keeps those from us.
 */
export function getTopicTitle({
  code,
  hidesText,
  shortTitle,
  text,
}: {
  code: string | null;
  hidesText: boolean;
  shortTitle: string | null;
  text: string;
}): string {
  return shortTitle ?? (hidesText ? (code ?? "") : cutTopicText(text));
}
