"use client";

import { MeterPart, MeterParts, MeterTick } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** A part for every question, blue for each one right, and a notch where a pass is. */
export function QuestionMeter({
  questions,
  right,
  toPass,
}: {
  questions: number;
  /** Left out before the test, when nothing is done yet. */
  right?: number;
  toPass: number;
}) {
  const t = useExtracted();

  const name =
    right === undefined
      ? undefined
      : t({
          description:
            "Read by screen readers for a bar with a part for each question of a test, its right ones filled.",
          message: "{right, number} of {total, number} right",
          values: { right, total: questions },
        });

  return (
    <div aria-label={name} className="relative w-full" role={name && "img"}>
      <MeterParts className="h-3">
        {Array.from({ length: questions }, (_, index) => (
          <MeterPart className={cn(index < (right ?? 0) && "bg-success")} key={index} />
        ))}
      </MeterParts>
      <MeterTick share={toPass / questions} />
    </div>
  );
}
