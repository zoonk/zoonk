import { type Task } from "@/lib/types";
import {
  LIBRARY_IDENTITY_MIN_PROBABILITY,
  evaluateLibraryIdentityCandidates,
  getLibraryIdentityQuestion,
} from "@zoonk/ai/tasks/identity/library-identity-decision";
import {
  type LibraryIdentityDecisionExpected,
  type LibraryIdentityDecisionInput,
  type LibraryIdentityDecisionOutput,
  scoreLibraryIdentityDecision,
} from "./scorer";
import { TEST_CASES } from "./test-cases";

async function decideIdentityPair({
  candidate,
  model,
  others = [],
  position = 0,
  subject,
}: LibraryIdentityDecisionInput & { model: string }) {
  const items = others.toSpliced(position, 0, candidate);

  const run = await evaluateLibraryIdentityCandidates({
    candidates: items.map((item, index) => ({ id: `candidate-${index + 1}`, item })),
    fallbackModel: model,
    model,
    subject,
  });

  const probability = run.probabilities[position] ?? 0;

  return {
    data: { reuse: probability >= LIBRARY_IDENTITY_MIN_PROBABILITY },
    probabilities: { true: probability },
    systemPrompt: getLibraryIdentityQuestion({ kind: subject.kind, position }).instructions,
    usage: run.usage,
    userPrompt: run.state,
  };
}

export const libraryIdentityDecisionTask: Task<
  LibraryIdentityDecisionInput,
  LibraryIdentityDecisionOutput,
  LibraryIdentityDecisionExpected
> = {
  description: "Decide whether an existing Library item can replace a requested one",
  evaluate: decideIdentityPair,
  generate: decideIdentityPair,
  id: "library-identity-decision",
  name: "Library identity decision",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code decides whether to reuse a Library entry or write a new one",
    reason: "Each miss writes content the Library already has",
    waits: "A learner waits while their new goal finds existing courses",
  },
  score: scoreLibraryIdentityDecision,
  testCases: TEST_CASES,
};
