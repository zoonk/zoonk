import { NO_SPACE_SCRIPT } from "./string";

const HANGUL = /\p{Script=Hangul}/u;

/**
 * Whether `text` says `phrase` as words of its own, "Brazil" but not "Brazilian". Both come already
 * normalized, with one space between words. Japanese, Chinese and Thai write no spaces, so the phrase
 * counts anywhere in the text; Korean attaches endings to a word, so it counts at a word's start.
 */
export function saysPhrase({ phrase, text }: { phrase: string; text: string }): boolean {
  if (!phrase) {
    return false;
  }

  if (NO_SPACE_SCRIPT.test(phrase)) {
    return text.replaceAll(" ", "").includes(phrase.replaceAll(" ", ""));
  }

  return HANGUL.test(phrase)
    ? ` ${text}`.includes(` ${phrase}`)
    : ` ${text} `.includes(` ${phrase} `);
}
