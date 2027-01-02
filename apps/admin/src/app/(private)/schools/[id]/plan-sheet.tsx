"use client";

import { ContractPlanSheet } from "@/components/contracts/plan-sheet";
import { formatCount } from "@/lib/format";
import { CONTRACT_PLANS } from "@zoonk/core/contracts/contract-terms";
import { type PlanFamily } from "@zoonk/core/contracts/plan-changes";
import { SCHOOLS, STUDENTS } from "../school-words";
import { givePlanAction } from "./_actions/give-plan";

export function PlanSheet({
  family,
  places,
  schoolId,
  ...sheet
}: Pick<
  React.ComponentProps<typeof ContractPlanSheet>,
  | "children"
  | "draft"
  | "hasPlan"
  | "name"
  | "places"
  | "requestId"
  | "running"
  | "startsOpen"
  | "thenOpen"
> & {
  /** Whoever a new plan could meet another of. */
  family: PlanFamily;
  schoolId: string;
}) {
  return (
    <ContractPlanSheet
      {...sheet}
      action={givePlanAction}
      description={
        places.length > 1
          ? `It opens in its ${formatCount(places.length, "school")} on the first day, paid or not.`
          : "It opens on the first day, paid or not."
      }
      holder={{ ...family, areCardsStoppedHere: false, ownerId: schoolId }}
      path={`/schools/${schoolId}`}
      people={STUDENTS}
      placeWords={SCHOOLS}
      places={places}
      plans={CONTRACT_PLANS.schools}
    />
  );
}
