import { type SpokenLimits } from "@zoonk/ai/tasks/language/language-lesson-stage";

/** Letters that are a vowel of their own once their marks are off: "ø", the Turkish "ı", "œ". */
const VOWELS = "aeiouøæœəıɔɛ";

/** A vowel or several together, and a "y" with no vowel beside it: "dobry", never "yo". */
const SYLLABLE = new RegExp(`[${VOWELS}]+|(?<![${VOWELS}])y(?![${VOWELS}])`, "gu");

const MARKS = /\p{M}/gu;
const WORD = /[\p{L}\p{M}]+/gu;

/**
 * The beats of a romanized Japanese word: each vowel, twice when it's long, an "n" that closes a
 * syllable and a doubled consonant.
 */
const BEAT = /[aeiou]\u0304?|n(?![aeiouy])|(?<double>[bcdfgkpstz])(?=\k<double>)|t(?=ch)/gu;

function countWordSyllables(word: string): number {
  return Math.max(1, word.replaceAll(MARKS, "").match(SYLLABLE)?.length ?? 0);
}

function countBeats(word: string): number {
  return (word.match(BEAT) ?? []).reduce((sum, beat) => sum + (beat.length > 1 ? 2 : 1), 0);
}

/**
 * About how much the mouth has to do to say a text, read from its romanization or its Latin
 * letters. Close enough to tell a short phrase from a long one, and no closer: "Sofia" counts two.
 */
export function countSpoken({ text, unit }: { text: string; unit: SpokenLimits["unit"] }): number {
  const count = unit === "beats" ? countBeats : countWordSyllables;
  const words = text.normalize("NFD").toLowerCase().match(WORD) ?? [];
  return words.reduce((sum, word) => sum + count(word), 0);
}
