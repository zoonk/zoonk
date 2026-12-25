import { scoreCheckShare } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type CiteMaterialInput,
  type ScreenMaterialRef,
  citeMaterial,
} from "@zoonk/ai/tasks/material/cite-material";
import { type CiteMaterialExpected, TEST_CASES } from "./test-cases";

type CiteMaterialOutput = { citations: ScreenMaterialRef[] };

const scoreCiteMaterial: TaskScorer<CiteMaterialExpected> = ({ output, testCase }) => {
  const { citations } = JSON.parse(output) as CiteMaterialOutput;
  const expected = testCase.expected?.refs ?? [];

  const checks = expected.map((allowed, index) => {
    const ref = citations.find((citation) => citation.screen === index + 1)?.ref ?? null;

    return {
      label: `screen ${index + 1}: ${ref ?? "none"}`,
      passed:
        ref === null ? allowed.length === 0 || allowed.includes("none") : allowed.includes(ref),
    };
  });

  return scoreCheckShare(checks);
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
