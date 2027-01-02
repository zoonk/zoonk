"use client";

import { ContractPlanSheet } from "@/components/contracts/plan-sheet";
import { CONTRACT_PLANS } from "@zoonk/core/contracts/contract-terms";
import { PEOPLE, PLACES } from "../team-words";
import { givePlanAction } from "./_actions/give-plan";

export function PlanSheet({
  companyId,
  ...sheet
}: Pick<
  React.ComponentProps<typeof ContractPlanSheet>,
  "children" | "draft" | "firstStart" | "hasPlan" | "name" | "requestId" | "running" | "startsOpen"
> & { companyId: string }) {
  return (
    <ContractPlanSheet
      {...sheet}
      action={givePlanAction}
      description="It opens on the first day, paid or not. Nothing closes on the last one."
      holder={{
        areCardsStoppedHere: true,
        headId: companyId,
        memberIds: [companyId],
        ownerId: companyId,
      }}
      path={`/teams/${companyId}`}
      people={PEOPLE}
      placeWords={PLACES}
      places={[]}
      plans={CONTRACT_PLANS.teams}
    />
  );
}
