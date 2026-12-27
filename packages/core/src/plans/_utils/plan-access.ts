import "server-only";
import { type GoalKind } from "@zoonk/db";
import { readOwnExamPrep } from "../../entitlements/_utils/own-exam-prep";
import { type PlanView } from "../plan-view-contract";

export async function getPlanAccess({
  calls,
  goalKind,
}: {
  calls: boolean;
  goalKind: GoalKind;
}): Promise<PlanView["access"]> {
  if (goalKind === "language") {
    return { callsRequirePlus: !calls, mocksRequirePlus: false };
  }

  if (goalKind !== "exam") {
    return { mocksRequirePlus: false };
  }

  const examPrep = await readOwnExamPrep();
  return { mocksRequirePlus: !examPrep?.includesMockExams };
}
