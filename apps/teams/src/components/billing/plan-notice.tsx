"use client";

import { type Bill } from "@/lib/billing";
import { openCardPageAction } from "@/lib/billing-actions";
import { useFormatIsoDate, useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOpenPage } from "./use-action-press";
import { useMoney } from "./use-money";

function CardFailed({ company, paidBy }: { company: string; paidBy: Date | null }) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const card = useOpenPage(() => openCardPageAction(company));

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-sm">
        <TriangleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
        {paidBy
          ? t({
              description: "On a company's bill. {day} is a day, such as January 8, 2027.",
              message: "The last payment didn’t go through. Update your card by {day}.",
              values: { day: day(paidBy) },
            })
          : t({
              description: "On a company's bill, once its card failed for a week.",
              message:
                "The last payment didn’t go through. Update your card to start again. Nobody is charged until then.",
            })}
      </p>
      <Button busy={card.pending} className="shrink-0" onClick={card.press}>
        {t("Update card")}
      </Button>
    </div>
  );
}

export function Agreed({
  currency,
  plan,
}: {
  currency: string;
  plan: Extract<Bill["plan"], { kind: "contract" }>;
}) {
  const t = useExtracted();
  const day = useFormatIsoDate();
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
    endsOn && t("Until {day}", { day: day(toIsoDay(endsOn)) }),
  ].filter((fact) => typeof fact === "string");

  return (
    <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

export function PlanNotice({ company, plan }: { company: string; plan: Bill["plan"] }) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const isoDay = useFormatIsoDate();

  if (plan.kind !== "card") {
    return null;
  }

  if (plan.isPaused || plan.paidBy) {
    return <CardFailed company={company} paidBy={plan.isPaused ? null : plan.paidBy} />;
  }

  if (plan.contractOn) {
    return (
      <p className="text-sm">
        {t({
          description:
            "On the bill of a company that pays by card and agreed on a contract with us. {day} is a day, such as January 8, 2027.",
          message: "Your contract starts on {day}.",
          values: { day: isoDay(toIsoDay(plan.contractOn)) },
        })}
      </p>
    );
  }

  return plan.endsAt ? (
    <p className="text-sm">{t("Your plan ends on {day}.", { day: day(plan.endsAt) })}</p>
  ) : null;
}
