"use client";

import { showNearDay } from "@/lib/school-clock";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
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
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{t("By when?")}</DrawerTitle>
        </SheetHeader>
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
      </DrawerPopup>
    </Drawer>
  );
}

/** By when, already answered with the next class. */
export function DueField({
  dueOn,
  given,
  onPick,
}: {
  /** Null for any day. */
  dueOn: string | null;
  given: Days;
  onPick: (day: string | null) => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className={ON_COVER_CLASS}
        onClick={() => setIsOpen(true)}
        size="lg"
        variant="outline"
      >
        <CalendarIcon aria-hidden="true" data-icon="inline-start" />
        {dueOn
          ? t({
              description: "When work is due. {day} is a weekday or a date.",
              message: "By {day}",
              values: { day: showNearDay({ day: dueOn, locale, today: given.today }) },
            })
          : t("Any day")}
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
