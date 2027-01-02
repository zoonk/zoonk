"use client";

import { type ContractDraft } from "@/components/contracts/contract-draft";
import { ContractForm } from "@/components/contracts/contract-form";
import { type Place } from "@/components/contracts/contract-places";
import { type RunningPlan } from "@/components/contracts/running-plan";
import { formatCount } from "@/lib/format";
import { CONTRACT_PLANS } from "@zoonk/core/contracts/contract-terms";
import { type PlanFamily } from "@zoonk/core/contracts/plan-changes";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { type Route } from "next";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { SCHOOLS, STUDENTS } from "../school-words";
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

/** `startsOpen` comes from a link to the form: after adding the school, or from the command line. */
export function PlanSheet({
  children,
  draft,
  family,
  hasPlan,
  name,
  places,
  requestId,
  running,
  schoolId,
  startsOpen,
  thenOpen,
}: {
  children: React.ReactNode;
  draft: ContractDraft;
  /** Whoever a new plan could meet another of. */
  family: PlanFamily;
  hasPlan: boolean;
  name: string;
  places: readonly Place[];
  requestId: string | null;
  running: readonly RunningPlan[];
  schoolId: string;
  startsOpen: boolean;
  /** Where to go once the plan is given. */
  thenOpen: Route | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(startsOpen);

  function change(isOpen: boolean) {
    setOpen(isOpen);

    if (!isOpen && startsOpen) {
      router.replace(`/schools/${schoolId}`, { scroll: false });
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
              {places.length > 1
                ? `It opens in its ${formatCount(places.length, "school")} on the first day, paid or not.`
                : "It opens on the first day, paid or not."}
            </DrawerDescription>
          </DrawerHeader>

          <ContractForm
            action={givePlanAction}
            draft={draft}
            // What they have changed, so the next form starts from it.
            key={JSON.stringify([draft, running])}
            onGiven={() => {
              if (thenOpen) {
                setOpen(false);
                router.replace(thenOpen, { scroll: false });
              } else {
                change(false);
              }
            }}
            holder={{ ...family, areCardsStoppedHere: false, ownerId: schoolId }}
            people={STUDENTS}
            placeWords={SCHOOLS}
            places={places}
            plans={CONTRACT_PLANS.schools}
            requestId={requestId}
            running={running}
          />
        </DrawerPopup>
      </Drawer>
    </OpenPlanSheet>
  );
}
