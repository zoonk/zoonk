import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { findOwnTrial, findPlanSize } from "../../contracts/find-plans";
import { type ContentPayment, type ItemPiece } from "../../library/official-units/claim-writing";
import { type SchoolFacts, listSchoolsOfItsPeople } from "../access/school-facts";
import { hasLessons } from "../plans/school-plan";
import { canWriteIn } from "../work/old-enough";
import { getAloneLimits, getPlanLimit, getTrialsPot, isInTrialsPot } from "./content-limits";

/** Null while its plan is over: what's owed waits for the next one. */
export async function findPayment({
  now,
  school,
}: {
  now: Date;
  school: Pick<SchoolFacts, "id" | "plan">;
}): Promise<ContentPayment | null> {
  const { id, plan } = school;
  const { isTrial, name, state } = plan;
  // A school has one trial in its life, so adding a card to it goes on with the same amount.
  const trialId = isTrial && plan.isCard ? await findOwnTrial(id, "schools") : null;
  const subscriptionId = trialId ?? plan.subscriptionId;

  if (name === null) {
    return {
      limits: getAloneLimits({ now, organizationIds: await listSchoolsOfItsPeople(id) }),
      organizationId: id,
      payer: "alone",
      subscriptionId: null,
    };
  }

  if (state !== "active" || !subscriptionId) {
    return null;
  }

  const { contentUsd, students } = await findPlanSize(subscriptionId);
  const terms = { contentUsd, isTrial, name, students, subscriptionId };
  const own = getPlanLimit({ now, terms });

  return isInTrialsPot(terms)
    ? { limits: [own, getTrialsPot(now)], organizationId: id, payer: "trial", subscriptionId }
    : { limits: [own], organizationId: id, payer: "contract", subscriptionId };
}

/**
 * What a school gets of an item. Lessons are for a plan that has them, and something to write is for an item
 * that's about writing, whatever the plan. A child who doesn't read yet gets nothing to write a text about, and
 * nothing at all in a language whose voice nobody listened to.
 */
export function listPieces(
  { plan }: Pick<SchoolFacts, "plan">,
  { isWriting }: { isWriting: boolean },
  readers?: { language: string; stage: ContentStage | null },
): ItemPiece[] {
  if (readers && !canWriteIn(readers)) {
    return [];
  }

  return [
    "classPlan",
    ...(hasLessons(plan) ? (["lessons"] as const) : []),
    ...(isWriting && readers?.stage !== "firstReaders" ? (["writingTask"] as const) : []),
  ];
}
