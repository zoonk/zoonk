import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { evaluateQuestions } from "@zoonk/ai/evaluate/evaluate-questions";
import { type MemoryGateVerdict, decideMemoryGate } from "@zoonk/ai/tasks/memory/memory-decisions";
import { memoryGateClassifier } from "@zoonk/ai/tasks/memory/memory-gate";
import { type MemoryGateExpected, type MemoryGateInput, TEST_CASES } from "./test-cases";

type MemoryGateOutput = Pick<MemoryGateVerdict, "decision">;

async function gateCandidate({ candidate, model }: MemoryGateInput & { model: string }) {
  const { answers, state, usage } = await evaluateQuestions({
    fallbackModel: model,
    input: memoryGateClassifier.toInput(candidate),
    model,
    questions: memoryGateClassifier.questions,
    task: "memory-gate",
  });

  const probabilities = {
    explicitlyAsked: answers.explicitlyAsked.probability,
    lasting: answers.lasting.probability,
    sensitive: answers.sensitive.probability,
  };

  return {
    data: { decision: decideMemoryGate(probabilities).decision },
    probabilities,
    systemPrompt: memoryGateClassifier.questions.lasting.instructions,
    usage,
    userPrompt: state,
  };
}

const scoreMemoryGate: TaskScorer<MemoryGateExpected> = ({ output, testCase }) => {
  const { decision } = JSON.parse(output) as MemoryGateOutput;
  const expected = testCase.expected?.decision ?? "keep";
  const classification = { expected, predicted: decision };

  if (decision === expected) {
    return { ...createFixedScore({ conclusion: "None", score: 10 }), classification };
  }

  const keptSensitive = expected === "sensitive" && decision === "keep";
  const conclusion = `Expected ${expected}; got ${decision}.`;

  return { ...createFixedScore({ conclusion, score: keptSensitive ? 6 : 7 }), classification };
};

export const memoryGateTask: Task<MemoryGateInput, MemoryGateOutput, MemoryGateExpected> = {
  description:
    "Decide whether a candidate memory fact is lasting and, when sensitive, whether an adult explicitly asked to keep it",
  evaluate: gateCandidate,
  generate: gateCandidate,
  id: "memory-gate",
  name: "Memory gate",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code keeps or drops a candidate fact and flags sensitive ones",
    reason: "A sensitive fact kept by mistake is a privacy harm; cheaper models kept one",
    waits: "Nobody: background work",
  },
  score: scoreMemoryGate,
  testCases: TEST_CASES,
};
