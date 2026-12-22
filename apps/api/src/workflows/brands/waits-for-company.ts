import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { holdAnswerWorkStep, holdFixMediaStep } from "./steps/hold-steps";

/** What a company asked for keeps its row while the company's limit is full, for a later run to take. */
export async function waitsForCompany(followUp: OwedFollowUp): Promise<boolean> {
  if (followUp.kind === "answerBrandProblem") {
    const payer = await holdAnswerWorkStep({ id: followUp.input.problemId, kind: "problem" });
    return payer.status === "waiting";
  }

  if (followUp.kind === "writeBrandCourse") {
    const payer = await holdAnswerWorkStep({ id: followUp.input.courseId, kind: "team" });
    return payer.status === "waiting";
  }

  if (followUp.kind === "prepareContentFixMedia" || followUp.kind === "voiceContentFix") {
    const payer = await holdFixMediaStep(followUp.input.fixId);
    return payer.status === "waiting";
  }

  return false;
}
