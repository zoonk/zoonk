"use client";

import { type RollFrom, getRollPath } from "@/lib/school-paths";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { readName } from "@zoonk/core/schools/places/read-name";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { formatClockTime, formatIsoDate } from "@zoonk/utils/date-format";
import { CalendarDaysIcon, ChevronsUpDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";

type Slot = Roll["slots"][number];

/** What a time of the day is called: its hour, its subject or its part of the day. */
function useSlotName({ every, languages }: Pick<Roll, "every" | "languages">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const sessions = [t("Morning"), t("Afternoon"), t("Evening")];

  const nameSlot = ({ slot, starts, subjectName }: Slot) =>
    (every === "session" && (sessions[slot - 1] ?? String(slot))) ||
    (starts && formatClockTime({ locale, time: starts })) ||
    (subjectName && readName({ language: locale, languages, name: subjectName })) ||
    null;

  return nameSlot;
}

/** Which class it is, on what day and, where it takes attendance more than once, at what time. */
function useRollPlace(roll: Roll): string {
  const locale = useAppLocale();
  const nameOf = useSlotName(roll);
  const { className, day, every, slot, today } = roll;

  const when = [
    // Today goes without saying where a time says it better.
    (day !== today || every === "day") &&
      formatIsoDate({ isoDate: day, locale, today, weekday: true, year: "never" }),
    every !== "day" && slot && nameOf(slot),
  ];

  return [className, when.filter(Boolean).join(" ")].filter(Boolean).join(" · ");
}

const NOT_SHOWN = "pointer-events-none absolute inset-0 size-full opacity-0";

/** The class, the day and the time this attendance is of. A press goes to any other of them. */
export function RollWhen({
  from,
  isKept,
  roll,
}: {
  from: RollFrom;
  /** Drawn from what this phone kept, so only today is there. */
  isKept: boolean;
  roll: Roll;
}) {
  const t = useExtracted();
  const router = useRouter();
  const place = useRollPlace(roll);
  const nameOf = useSlotName(roll);
  const ref = useRef<HTMLInputElement>(null);
  const { classId, day, slot, slots, today, yearStarts } = roll;
  const kept = useKeptTyping({ value: day });

  if (isKept) {
    return <span className="text-muted-foreground px-1 text-sm">{place}</span>;
  }

  const pickDay = () => ref.current?.showPicker();

  const button = (
    <Button className="max-w-52 min-w-0 sm:max-w-80" size="bar" variant="outline">
      <span className="truncate">{place}</span>
      <ChevronsUpDownIcon aria-hidden="true" className="text-muted-foreground" />
    </Button>
  );

  return (
    <span className="relative flex min-w-0">
      <input
        aria-hidden="true"
        className={NOT_SHOWN}
        max={today}
        min={yearStarts}
        onChange={({ target }) => {
          if (target.value && target.value !== day && target.validity.valid) {
            router.push(getRollPath({ classId, day: target.value, from }));
          }
        }}
        ref={ref}
        tabIndex={-1}
        type="date"
        value={day}
        {...kept}
      />
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={t("{place}, change", { place })} render={button} />
        <DropdownMenuContent align="end" className="w-56">
          {slots.length > 1 &&
            slots.map((one) => (
              <DropdownMenuItem
                aria-current={one.slot === slot?.slot ? "true" : undefined}
                className="aria-current:bg-muted"
                key={one.slot}
                onClick={() => router.push(getRollPath({ classId, day, from, slot: one.slot }))}
              >
                {nameOf(one)}
                {one.isTaken && <DoneMark className="ms-auto" />}
              </DropdownMenuItem>
            ))}
          {slots.length > 1 && <DropdownMenuSeparator />}
          <DropdownMenuItem onClick={pickDay}>
            <CalendarDaysIcon aria-hidden="true" />
            {t("Another day")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
