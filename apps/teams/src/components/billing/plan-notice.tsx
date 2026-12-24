"use client";

import { type Bill } from "@/lib/billing";
import { openCardPageAction } from "@/lib/billing-actions";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOpenPage } from "./use-action-press";
import { useMoney } from "./use-money";

function CardFailed({ company, paidBy }: { company: string; paidBy: Date }) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const card = useOpenPage(() => openCardPageAction(company));

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-sm">
        <TriangleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
        {t({
          description: "On a company's bill. {day} is a day, such as January 8, 2027.",
          message: "The last payment didn’t go through. Update your card by {day}.",
          values: { day: day(paidBy) },
        })}
      </p>
      <Button busy={card.pending} onClick={card.press}>
        {t("Update card")}
      </Button>
    </div>
  );
}

/** What was agreed with our team, in place of a card. */
export function Agreed({
  currency,
  plan,
}: {
  currency: string;
  plan: Extract<Bill["plan"], { kind: "contract" }>;
}) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const money = useMoney(currency);
  const { aiInsideCents, endsOn, priceCents, unit } = plan;

  const facts = [
    priceCents !== null &&
      (unit === "personMonth"
        ? t("{price} for each person, each month", { price: money(priceCents) })
        : t("{price} for everybody", { price: money(priceCents) })),
    aiInsideCents !== null &&
      t({
        description: "On a contract. The price includes AI up to {price} in each month.",
        message: "AI included, up to {price} a month",
        values: { price: money(aiInsideCents) },
      }),
    endsOn && t("Until {day}", { day: day(endsOn) }),
  ].filter((fact) => typeof fact === "string");

  return (
    <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

/** The one thing about the plan that needs saying, when there is one. */
export function PlanNotice({ company, plan }: { company: string; plan: Bill["plan"] }) {
  const t = useExtracted();
  const day = useFormatMomentDate();

  if (plan.kind === "card" && plan.paidBy) {
    return <CardFailed company={company} paidBy={plan.paidBy} />;
  }

  return plan.kind === "card" && plan.endsAt ? (
    <p className="text-sm">{t("Your plan ends on {day}.", { day: day(plan.endsAt) })}</p>
  ) : null;
}
