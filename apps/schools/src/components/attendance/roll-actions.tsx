"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { Button } from "@zoonk/ui/components/button";
import { ScanLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { AttendanceDay } from "./attendance-day";
import { ClassAlerts } from "./class-alerts";

/** What ends the bar of a class's attendance: what to know about its students, its cards, and another day. */
export function RollActions({
  isKept,
  onCards,
  roll,
}: {
  /** Drawn from what this phone kept, so only today is there. */
  isKept: boolean;
  /** Null where there are no cards to read, or they're being read. */
  onCards: (() => void) | null;
  roll: Roll;
}) {
  const t = useExtracted();

  return (
    <>
      {roll.isOpen && <ClassAlerts students={roll.students} />}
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
      {!isKept && (
        <AttendanceDay
          classId={roll.classId}
          day={roll.day}
          today={roll.today}
          yearStarts={roll.yearStarts}
        />
      )}
    </>
  );
}
