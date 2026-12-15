const LITERAL = /`[^`]*`|<code>[\s\S]*?<\/code>|\]\([^)]+\)/gu;
const APOSTROPHE = /[\p{L}\d}]'{1,2}(?:s|d|ll|m|re|t|ve)\b|s'{1,2}(?=\s|[.,!?;:]|$)|s''\}/iu;

export function hasStraightApostrophe(english: string) {
  return APOSTROPHE.test(english.replaceAll(LITERAL, " "));
}
