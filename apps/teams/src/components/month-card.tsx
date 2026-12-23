"use client";

import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { TEAM_PRICES, estimateTeamMonth } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Switch } from "@zoonk/ui/components/switch";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { type ReactNode, useState } from "react";

const PEOPLE = { max: 200, start: 50, step: 5 };

function Line({ children, price }: { children: ReactNode; price: string }) {
  return (
    <div>
      <dt>{children}</dt>
      <dd>{price}</dd>
    </div>
  );
}

/** An example month: move the people, or turn the calls off, and the bill follows. */
export function MonthCard({ currency }: { currency: BillCurrency }) {
  const t = useExtracted("teamMonth");
  const locale = useAppLocale();
  const [people, setPeople] = useState(PEOPLE.start);
  const [withCalls, setWithCalls] = useState(true);
  const about = useEstimatedPrice(locale, currency);
  const price = (cents: number) => formatPrice(cents, currency, locale);
  const estimate = (cents: number) => (cents === 0 ? price(cents) : about(cents));
  const month = estimateTeamMonth({ currency, people, withCalls });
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
      <div className="teams-people">
        <h2>{size}</h2>
        {!alone && (
          <p>
            {t({
              description:
                "Beside “50 people” on an example bill: how many of them learn something that month.",
              message:
                "{count, plural, one {if # learns this month} other {if # learn this month}}",
              values: { count: month.learners },
            })}
          </p>
        )}
      </div>
      <input
        aria-label={t({
          description: "Names the slider that changes an example month's bill, for screen readers.",
          message: "People in your team",
        })}
        aria-valuetext={size}
        className="st-range"
        max={PEOPLE.max}
        min={0}
        onChange={(event) => setPeople(Math.max(1, event.target.valueAsNumber))}
        step={PEOPLE.step}
        type="range"
        value={alone ? 0 : people}
      />
      <dl className="st-plan-lines st-plan-bill">
        <Line price={price(month.team)}>
          {alone
            ? t({
                description: "On an example bill: one person with no team, who pays nothing.",
                message: "Alone",
              })
            : `${people} × ${price(TEAM_PRICES[currency].person)}`}
        </Line>
        <Line price={estimate(month.lessons.amount)}>
          {t({
            description:
              "On an example bill: the AI that wrote the month's new lessons. A lesson that already exists costs nothing.",
            message: "AI, for {count, plural, one {# new lesson} other {# new lessons}}",
            values: { count: month.lessons.count },
          })}
        </Line>
        <Line price={estimate(month.calls.amount)}>
          <span className="teams-switch">
            {t({
              description:
                "On an example bill, beside a switch that turns the calls off: people practice hard phone calls with an AI.",
              message: "AI, for {count, plural, one {# practice call} other {# practice calls}}",
              values: { count: month.calls.count },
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
        <Line price={estimate(month.chatsAndHelp)}>
          {t({
            description:
              "On an example bill: practice by message, and questions people ask inside a lesson.",
            message: "AI, for chats and help",
          })}
        </Line>
        <Line price={price(month.total)}>
          {t({
            description:
              "On an example bill, beside the month's total, an estimate in large type: “A month, about $286”.",
            message: "A month, about",
          })}
        </Line>
      </dl>
    </div>
  );
}
