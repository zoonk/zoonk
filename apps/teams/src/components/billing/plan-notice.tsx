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

type Contract = Extract<Bill["plan"], { kind: "contract" }>;
type Next = NonNullable<Contract["next"]>;

function Facts({ facts }: { facts: readonly (string | null)[] }) {
  return (
    <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
      {facts
        .filter((fact) => fact !== null)
        .map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
    </ul>
  );
}

/** What comes after the plan that's on, and what it costs. */
function useNext(currency: string): (next: Next) => string {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const money = useMoney(currency);

  return ({ priceCents, startsOn, unit }) => {
    const from = day(toIsoDay(startsOn));

    if (priceCents === null) {
      return t({
        description:
          "On a company's bill: what it agreed on for after its plan. {day} is a day, such as January 20, 2027.",
        message: "Free from {day}",
        values: { day: from },
      });
    }

    const price = money(priceCents);

    return unit === "personMonth"
      ? t({
          description:
            "On a company's bill, under its price today: what the price becomes. {day} is a day, such as January 20, 2027, and {price} is a price, such as $5.",
          message: "From {day}, {price} for each person, each month",
          values: { day: from, price },
        })
      : t({
          description:
            "On a company's bill, under its price today: what the price becomes. {day} is a day, such as January 20, 2027, and {price} is a price, such as $5,000.",
          message: "From {day}, {price} for everybody",
          values: { day: from, price },
        });
  };
}

export function Agreed({ currency, plan }: { currency: string; plan: Contract }) {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const money = useMoney(currency);
  const describeNext = useNext(currency);
  const { aiInsideCents, endsOn, next, priceCents, unit } = plan;
  const price = priceCents === null ? null : money(priceCents);

  return (
    <Facts
      facts={[
        price &&
          (unit === "personMonth"
            ? t("{price} for each person, each month", { price })
            : t("{price} for everybody", { price })),
        aiInsideCents === null
          ? null
          : t({
              description: "On a contract. The price includes AI up to {price} in each month.",
              message: "AI included, up to {price} a month",
              values: { price: money(aiInsideCents) },
            }),
        endsOn && t("Until {day}", { day: day(toIsoDay(endsOn)) }),
        next && describeNext(next),
      ]}
    />
  );
}

export function PlanNotice({
  company,
  currency,
  plan,
}: {
  company: string;
  currency: string;
  plan: Bill["plan"];
}) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const describeNext = useNext(currency);

  if (plan.kind === "contract") {
    return null;
  }

  if (plan.kind === "card" && (plan.isPaused || plan.paidBy)) {
    return <CardFailed company={company} paidBy={plan.isPaused ? null : plan.paidBy} />;
  }

  if (plan.next) {
    return <p className="text-sm">{describeNext(plan.next)}</p>;
  }

  return plan.kind === "card" && plan.endsAt ? (
    <p className="text-sm">{t("Your plan ends on {day}.", { day: day(plan.endsAt) })}</p>
  ) : null;
}
