import { type FollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { placeStoredExamSkills } from "@zoonk/core/library/exams/words/place-stored-exam-skills";

export async function placeExamSkillsStep(
  input: Extract<FollowUp, { kind: "placeExamSkills" }>["input"],
  userId: string,
) {
  "use step";
  await placeStoredExamSkills(input, userId);
}
