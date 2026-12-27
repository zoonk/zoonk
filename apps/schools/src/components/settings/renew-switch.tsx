"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { PlanChangeButton } from "./plan-change-button";
import { usePlanChange } from "./use-plan-change";

/** Stops a plan at the end of what was paid, with what happens after said first, or takes that back. */
export function RenewSwitch({
  schoolId,
  stops,
  until,
}: {
  schoolId: string;
  stops: boolean;
  until: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { busy, send } = usePlanChange();
  const day = formatIsoDate({ isoDate: until, locale, today: until, year: "always" });

  if (stops) {
    return (
      <Button
        busy={busy}
        className="self-start"
        onClick={() => send({ schoolId, what: "renewAgain" })}
        size="lg"
        type="button"
      >
        {t({
          description: "Takes back stopping a plan, so it's paid again.",
          message: "Keep our plan",
        })}
      </Button>
    );
  }

  return (
    <PlanChangeButton
      change={{ schoolId, what: "stop" }}
      className="self-start"
      description={t(
        "You won’t be charged again. After that day everything works for 30 days more, and then you have 90 days to take your records.",
      )}
      title={t("Stop on {day}?", { day })}
    >
      {t({
        description: "Stops a plan from being paid again. It goes on until its last day.",
        message: "Stop the plan",
      })}
    </PlanChangeButton>
  );
}
