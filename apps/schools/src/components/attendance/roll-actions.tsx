"use client";

import { type RollFrom } from "@/lib/school-paths";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { Button } from "@zoonk/ui/components/button";
import { ScanLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { RollWhen } from "./roll-when";

/** What ends the bar of a class's attendance: its cards, and which class, day and time it is. */
export function RollActions({
  from,
  isKept,
  onCards,
  roll,
}: {
  from: RollFrom;
  /** Drawn from what this phone kept, so only today is there. */
  isKept: boolean;
  /** Null where there are no cards to read, or they're being read. */
  onCards: (() => void) | null;
  roll: Roll;
}) {
  const t = useExtracted();

  return (
    <>
      {onCards && (
        <Button onClick={onCards} size="bar" variant="outline">
          <ScanLineIcon aria-hidden="true" />
          <span className="max-sm:sr-only">
            {t({
              description: "[button] Takes attendance from the paper cards a class holds up.",
              message: "Use their cards",
            })}
          </span>
        </Button>
      )}
      <RollWhen from={from} isKept={isKept} roll={roll} />
    </>
  );
}
