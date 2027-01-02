"use client";

import { type Ai } from "@/lib/billing";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { GaugeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SettleCard } from "../look/settle-card";
import { ValueRow } from "../settings/value-row";
import { useTalkToUs } from "../use-talk-to-us";
import { useMoney } from "./use-money";

type Ceiling = NonNullable<Ai["ceiling"]>;

/** What's left of the AI a company may use before it pays its first bill, and an amber card once there's none. */
export function AiCeiling({
  ceiling: { ceilingCents, currency, state, until, usedCents },
}: {
  ceiling: Ceiling;
}) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const money = useMoney(currency);
  const { label, onClick } = useTalkToUs("teams-ai-ceiling");

  if (!state) {
    return null;
  }

  if (state === "near") {
    return (
      <ListGroup>
        <ValueRow
          control={
            <Button onClick={onClick} size="sm" variant="outline">
              {label}
            </Button>
          }
          icon={GaugeIcon}
          name={t({
            description:
              "Beside an amount of money, such as $8: how much of our AI a company may still use before it pays its first bill. What it used is on the same page.",
            message: "AI left until your first bill is paid",
          })}
        >
          {money(Math.max(0, ceilingCents - usedCents))}
        </ValueRow>
      </ListGroup>
    );
  }

  return (
    <SettleCard
      title={
        until
          ? t({
              description:
                "A company used all the AI we let it use before it pays its first bill. {day} is a day, such as January 8, 2027.",
              message: "AI is paused until your first bill is paid, on {day}.",
              values: { day: day(until, "sentence") },
            })
          : t("AI is paused until your first bill is paid.")
      }
    >
      <Button onClick={onClick} size="lg">
        {label}
      </Button>
    </SettleCard>
  );
}
