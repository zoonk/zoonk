"use client";

import { showNearDay, showPastDay } from "@/lib/school-clock";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { TitledSheet } from "@zoonk/learn/_components/titled-sheet";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { CalendarIcon, ChevronsUpDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TextField } from "../app/text-field";
import { ON_COVER_CLASS } from "../look/school-cover";

type Days = Pick<ToGive, "dueDays" | "lastDay" | "today">;

const ANY_DAY = "any";

function upFirst(words: string, locale: string): string {
  return words.charAt(0).toLocaleUpperCase(locale) + words.slice(1);
}

function DueSheet({
  dueOn,
  given: { dueDays, lastDay, today },
  onClose,
  onPick,
}: {
  dueOn: string | null;
  given: Days;
  onClose: () => void;
  onPick: (day: string | null) => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const isOther = dueOn !== null && !dueDays.includes(dueOn);

  return (
    <TitledSheet onClose={onClose} title={t("By when?")}>
      <DrawerContent className="flex flex-col gap-6 pt-2">
        <ChoiceRows
          choices={[
            ...dueDays.map((day) => ({
              label: upFirst(showNearDay({ day, locale, today }), locale),
              value: day,
            })),
            { label: t("Any day"), value: ANY_DAY },
          ]}
          label={t("By when?")}
          onChange={(picked) => {
            onPick(picked === ANY_DAY ? null : picked);
            onClose();
          }}
          value={isOther ? null : (dueOn ?? ANY_DAY)}
        />
        <TextField
          label={t("Another day")}
          max={lastDay}
          min={today}
          onChange={(day) => day >= today && day <= lastDay && onPick(day)}
          type="date"
          value={isOther ? dueOn : ""}
        />
      </DrawerContent>
    </TitledSheet>
  );
}

/** A day ahead is "By Friday", and one that passed "Due Sun, Dec 13". */
export function useSayDue() {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ dueOn, today }: { dueOn: string | null; today: string }) => {
    if (!dueOn) {
      return t({ description: "Work its students can hand in any day.", message: "Due any day" });
    }

    return dueOn < today
      ? t({
          description: "When work was due, once that day passed. {day} is a date.",
          message: "Due {day}",
          values: { day: showPastDay({ day: dueOn, locale, today }) },
        })
      : t({
          description: "When work is due. {day} is a weekday or a date.",
          message: "By {day}",
          values: { day: showNearDay({ day: dueOn, locale, today }) },
        });
  };
}

/** By when, already answered with the next class. */
export function DueField({
  className = ON_COVER_CLASS,
  dueOn,
  given,
  onPick,
}: {
  className?: string;
  /** Null for any day. */
  dueOn: string | null;
  given: Days;
  onPick: (day: string | null) => void;
}) {
  const sayDue = useSayDue();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className={className}
        onClick={() => setIsOpen(true)}
        size="lg"
        variant="outline"
      >
        <CalendarIcon aria-hidden="true" data-icon="inline-start" />
        {sayDue({ dueOn, today: given.today })}
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="text-muted-foreground"
          data-icon="inline-end"
        />
      </Button>
      {isOpen && (
        <DueSheet dueOn={dueOn} given={given} onClose={() => setIsOpen(false)} onPick={onPick} />
      )}
    </>
  );
}
