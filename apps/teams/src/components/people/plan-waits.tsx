"use client";

import { countOnPlan } from "@/components/billing/count-on-plan";
import { StartPaying } from "@/components/billing/start-paying";
import { SettleCard } from "@/components/look/settle-card";
import { type Offer } from "@/lib/billing";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useState } from "react";

export function PlanWaits({ company, offer }: { company: string; offer: Offer }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  if (offer.waiting === 0) {
    return null;
  }

  return (
    <>
      <SettleCard
        title={t(
          "{count, plural, one {# person gets in once your plan starts} other {# people get in once your plan starts}}",
          { count: offer.waiting },
        )}
      >
        <EnterButton onClick={() => setOpen(true)} size="lg">
          {t({ description: "A button. Opens what a company's plan costs.", message: "Start it" })}
        </EnterButton>
      </SettleCard>
      <StartPaying
        company={company}
        offer={offer}
        onOpenChange={setOpen}
        open={open}
        people={countOnPlan(offer)}
      />
    </>
  );
}
