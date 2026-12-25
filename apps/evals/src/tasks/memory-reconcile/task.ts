import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { classify } from "@zoonk/ai/evaluate/classify";
import {
  type MemoryReconcileAction,
  decideMemoryReconcile,
} from "@zoonk/ai/tasks/memory/memory-decisions";
import {
  type MemoryReconcileInput,
  memoryReconcileClassifier,
} from "@zoonk/ai/tasks/memory/memory-reconcile";
import { PERSONA_TEST_CASES } from "./persona-cases";
import { type MemoryReconcileExpected, TEST_CASES } from "./test-cases";

type MemoryReconcileOutput = { action: string };

function toLabel(action: MemoryReconcileAction): string {
  return "index" in action ? `${action.action}_${action.index + 1}` : action.action;
}

async function reconcileFact({ model, ...input }: MemoryReconcileInput & { model: string }) {
  const result = await classify({
    fallbackModel: model,
    input: memoryReconcileClassifier.toInput(input),
    instructions: memoryReconcileClassifier.instructions,
    labels: memoryReconcileClassifier.getLabels(input),
    model,
    task: "memory-reconcile",
  });

  const action = decideMemoryReconcile({
    choice: result.choice,
    existingCount: input.existing.length,
    intent: input.fact.intent,
    probabilities: result.probabilities,
  });

  return {
    data: { action: toLabel(action) },
    probabilities: result.probabilities ? { ...result.probabilities } : undefined,
    systemPrompt: memoryReconcileClassifier.instructions,
    usage: result.usage,
    userPrompt: result.state,
  };
}

function toKind(label: string): string {
  return label.split("_")[0] ?? label;
}

const scoreMemoryReconcile: TaskScorer<MemoryReconcileExpected> = ({ output, testCase }) => {
  const { action } = JSON.parse(output) as MemoryReconcileOutput;
  const accepted = testCase.expected?.actions ?? [];

  const classification = { expected: toKind(accepted[0] ?? "add"), predicted: toKind(action) };

  if (accepted.includes(action)) {
    return { ...createFixedScore({ conclusion: "None", score: 10 }), classification };
  }

  const destructive = action.startsWith("replace") || action.startsWith("remove");
  const conclusion = `Expected ${accepted.join(" or ")}; got ${action}.`;

  return { ...createFixedScore({ conclusion, score: destructive ? 6 : 7 }), classification };
};

export const memoryReconcileTask: Task<
  MemoryReconcileInput,
  MemoryReconcileOutput,
  MemoryReconcileExpected
> = {
  description:
    "Decide whether a new memory fact is added, ignored as a repeat, replaces an existing fact or removes one",
  evaluate: reconcileFact,
  generate: reconcileFact,
  id: "memory-reconcile",
  name: "Memory reconcile",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code replaces, merges or keeps facts",
    reason: "Code checks the action; the cheapest that matched every one",
    waits: "Nobody: background work",
  },
  score: scoreMemoryReconcile,
  testCases: [...TEST_CASES, ...PERSONA_TEST_CASES],
};
