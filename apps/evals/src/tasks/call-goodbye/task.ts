import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import { type CallGoodbyeParams, checkCallGoodbye } from "@zoonk/ai/tasks/language/call-goodbye";
import { TEST_CASES } from "../conversation-objectives/test-cases";

export const callGoodbyeTask: Task<CallGoodbyeParams, { goodbye: boolean }, boolean> = {
  description: "Detect mutual goodbyes in live practice calls.",
  generate: checkCallGoodbye,
  id: "call-goodbye",
  latencyBudget: { p50: 2, p95: 4 },
  name: "Call goodbye",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "The live client ends a call after mutual goodbyes",
    reason: "A false positive interrupts the learner. A missed goodbye keeps them waiting.",
    waits: "A learner is still on the call",
  },
  score: ({ output, testCase }) => {
    const { goodbye } = JSON.parse(output) as { goodbye: boolean };
    const expected = testCase.expected === true;

    return {
      ...createFixedScore({
        conclusion: expected === goodbye ? "Correct ending" : "Wrong ending",
        score: expected === goodbye ? 10 : 1,
      }),
      classification: { expected: String(expected), predicted: String(goodbye) },
    };
  },
  testCases: TEST_CASES.filter((item) => !item.userInput.exam).map(
    ({ expected, id, userInput }) => ({
      expected: expected?.goodbye ?? false,
      id,
      userInput: { turns: userInput.turns },
    }),
  ),
};
