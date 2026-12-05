import { isWrittenInLatin } from "@zoonk/utils/languages";

const LATIN_LETTER = /\p{Script=Latin}/u;

/**
 * A romanization spells text of another script in Latin letters. Text already in Latin letters
 * takes none, whatever script its language usually uses: Serbian "čaj" shown with "čaj" under it
 * reads the same line twice.
 */
export function isRomanizationOf({
  romanization,
  text,
}: {
  romanization: string;
  text: string;
}): boolean {
  return (
    !isWrittenInLatin(text) && isWrittenInLatin(romanization) && LATIN_LETTER.test(romanization)
  );
}

export const ROMANIZATION_RULE =
  'romanization spells text of another script in Latin letters ("чај" is "čaj"). Text already in Latin letters takes null.';

/** What a fix leaves: the romanization it sends, or the row's when it sends none, against its text. */
export function romanizationProblem({
  current,
  sent,
  text,
}: {
  current: string | null;
  sent?: string | null;
  text: string;
}): string | null {
  const romanization = sent === undefined ? current : sent;
  return romanization && !isRomanizationOf({ romanization, text }) ? ROMANIZATION_RULE : null;
}
