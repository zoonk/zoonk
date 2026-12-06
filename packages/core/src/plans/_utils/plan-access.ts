import "server-only";
import { type GoalKind } from "@zoonk/db";
import { getAllowance } from "../../entitlements/get-allowance";
import { type PlanView } from "../plan-view-contract";

export async function getPlanAccess({
  goalKind,
  phaseChallengesRequired,
}: {
  goalKind: GoalKind;
  phaseChallengesRequired: boolean;
}): Promise<PlanView["access"]> {
  if (goalKind === "language") {
    return { callsRequirePlus: !phaseChallengesRequired, mocksRequirePlus: false };
  }

  if (goalKind !== "exam") {
    return { mocksRequirePlus: false };
  }

  const allowance = await getAllowance();
  return { mocksRequirePlus: !(allowance?.examPrep?.includesMockExams ?? false) };
}
