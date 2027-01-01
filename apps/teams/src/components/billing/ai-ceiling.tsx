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
              "Beside how much of our AI a company used, of what it may use before it pays its first bill.",
            message: "AI until your first bill is paid",
          })}
        >
          {t({
            description: "How much of an amount of money is used, such as “$12 of $20”.",
            message: "{used} of {ceiling}",
            values: { ceiling: money(ceilingCents), used: money(usedCents) },
          })}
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
