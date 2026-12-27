import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { type ClipReadingMatch, matchClipReading } from "@zoonk/ai/tasks/audio/match-clip-reading";
import { type MatchReadingExpected, type MatchReadingInput, TEST_CASES } from "./test-cases";

const RIGHT_SCORE = 10;
const WRONG_SCORE = 2;

function matchReading({
  heard,
  language,
  model,
  reasoning,
  text,
  wanted,
}: MatchReadingInput & { model: string; reasoning?: Reasoning }) {
  return matchClipReading({
    heard,
    language,
    model,
    reading: {
      ...(wanted.ipa ? { ipa: wanted.ipa } : {}),
      learnerLanguage: "en",
      romanization: wanted.romanization ?? null,
      translation: "",
    },
    reasoning,
    text,
    useFallback: false,
  });
}

function toLabel({ matches }: ClipReadingMatch): string {
  return matches ? "same reading" : "other reading";
}

const scoreMatch: TaskScorer<MatchReadingExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no label.`);
  }

  const expected = toLabel(testCase.expected);
  const predicted = toLabel(JSON.parse(output) as ClipReadingMatch);

  return {
    ...createFixedScore({
      conclusion: `Called it the ${predicted}; it's the ${expected}.`,
      score: expected === predicted ? RIGHT_SCORE : WRONG_SCORE,
    }),
    classification: { expected, predicted },
  };
};

export const matchClipReadingTask: Task<MatchReadingInput, ClipReadingMatch, MatchReadingExpected> =
  {
    description:
      "Tell whether the IPA a listener wrote for a clip is the reading a word needs, such as the noun or the verb (labeled pairs)",
    generate: matchReading,
    id: "match-clip-reading",
    name: "Match clip reading",
    priorities: {
      distribution: "shared",
      first: "quality",
      reads: "Code keeps the clip or voices the word again",
      reason:
        "A wrong match teaches the other word's sound, and a wrong refusal leaves the word silent; a call costs a fraction of a cent",
      waits: "Nobody: clips are voiced ahead in a workflow",
    },
    score: scoreMatch,
    testCases: TEST_CASES,
  };
