"use client";

import { type ContractDraft } from "@/components/contracts/contract-draft";
import { ContractForm } from "@/components/contracts/contract-form";
import { type RunningPlan } from "@/components/contracts/running-plan";
import { CONTRACT_PLANS } from "@zoonk/core/contracts/contract-terms";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { PEOPLE, PLACES } from "../team-words";
import { givePlanAction } from "./_actions/give-plan";

const OpenPlanSheet = createContext<(() => void) | undefined>(undefined);

/** The header draws its buttons once for each width, so they share the one form below. */
export function PlanButton({ hasPlan, isMain }: { hasPlan: boolean; isMain: boolean }) {
  const open = useContext(OpenPlanSheet);

  return (
    <Button onClick={open} size="bar" variant={isMain ? "default" : "outline"}>
      {hasPlan ? "Change the plan" : "Give a plan"}
    </Button>
  );
}

export function PlanSheet({
  children,
  draft,
  firstStart,
  hasPlan,
  name,
  requestId,
  running,
  companyId,
  startsOpen,
}: {
  children: React.ReactNode;
  draft: ContractDraft;
  /** The first day a new plan can have. */
  firstStart: string;
  hasPlan: boolean;
  name: string;
  requestId: string | null;
  running: readonly RunningPlan[];
  companyId: string;
  startsOpen: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(startsOpen);

  function change(isOpen: boolean) {
    setOpen(isOpen);

    if (!isOpen && startsOpen) {
      router.replace(`/teams/${companyId}`, { scroll: false });
    }
  }

  return (
    <OpenPlanSheet value={() => setOpen(true)}>
      {children}

      <Drawer onOpenChange={change} open={open}>
        <DrawerPopup className="sm:max-w-2xl">
          <DrawerHeader closeLabel="Close">
            <DrawerTitle>{hasPlan ? `Change ${name}’s plan` : `Give ${name} a plan`}</DrawerTitle>
            <DrawerDescription>
              It opens on the first day, paid or not. Nothing closes on the last one.
            </DrawerDescription>
          </DrawerHeader>

          <ContractForm
            action={givePlanAction}
            draft={draft}
            firstStart={firstStart}
            // What they have changed, so the next form starts from it.
            key={JSON.stringify([draft, running])}
            holder={{
              areCardsStoppedHere: true,
              headId: companyId,
              memberIds: [companyId],
              ownerId: companyId,
            }}
            onGiven={() => change(false)}
            people={PEOPLE}
            placeWords={PLACES}
            places={[]}
            plans={CONTRACT_PLANS.teams}
            requestId={requestId}
            running={running}
          />
        </DrawerPopup>
      </Drawer>
    </OpenPlanSheet>
  );
}
