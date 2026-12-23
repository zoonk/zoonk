"use client";

import { type ContractDraft } from "@/components/contracts/contract-draft";
import { ContractForm } from "@/components/contracts/contract-form";
import { type Place } from "@/components/contracts/contract-places";
import { type RunningPlan } from "@/components/contracts/running-plan";
import { formatCount } from "@/lib/format";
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
import { useState } from "react";
import { SCHOOLS, STUDENTS } from "../school-words";
import { givePlanAction } from "./_actions/give-plan";

/** `startsOpen` comes from a link to the form: after adding the school, or from the command line. */
export function GivePlanButton({
  draft,
  hasPlan,
  name,
  places,
  requestId,
  running,
  schoolId,
  startsOpen,
}: {
  draft: ContractDraft;
  hasPlan: boolean;
  name: string;
  places: readonly Place[];
  requestId: string | null;
  running: readonly RunningPlan[];
  schoolId: string;
  startsOpen: boolean;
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
    <>
      <Button onClick={() => setOpen(true)} size="bar" variant={hasPlan ? "outline" : "default"}>
        {hasPlan ? "Change the plan" : "Give a plan"}
      </Button>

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
            onGiven={() => change(false)}
            ownerId={schoolId}
            people={STUDENTS}
            placeWords={SCHOOLS}
            places={places}
            plans={CONTRACT_PLANS.schools}
            requestId={requestId}
            running={running}
          />
        </DrawerPopup>
      </Drawer>
    </>
  );
}
