import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { getIpaSimilarity } from "@zoonk/ai/tasks/language/_utils/ipa-similarity";
import { type WordIpa } from "@zoonk/ai/tasks/language/word-ipa";
import { type WordIpaExpected } from "./test-cases";

const RIGHT_SCORE = 10;
const MISSED_SCORE = 2;
const FALSE_ALARM_SCORE = 6;
const WRONG_SOUNDS_SCORE = 2;
const MIN_SIMILARITY = 0.75;
const PRIMARY_STRESS = "ˈ";
const VOWEL = /[aeɛioɔuɐəɨʊɪæœøyɑɒʌɜɘɵɤɯʉ]/u;

function toLabel(isLookAlike: boolean): string {
  return isLookAlike ? "look-alike" : "own word";
}

/** The first vowel after the primary stress mark, or the word's first vowel when it has none. */
function getStressedVowel(ipa: string): string | undefined {
  const stressed = ipa.slice(ipa.lastIndexOf(PRIMARY_STRESS) + 1).normalize("NFD");
  return VOWEL.exec(stressed)?.[0];
}

function hasRightSounds({
  english,
  ipa,
  native,
}: {
  english?: string;
  ipa: string;
  native?: string;
}): boolean {
  if (!native) {
    return true;
  }

  const nativeSimilarity = getIpaSimilarity(ipa, native);
  const closerToNative = !english || nativeSimilarity > getIpaSimilarity(ipa, english);

  return nativeSimilarity >= MIN_SIMILARITY && closerToNative;
}

function getScore({
  expected,
  predicted,
  soundsRight,
}: {
  expected: boolean;
  predicted: boolean;
  soundsRight: boolean;
}): number {
  if (!soundsRight) {
    return WRONG_SOUNDS_SCORE;
  }

  if (expected === predicted) {
    return RIGHT_SCORE;
  }

  return expected ? MISSED_SCORE : FALSE_ALARM_SCORE;
}

export const scoreWordIpa: TaskScorer<WordIpaExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no expected answer.`);
  }

  const { expected } = testCase;
  const result = JSON.parse(output) as WordIpa;
  const ipa = result.ipa ?? "";

  if ("stressedVowel" in expected) {
    const vowelRight = getStressedVowel(ipa) === getStressedVowel(expected.native);
    const soundsRight = vowelRight && hasRightSounds({ ipa, native: expected.native });

    return createFixedScore({
      conclusion: `Wrote /${ipa}/ (expected /${expected.native}/, stressed vowel ${getStressedVowel(expected.native)}).`,
      score: soundsRight ? RIGHT_SCORE : WRONG_SOUNDS_SCORE,
    });
  }

  const predicted = result.englishIpa !== null;
  const soundsRight = hasRightSounds({ english: expected.english, ipa, native: expected.native });

  const reference = expected.native ? ` (expected /${expected.native}/)` : "";
  const conclusion = `Wrote /${ipa}/${reference} and English /${result.englishIpa ?? "none"}/; the word is ${toLabel(expected.isLookAlike)}.`;

  return {
    ...createFixedScore({
      conclusion,
      score: getScore({ expected: expected.isLookAlike, predicted, soundsRight }),
    }),
    classification: { expected: toLabel(expected.isLookAlike), predicted: toLabel(predicted) },
  };
};
