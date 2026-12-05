import { isWrittenInLatin } from "@zoonk/utils/languages";

/** Never include respelling hints on tiles: inconsistent hints or distractor hints can reveal the answer. Latin words need no romanization. */
export function getTileRomanization({
  romanization,
  word,
}: {
  romanization: string | null;
  word: string;
}): string | null {
  return isWrittenInLatin(word) ? null : romanization;
}
