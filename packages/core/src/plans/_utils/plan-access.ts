import "server-only";
import { type Goal } from "@zoonk/db";
import { getAllowance } from "../../entitlements/get-allowance";
import { type PlanView } from "../plan-view-contract";

export async function getPlanAccess({
  calls,
  goal: { id, kind },
}: {
  calls: boolean;
  goal: Pick<Goal, "id" | "kind">;
}): Promise<PlanView["access"]> {
  if (kind === "language") {
    return { callsRequirePlus: !calls, mocksRequirePlus: false };
  }

  if (kind !== "exam") {
    return { mocksRequirePlus: false };
  }

  const allowance = await getAllowance(id);
  return { mocksRequirePlus: !(allowance?.examPrep?.includesMockExams ?? false) };
}
