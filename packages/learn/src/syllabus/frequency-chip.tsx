"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CHIP_CLASS } from "../_components/chip";

type Frequency = "high" | "medium" | "low" | null;

/** "Asked a lot" on every row tells nothing, so it only marks rows when it sets some apart. */
export function setsApart(items: readonly { frequency: Frequency }[]): boolean {
  const frequent = items.filter((item) => item.frequency === "high").length;
  return frequent > 0 && frequent < items.length;
}

export function FrequencyChip({ frequency }: { frequency: Frequency }) {
  const t = useExtracted();

  if (frequency !== "high") {
    return null;
  }

  return (
    <span
      className={cn(CHIP_CLASS, "bg-warning/15 text-foreground text-xs whitespace-nowrap ring-0")}
    >
      {t({ description: "Marks a topic that comes up often in the exam.", message: "Asked a lot" })}
    </span>
  );
}
