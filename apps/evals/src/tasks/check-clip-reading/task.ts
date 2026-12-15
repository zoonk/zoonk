import { readFile } from "node:fs/promises";
import path from "node:path";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { type ClipReadingCheck, checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import {
  type ClipReadingExpected,
  type ClipReadingInput,
  EVAL_DATA_DIR,
  TEST_CASES,
} from "./test-cases";

const RIGHT_SCORE = 10;
const WRONG_SCORE = 2;

async function checkClip({
  clip,
  language,
  model,
  reasoning,
  text,
}: ClipReadingInput & { model: string; reasoning?: Reasoning }) {
  const audio = new Uint8Array(await readFile(path.join(EVAL_DATA_DIR, clip)));

  return checkClipReading({
    audio,
    language,
    mediaType: clip.endsWith(".wav") ? "audio/wav" : "audio/mpeg",
    model,
    reasoning,
    text,
    useFallback: false,
  });
}

/** The audit re-records any clip not read right, so only that split decides. */
function toLabel(reading: ClipReadingCheck["reading"]): string {
  return reading === "right" ? "right" : "misread";
}

const scoreCheck: TaskScorer<ClipReadingExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no label.`);
  }

  const check = JSON.parse(output) as ClipReadingCheck;
  const { expected } = testCase;
  const isRight = toLabel(check.reading) === toLabel(expected.reading);

  return {
    ...createFixedScore({
      conclusion: `Heard /${check.heard}/ and called it ${check.reading}; the clip says ${expected.says} (${expected.reading}).`,
      score: isRight ? RIGHT_SCORE : WRONG_SCORE,
    }),
    classification: { expected: toLabel(expected.reading), predicted: toLabel(check.reading) },
  };
};

export const checkClipReadingTask: Task<ClipReadingInput, ClipReadingCheck, ClipReadingExpected> = {
  description:
    "Hear whether a text-to-speech clip says its text as a native speaker would, or says another word or reads it with another language's sounds (labeled clips)",
  generate: checkClip,
  id: "check-clip-reading",
  name: "Check clip reading",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads:
      "A staff audit proposes re-recording each shared clip it calls misread; staff approve each one",
    reason:
      "A missed misread keeps teaching a wrong word to every learner, and a false alarm costs a staff review and a new recording, while one audit run checks each old clip once",
    waits: "The background audit must finish each listen in 20 seconds",
  },
  score: scoreCheck,
  testCases: TEST_CASES,
};
