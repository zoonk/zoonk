"use client";

import { getRollPath } from "@/lib/school-paths";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";

/** Any other day of this class, in the phone's own calendar. */
export function AttendanceDay({
  classId,
  day,
  today,
  yearStarts,
}: Pick<Roll, "classId" | "day" | "today" | "yearStarts">) {
  const t = useExtracted();
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const kept = useKeptTyping({ value: day });

  return (
    <span className="relative">
      <input
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full opacity-0"
        max={today}
        min={yearStarts}
        onChange={({ target }) => {
          if (target.value && target.value !== day && target.validity.valid) {
            router.push(getRollPath({ classId, day: target.value }));
          }
        }}
        ref={ref}
        tabIndex={-1}
        type="date"
        value={day}
        {...kept}
      />
      <Button
        aria-label={t("Another day")}
        icon={<CalendarDaysIcon aria-hidden="true" />}
        onClick={() => ref.current?.showPicker()}
        size="icon-bar"
        variant="outline"
      />
    </span>
  );
}
