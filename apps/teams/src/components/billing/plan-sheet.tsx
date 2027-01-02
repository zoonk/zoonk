"use client";

import { type OpenedCompany } from "@/components/app/company-context";
import { type Offer } from "@/lib/billing";
import { readOfferAction } from "@/lib/billing-actions";
import { runsCompany } from "@/lib/places";
import { safeAsync } from "@zoonk/utils/error";
import { useCallback, useState } from "react";
import { countOnPlan } from "./count-on-plan";
import { PlanSheetContext } from "./plan-sheet-context";
import { StartPaying } from "./start-paying";

type Shown = { company: string; offer: Offer };

/** One for the whole company, so it stays when the row somebody pressed is gone. */
export function PlanSheetProvider({
  children,
  opening,
}: {
  children: React.ReactNode;
  opening: Promise<OpenedCompany>;
}) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const openPlan = useCallback(async () => {
    const opened = await opening;

    if (opened.status !== "open" || !runsCompany(opened.company.current)) {
      return false;
    }

    const { address } = opened.company.current;
    const { data: offer } = await safeAsync(() => readOfferAction(address));

    if (!offer || offer.isPaying) {
      return false;
    }

    setShown({ company: address, offer });
    setIsOpen(true);
    return true;
  }, [opening]);

  return (
    <PlanSheetContext value={openPlan}>
      {children}
      {shown && (
        <StartPaying
          company={shown.company}
          offer={shown.offer}
          onOpenChange={setIsOpen}
          open={isOpen}
          people={countOnPlan(shown.offer)}
        />
      )}
    </PlanSheetContext>
  );
}
