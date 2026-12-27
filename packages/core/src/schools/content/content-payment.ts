import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { findOwnTrial, findPlanSize } from "../../contracts/find-plans";
import { type ContentPayment, type ItemPiece } from "../../library/official-units/claim-writing";
import { type SchoolFacts, listSchoolsOfItsPeople } from "../access/school-facts";
import { hasLessons } from "../plans/school-plan";
import {
  getAloneLimits,
  getCardMonthLimits,
  getOwnLessonsLimit,
  getPlanLimit,
  getTrialsPot,
  getsLessThanAlone,
  isInTrialsPot,
} from "./content-limits";

async function payAlone({ id, now }: { id: string; now: Date }): Promise<ContentPayment> {
  return {
    limits: getAloneLimits({ now, organizationIds: await listSchoolsOfItsPeople(id) }),
    organizationId: id,
    payer: "alone",
    subscriptionId: null,
  };
}

/** Null while its plan is over: what's owed waits for the next one. */
export async function findPayment({
  now,
  piece,
  school,
}: {
  now: Date;
  /** A private lesson has a limit of its own besides. */
  piece?: "ownLesson";
  school: Pick<SchoolFacts, "id" | "plan">;
}): Promise<ContentPayment | null> {
  const { id, plan } = school;
  const { isTrial, name, state } = plan;
  // A school has one trial in its life, so adding a card to it goes on with the same amount.
  const trialId = isTrial && plan.isCard ? await findOwnTrial(id, "schools") : null;
  const subscriptionId = trialId ?? plan.subscriptionId;

  if (name === null) {
    return payAlone({ id, now });
  }

  if (state !== "active" || !subscriptionId) {
    return null;
  }

  const { cardMonth, contentUsd, students } = await findPlanSize(subscriptionId);

  const terms = {
    cardMonth: isTrial ? null : cardMonth,
    contentUsd,
    isTrial,
    name,
    students,
    subscriptionId,
  };

  if (getsLessThanAlone(terms)) {
    return payAlone({ id, now });
  }

  const own = [
    getPlanLimit({ now, terms }),
    ...(piece === "ownLesson" ? [getOwnLessonsLimit({ now, terms })] : []),
  ];

  return isInTrialsPot(terms)
    ? { limits: [...own, getTrialsPot(now)], organizationId: id, payer: "trial", subscriptionId }
    : {
        limits: [...own, ...getCardMonthLimits(terms)],
        organizationId: id,
        payer: "contract",
        subscriptionId,
      };
}

/**
 * What a school gets of an item. Lessons are for a plan that has them, and something to write is for an item
 * that's about writing, whatever the plan, and never for a child who doesn't read yet.
 */
export function listPieces(
  { plan }: Pick<SchoolFacts, "plan">,
  { isWriting }: { isWriting: boolean },
  stage?: ContentStage | null,
): ItemPiece[] {
  return [
    "classPlan",
    ...(hasLessons(plan) ? (["lessons"] as const) : []),
    ...(isWriting && stage !== "firstReaders" ? (["writingTask"] as const) : []),
  ];
}
