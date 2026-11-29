import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type CiteMaterialInput,
  type ScreenMaterialRef,
  citeMaterial,
} from "@zoonk/ai/tasks/material/cite-material";
import { type CiteMaterialExpected, TEST_CASES } from "./test-cases";

type CiteMaterialOutput = { citations: ScreenMaterialRef[] };

const MIN_SCORE = 6;
const SCORE_RANGE = 4;

function parseOutput(output: string): CiteMaterialOutput | null {
  try {
    return JSON.parse(output) as CiteMaterialOutput;
  } catch {
    return null;
  }
}

const scoreCiteMaterial: TaskScorer<CiteMaterialExpected> = ({ output, testCase }) => {
  const parsed = parseOutput(output);
  const expected = testCase.expected?.refs ?? [];

  if (!parsed) {
    return createFixedScore({ conclusion: "No citations", score: MIN_SCORE });
  }

  const misses = expected.flatMap((allowed, index) => {
    const ref = parsed.citations.find((citation) => citation.screen === index + 1)?.ref ?? null;

    const isRight =
      ref === null ? allowed.length === 0 || allowed.includes("none") : allowed.includes(ref);

    return isRight ? [] : [`screen ${index + 1}: ${ref ?? "none"}`];
  });

  return createFixedScore({
    conclusion: misses.length === 0 ? "None" : `Wrong: ${misses.join(", ")}`,
    score: MIN_SCORE + (SCORE_RANGE * (expected.length - misses.length)) / expected.length,
  });
};

export const citeMaterialTask: Task<CiteMaterialInput, CiteMaterialOutput, CiteMaterialExpected> = {
  description:
    "Pick the page each lesson screen teaches from: the learner's own material, or the official documents a shared lesson's facts come from",
  generate: citeMaterial,
  id: "cite-material",
  name: "Cite material",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads: "A learner reads citations beside lesson screens",
    reason:
      "Code keeps only real page references, so the cheapest model that cites every screen right",
    waits: "Nobody: background work",
  },
  score: scoreCiteMaterial,
  testCases: TEST_CASES,
};
