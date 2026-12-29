import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type RomanizeSpeechParams,
  romanizeSpeech,
} from "@zoonk/ai/tasks/language/romanize-speech";
import { type RomanizeSpeechExpected, type RomanizeSpeechInput, TEST_CASES } from "./test-cases";

const RIGHT_SCORE = 10;
const WRONG_SCORE = 2;

type RomanizedSpeech = Awaited<ReturnType<typeof romanizeSpeech>>["data"];

function toLetters(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replaceAll(/[^\p{L}]/gu, "");
}

const scoreSound: TaskScorer<RomanizeSpeechExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no expected sound.`);
  }

  const { sound } = JSON.parse(output) as RomanizedSpeech;
  const isRight = toLetters(sound) === toLetters(testCase.expected.sound);

  return createFixedScore({
    conclusion: `Wrote "${sound}"; it sounds like "${testCase.expected.sound}".`,
    score: isRight ? RIGHT_SCORE : WRONG_SCORE,
  });
};

export const romanizeSpeechTask: Task<
  RomanizeSpeechInput & Pick<RomanizeSpeechParams, "model" | "reasoning">,
  RomanizedSpeech,
  RomanizeSpeechExpected
> = {
  description:
    "Write how what a learner said sounds, in Latin letters as their lesson writes them, never copying the line they were asked for",
  generate: romanizeSpeech,
  id: "romanize-speech",
  name: "Romanize speech",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "A learner under what we heard, and code that compares it with the line",
    reason:
      "A learner waits for the verdict on what they just said, and a sound copied from the line hides their mistake",
    waits: "A learner waits in the request",
  },
  score: scoreSound,
  skippedLanguages: {
    en: "Written in Latin letters, so nothing is asked of it",
    pt: "Written in Latin letters, so nothing is asked of it",
  },
  testCases: TEST_CASES,
};
