import { createFixedScore } from "@/lib/score";
import { type ClassificationOutcome, type TaskScorer } from "@/lib/types";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { matchSpokenAnswer } from "@zoonk/core/library/language/spoken-answer-match";
import { type SpeechClipExpected, type SpeechClipInput } from "./test-cases";

const WORDS_MATCH_SCORE = 10;
const VERDICT_ONLY_SCORE = 7;
const WRONG_VERDICT_SCORE = 2;

function toLabel(isCorrect: boolean): string {
  return isCorrect ? "said right" : "mistake";
}

function getScore({
  verdictMatches,
  wordsMatch,
}: {
  verdictMatches: boolean;
  wordsMatch: boolean;
}) {
  if (wordsMatch) {
    return WORDS_MATCH_SCORE;
  }

  return verdictMatches ? VERDICT_ONLY_SCORE : WRONG_VERDICT_SCORE;
}

function sameWords(left: readonly string[], right: readonly string[]): boolean {
  return JSON.stringify(left.toSorted()) === JSON.stringify(right.toSorted());
}

export function scoreFlaggedWords({
  expected,
  flagged,
}: {
  expected: readonly string[];
  flagged: readonly string[];
}): { classification: ClassificationOutcome; score: number } {
  const expectedCorrect = expected.length === 0;
  const predictedCorrect = flagged.length === 0;

  return {
    classification: { expected: toLabel(expectedCorrect), predicted: toLabel(predictedCorrect) },
    score: getScore({
      verdictMatches: expectedCorrect === predictedCorrect,
      wordsMatch: sameWords(flagged, expected),
    }),
  };
}

/** Any word heard in a clip with no speech, even a wrong one, makes the app grade it as speech. */
export function scoreNoSpeech(heard: string) {
  const silent = !normalizeTypedAnswer(heard);

  return {
    ...createFixedScore({
      conclusion: `The clip has no speech and we heard "${heard}".`,
      score: silent ? WORDS_MATCH_SCORE : WRONG_VERDICT_SCORE,
    }),
    classification: { expected: "no speech", predicted: silent ? "no speech" : "speech" },
  };
}

export const scoreSpeechTranscript: TaskScorer<SpeechClipExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no labeled words.`);
  }

  const input = testCase.userInput as SpeechClipInput;
  const { text } = JSON.parse(output) as { text: string };

  if (!input.spokenText) {
    return scoreNoSpeech(text);
  }

  const match = matchSpokenAnswer({
    expected: input.targetText,
    heard: text,
    language: input.language,
  });

  const flagged = match.words.filter((word) => word.status !== "correct").map((word) => word.text);

  const expected = testCase.expected.flaggedWords;

  const reference = matchSpokenAnswer({
    expected: input.targetText,
    heard: input.spokenText,
    language: input.language,
  });

  const preserved = match.normalizedHeard === reference.normalizedHeard;
  const exactFlags = sameWords(flagged, expected);

  const score = getScore({
    verdictMatches: (expected.length === 0) === (flagged.length === 0),
    wordsMatch: preserved && exactFlags,
  });

  const conclusion = `The clip says "${input.spokenText}" and we heard "${text}". Expected flagged words ${JSON.stringify(expected)}; flagged ${JSON.stringify(flagged)}.`;

  return {
    ...createFixedScore({ conclusion, score }),
    classification: {
      expected: "spoken words",
      predicted: preserved ? "spoken words" : "changed words",
    },
    codeCheck: { passed: Number(exactFlags), problems: exactFlags ? [] : [conclusion], total: 1 },
  };
};
