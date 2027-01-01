"use client";

import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { estimateTeamMonth } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Switch } from "@zoonk/ui/components/switch";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { type ReactNode, useState } from "react";

/** One at a time while each of them matters, and then as many as the next one does. */
const SIZES = [
  ...Array.from({ length: 30 }, (_, index) => index + 1),
  ...Array.from({ length: 14 }, (_, index) => 35 + index * 5),
  ...Array.from({ length: 10 }, (_, index) => 110 + index * 10),
];

const START = 10;

function Line({
  children,
  className,
  price,
}: {
  children: ReactNode;
  className?: string;
  price: string;
}) {
  return (
    <div className={className}>
      <dt>{children}</dt>
      <dd>{price}</dd>
    </div>
  );
}

export function MonthCard({ currency }: { currency: BillCurrency }) {
  const t = useExtracted("teamMonth");
  const locale = useAppLocale();
  const [people, setPeople] = useState(START);
  const [withCalls, setWithCalls] = useState(true);
  const price = (cents: number) => formatPrice(cents, currency, locale);
  const { amounts, counts, total } = estimateTeamMonth({ currency, people, withCalls });
  const alone = people === 1;

  const size = alone
    ? t({
        description: "Over a slider that sets how many people a team has, at its start.",
        message: "Just you",
      })
    : t({
        description: "Over a slider: how many people a team has.",
        message: "{count, plural, one {# person} other {# people}}",
        values: { count: people },
      });

  return (
    <div className="st-card st-plan">
      <h2 className="teams-people">{size}</h2>
      <input
        aria-label={t({
          description: "Names the slider that changes an example month's bill, for screen readers.",
          message: "People in your team",
        })}
        aria-valuetext={size}
        className="st-range"
        max={SIZES.length - 1}
        min={0}
        onChange={(event) => setPeople(SIZES[event.target.valueAsNumber] ?? START)}
        type="range"
        value={SIZES.indexOf(people)}
      />
      <dl className="st-plan-lines st-plan-bill">
        <Line price={price(amounts.team)}>
          {alone
            ? t({
                description:
                  "On an example bill: one person with no team, who has no monthly price.",
                message: "Alone",
              })
            : size}
        </Line>
        <Line price={price(amounts.lessons)}>
          {t({
            description:
              "On an example bill, beside about what they cost: the month's new lessons.",
            message: "{count, plural, one {# new lesson} other {# new lessons}}",
            values: { count: counts.lessons },
          })}
        </Line>
        <Line price={price(amounts.calls)}>
          <span className="teams-switch">
            {t({
              description:
                "On an example bill, beside a switch that turns them off: phone calls people practice with an AI. Keep it short, since it shares its line.",
              message: "{count, plural, one {# call} other {# calls}}",
              values: { count: counts.calls },
            })}
            <Switch
              aria-label={t({
                description:
                  "Names the switch that turns practice calls on or off in an example bill, for screen readers.",
                message: "Practice calls",
              })}
              checked={withCalls}
              onCheckedChange={setWithCalls}
            />
          </span>
        </Line>
        <Line price={price(amounts.chats)}>
          {t({
            description: "On an example bill: chats people practice with an AI.",
            message: "{count, plural, one {# chat} other {# chats}}",
            values: { count: counts.chats },
          })}
        </Line>
        <Line className="st-plan-total" price={price(total)}>
          {t({
            description:
              "On an example bill, beside the month's total, an estimate in large type: “A month, about $58”.",
            message: "A month, about",
          })}
        </Line>
      </dl>
    </div>
  );
}
