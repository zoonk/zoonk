"use client";

import { type Bill } from "@/lib/billing";
import { openCardPageAction } from "@/lib/billing-actions";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate, useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { CalendarClockIcon, CalendarXIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SettleCard } from "../look/settle-card";
import { ValueRow } from "../settings/value-row";
import { isCardFailed } from "./is-card-failed";
import { useOpenPage } from "./use-action-press";
import { useMoney } from "./use-money";

function CardFailed({
  company,
  owed,
  paidBy,
}: {
  company: string;
  /** What wasn't paid, as money. Null where no bill says it. */
  owed: string | null;
  paidBy: Date | null;
}) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const card = useOpenPage(() => openCardPageAction(company));

  return (
    <SettleCard
      line={
        paidBy
          ? t({
              description:
                "Under “The last payment didn’t go through”. {day} is a day, such as January 8, 2027.",
              message: "Update your card by {day}.",
              values: { day: day(paidBy, "sentence") },
            })
          : t({
              description:
                "Under “The last payment didn’t go through”, once a company's card failed for a week.",
              message: "Nobody is charged until you update your card.",
            })
      }
      title={
        <>
          {owed && <BigQuantity className="mb-2 block">{owed}</BigQuantity>}
          {t("The last payment didn’t go through")}
        </>
      }
    >
      <Button busy={card.pending} onClick={card.press} size="lg">
        {t("Update card")}
      </Button>
    </SettleCard>
  );
}

type Contract = Extract<Bill["plan"], { kind: "contract" }>;
type Next = NonNullable<Contract["next"]>;

/** What comes after the plan that's on: its first day, and what it costs. */
function NextRow({
  currency,
  next: { priceCents, startsOn, unit },
}: {
  currency: string;
  next: Next;
}) {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const money = useMoney(currency);
  const price = priceCents === null ? null : money(priceCents);

  const forEach = {
    everyone: t({
      description: "A price for a whole company. {price} is an amount, such as $5,000.",
      message: "{price} for everybody",
      values: { price: price ?? "" },
    }),
    personMonth: t({
      description: "A price for each person in a company, a month. {price} is such as $5.",
      message: "{price} a person, a month",
      values: { price: price ?? "" },
    }),
  };

  return (
    <ValueRow
      icon={CalendarClockIcon}
      name={t({
        description:
          "[starts-on] Beside what a company's plan costs after the one it has now. {day} is the first day of it, such as January 20, 2027.",
        message: "From {day}",
        values: { day: day(toIsoDay(startsOn)) },
      })}
    >
      {price === null
        ? t({
            description: "[free-price] Beside the day a company's next plan starts: its price.",
            id: "freePrice",
            message: "Free",
          })
        : forEach[unit]}
    </ValueRow>
  );
}

export function Agreed({ currency, plan }: { currency: string; plan: Contract }) {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const money = useMoney(currency);
  const { aiInsideCents, endsOn, next, priceCents, unit } = plan;

  return (
    <ListGroup>
      {priceCents !== null && (
        <ValueRow
          icon={UsersIcon}
          name={
            unit === "personMonth"
              ? t({
                  description: "On a contract, beside a price: it's for each person, each month.",
                  message: "Each person, each month",
                })
              : t({
                  description: "On a contract, beside a price for all of them.",
                  message: "Everybody",
                })
          }
        >
          {money(priceCents)}
        </ValueRow>
      )}
      {aiInsideCents !== null && (
        <ValueRow
          icon={SparklesIcon}
          name={t({
            description:
              "On a contract, beside an amount: how much of our AI its price includes in each month.",
            message: "AI included, each month",
          })}
        >
          {money(aiInsideCents)}
        </ValueRow>
      )}
      {endsOn && (
        <ValueRow
          icon={CalendarXIcon}
          name={t({
            description: "Beside the last day of a company's plan.",
            message: "The plan ends",
          })}
        >
          {day(toIsoDay(endsOn))}
        </ValueRow>
      )}
      {next && <NextRow currency={currency} next={next} />}
    </ListGroup>
  );
}

export function PlanNotice({
  bills,
  company,
  currency,
  plan,
}: {
  bills: Bill["bills"];
  company: string;
  currency: string;
  plan: Bill["plan"];
}) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const money = useMoney(currency);
  const unpaid = bills.filter(({ isUnpaid }) => isUnpaid);
  const owedCents = unpaid.reduce((sum, { totalCents }) => sum + totalCents, 0);

  if (plan.kind === "contract") {
    return null;
  }

  if (plan.kind === "card" && isCardFailed(plan)) {
    return (
      <CardFailed
        company={company}
        owed={owedCents > 0 ? money(owedCents) : null}
        paidBy={plan.isPaused ? null : plan.paidBy}
      />
    );
  }

  if (plan.next) {
    return (
      <ListGroup>
        <NextRow currency={currency} next={plan.next} />
      </ListGroup>
    );
  }

  return plan.kind === "card" && plan.endsAt ? (
    <ListGroup>
      <ValueRow
        icon={CalendarXIcon}
        name={t({
          description: "Beside the last day of a company's plan.",
          message: "The plan ends",
        })}
      >
        {day(plan.endsAt)}
      </ValueRow>
    </ListGroup>
  ) : null;
}
