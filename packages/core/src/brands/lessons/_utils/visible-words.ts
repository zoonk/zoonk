/**
 * An emoji joined from several, and the joiners Persian and Hindi spell with, stay. Anything else
 * nobody sees goes, since text can hide in it.
 */
// oxlint-disable-next-line prefer-regex-literals -- TypeScript refuses the `v` flag in a literal under our target.
const HIDDEN = new RegExp(
  String.raw`(?<shown>\p{RGI_Emoji}|(?<=[\p{L}\p{M}])[\u200C\u200D](?=[\p{L}\p{M}]))|[\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]`,
  "gv",
);

const SPACES_AND_CONTROLS = /[\s\p{Cc}]+/gu;

/** What someone typed on one line, as a person reads it: empty when there's nothing to see. */
export function toVisibleWords(words: string): string {
  return words.replaceAll(SPACES_AND_CONTROLS, " ").replaceAll(HIDDEN, "$<shown>").trim();
}
