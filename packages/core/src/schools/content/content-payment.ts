import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { findOwnTrial, findPlanSize } from "../../contracts/find-plans";
import { type ContentPayment, type ItemPiece } from "../../library/official-units/claim-writing";
import { type SchoolFacts } from "../access/school-facts";
import { hasLessons } from "../plans/school-plan";
import {
  type PlanTerms,
  getPlanLimit,
  getTrialsPot,
  isInTrialsPot,
  listOwnLessonsLimits,
} from "./content-limits";

type PaidBy = { now: Date; school: Pick<SchoolFacts, "id" | "plan"> };

/** What a school's plan says about new content. Null while it's over, or when its plan has none of ours. */
export async function findPlanTerms({ school: { id, plan } }: PaidBy): Promise<PlanTerms | null> {
  const { isTrial, name, state } = plan;
  // A school has one trial in its life, so adding a card to it goes on with the same amount.
  const trialId = isTrial && plan.isCard ? await findOwnTrial(id, "schools") : null;
  const subscriptionId = trialId ?? plan.subscriptionId;

  if (name === null || !hasLessons(plan) || state !== "active" || !subscriptionId) {
    return null;
  }

  const { cardMonth, contentUsd, students } = await findPlanSize(subscriptionId);

  return {
    cardMonth: isTrial ? null : cardMonth,
    contentUsd,
    isTrial,
    name,
    students,
    subscriptionId,
  };
}

/** Null when nobody pays now: what's owed waits for a plan that has it. */
export async function findPayment({
  piece,
  ...paid
}: PaidBy & {
  /** A trial's private lessons have a limit of their own besides. */
  piece?: "ownLesson";
}): Promise<ContentPayment | null> {
  const { now, school } = paid;
  const terms = await findPlanTerms(paid);

  if (!terms) {
    return null;
  }

  const { isTrial, subscriptionId } = terms;

  return {
    limits: [
      getPlanLimit({ now, terms }),
      ...(piece === "ownLesson" ? listOwnLessonsLimits(terms) : []),
      ...(isInTrialsPot(terms) ? [getTrialsPot(now)] : []),
    ],
    organizationId: school.id,
    payer: isTrial ? "trial" : "contract",
    subscriptionId,
  };
}

/**
 * What a school gets of an item. Something to write is for an item that's about writing, and never for a child who
 * doesn't read yet.
 */
export function listPieces(
  { isWriting }: { isWriting: boolean },
  stage?: ContentStage | null,
): ItemPiece[] {
  return [
    "classPlan",
    "lessons",
    ...(isWriting && stage !== "firstReaders" ? (["writingTask"] as const) : []),
  ];
}
