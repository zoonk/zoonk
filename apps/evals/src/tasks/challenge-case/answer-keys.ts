import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { type WrittenChallengeCase } from "@zoonk/ai/tasks/challenge/challenge-schema";
import { type StepContentByKind } from "@zoonk/core/library/steps/contract/step-contract";

export function challengeAnswerKeys(
  written: WrittenChallengeCase | StepContentByKind["challenge"],
) {
  return answerKeyEvidence((label) => ({
    ...written,
    nodes: written.nodes.map((node, index) => label(node, `nodes[${index}]`)),
  }));
}
