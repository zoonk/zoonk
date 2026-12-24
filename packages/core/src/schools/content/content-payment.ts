import "server-only";
import { type ContentPiece } from "@zoonk/db";
import { findPlanContract } from "../../contracts/find-plans";
import { type ContentPayment } from "../../library/official-units/claim-writing";
import { type SchoolFacts, listSchoolsOfItsPeople } from "../access/school-facts";
import { ALONE_MONTH_USD, ALONE_TEACHER_USD, getPlanLimit } from "./content-limits";

/** Null while its plan is over: what's owed waits for the next one. */
export async function findPayment({
  id,
  plan,
}: Pick<SchoolFacts, "id" | "plan">): Promise<ContentPayment | null> {
  const { isTrial, name, state, subscriptionId } = plan;

  if (name === null) {
    return {
      limitUsd: ALONE_MONTH_USD,
      organizationId: id,
      payer: "alone",
      share: { limitUsd: ALONE_TEACHER_USD, organizationIds: await listSchoolsOfItsPeople(id) },
      subscriptionId: null,
    };
  }

  if (state !== "active" || !subscriptionId) {
    return null;
  }

  return {
    limitUsd: getPlanLimit({ contract: await findPlanContract(subscriptionId), isTrial }),
    organizationId: id,
    payer: isTrial ? "trial" : "contract",
    subscriptionId,
  };
}

/** Lessons are for a plan that has them. Any other gets what a teacher gives without one. */
export function listPieces({ plan }: Pick<SchoolFacts, "plan">): ContentPiece[] {
  return plan.name === "schoolAndLessons" ? ["classPlan", "lessons"] : ["classPlan"];
}
