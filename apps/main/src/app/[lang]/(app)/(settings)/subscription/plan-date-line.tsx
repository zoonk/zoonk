"use client";

import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useLearnerClock } from "@zoonk/learn/_utils/learner-clock";
import { QUANTITY_UNIT_CLASS } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { renderPlanDate } from "./plan-date";

export type PlanDateKind = "ends" | "renews" | "until";

/** The plan's sentence, which a screen reader hears in place of the drawn date. */
function PlanDateSentence({ kind, moment }: { kind: PlanDateKind; moment: Date }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const values = { date: formatDate(moment, "row", { year: "always" }), mono: renderPlanDate };

  const lines: Record<PlanDateKind, () => React.ReactNode> = {
    ends: () => t.rich("Plus ends on <mono>{date}</mono>.", values),
    renews: () => t.rich("Renews on <mono>{date}</mono>.", values),
    until: () => t.rich("You have Plus until <mono>{date}</mono>.", values),
  };

  return <p className="sr-only">{lines[kind]()}</p>;
}

/**
 * The day Plus renews or ends, drawn large in the learner's zone, with a countdown only to an end. Drawn
 * in the browser, as every other date a learner reads.
 */
export function PlanDateReadout({ kind, moment }: { kind: PlanDateKind; moment: Date }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { now } = useLearnerClock();
  const daysLeft = Math.max(0, Math.ceil((moment.getTime() - now.getTime()) / MS_PER_DAY));

  const label =
    kind === "renews"
      ? t({
          description:
            "Small word before the big date on the Plus card of the subscription page: the day Plus renews, as in “renews Nov 27 2027”.",
          message: "renews",
        })
      : t({
          description:
            "Small word before the big date on the Plus card of the subscription page: the last day of Plus, as in “until Nov 27 2027”.",
          message: "until",
        });

  return (
    <>
      <PlanDateSentence kind={kind} moment={moment} />

      <div
        aria-hidden="true"
        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
      >
        <p className="flex flex-wrap items-baseline gap-2">
          <span className={cn(QUANTITY_UNIT_CLASS, "text-base")}>{label}</span>
          <span className="text-readout text-5xl">
            {formatDate(moment, "row", { year: "never" })}
          </span>
          <span className={cn(QUANTITY_UNIT_CLASS, "text-xl tabular-nums")}>
            {formatDate(moment, "year")}
          </span>
        </p>

        {kind !== "renews" && (
          <p className="text-muted-foreground font-mono text-sm tabular-nums">
            {t({
              description:
                "On the Plus card of the subscription page, beside the big date: how many days are left until it.",
              message: "{count, plural, one {# day left} other {# days left}}",
              values: { count: daysLeft },
            })}
          </p>
        )}
      </div>
    </>
  );
}
