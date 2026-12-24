"use client";

import { type Ai } from "@/lib/billing";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { CirclePauseIcon, GaugeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTalkToUs } from "../use-talk-to-us";
import { useMoney } from "./use-money";

type Ceiling = NonNullable<Ai["ceiling"]>;

function useCeilingWords({ ceilingCents, currency, state, until, usedCents }: Ceiling): string {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const money = useMoney(currency);

  if (state === "reached") {
    return until
      ? t({
          description:
            "A company used all the AI we let it use before it pays its first bill. {day} is a day, such as January 8, 2027.",
          message: "AI is paused until your first bill is paid, on {day}.",
          values: { day: day(until) },
        })
      : t("AI is paused until your first bill is paid.");
  }

  return t({
    description:
      "On what a company's AI costs, before it paid any bill. Both are amounts of money.",
    message: "{used} of the {ceiling} of AI you can use until your first bill is paid.",
    values: { ceiling: money(ceilingCents), used: money(usedCents) },
  });
}

/** Our own ceiling, only once it's close, with the one thing that lifts it sooner. */
export function AiCeiling({ ceiling }: { ceiling: Ceiling }) {
  const words = useCeilingWords(ceiling);
  const { label, onClick } = useTalkToUs("teams-ai-ceiling");
  const Icon = ceiling.state === "reached" ? CirclePauseIcon : GaugeIcon;

  return (
    ceiling.state && (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm">
          <Icon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          {words}
        </p>
        <Button onClick={onClick} variant="outline">
          {label}
        </Button>
      </div>
    )
  );
}
