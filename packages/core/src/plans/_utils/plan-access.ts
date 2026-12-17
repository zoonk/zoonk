import "server-only";
import { type GoalKind } from "@zoonk/db";
import { getAllowance } from "../../entitlements/get-allowance";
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

  const allowance = await getAllowance();
  return { mocksRequirePlus: !(allowance?.examPrep?.includesMockExams ?? false) };
}
