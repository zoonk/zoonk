import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { ensureExamWords } from "../research/steps/exam-words-steps";
import { placeExamSkillsStep } from "./steps/place-exam-skills-step";

export async function placeExamSkills({
  input,
  userId,
}: Extract<OwedFollowUp, { kind: "placeExamSkills" }>) {
  const { examBlueprintId, language } = input;

  await ensureExamWords({
    analytics: { distinctId: userId },
    examBlueprintId,
    language,
    wait: "later",
  });

  await placeExamSkillsStep(input, userId);
}
