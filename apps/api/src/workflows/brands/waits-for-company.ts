import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { holdFixMediaStep } from "./steps/hold-steps";

/** A company's change keeps its row while the company's limit is full, for a later run to take. */
export async function waitsForCompany(followUp: OwedFollowUp): Promise<boolean> {
  if (followUp.kind !== "prepareContentFixMedia" && followUp.kind !== "voiceContentFix") {
    return false;
  }

  const payer = await holdFixMediaStep(followUp.input.fixId);
  return payer.status === "waiting";
}
