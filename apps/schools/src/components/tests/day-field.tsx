"use client";

import { showNearDay } from "@/lib/school-clock";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { CalendarIcon, ChevronsUpDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TestWhen, type When } from "./test-when";

/** "Friday", its hours when it has some, and its last day when it stays open. */
function useWhenWords(today: string) {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ day, ends, lastDay, starts }: When) => {
    if (!day) {
      return t("Any day");
    }

    const [first, last] = [day, lastDay].map((one) =>
      one ? showNearDay({ day: one, locale, today }) : null,
    );

    const hours = [starts, ends]
      .filter(Boolean)
      .map((time) => formatTimeOfDay({ locale, time }))
      .join(" – ");

    return [last ? `${first} – ${last}` : first, hours].filter(Boolean).join(", ");
  };
}

/** The day of a test, already answered. A press opens it, with its hours when it's on screens. */
export function DayField({
  hasHours,
  last,
  onChange,
  today,
  when,
}: React.ComponentProps<typeof TestWhen>) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const words = useWhenWords(today)(when);
  const title = t({ description: "Over the day and the hours of a test.", message: "When is it?" });

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className="w-full"
        onClick={() => setIsOpen(true)}
        size="lg"
        variant="outline"
      >
        <CalendarIcon aria-hidden="true" data-icon="inline-start" />
        <span className="me-auto text-start first-letter:uppercase">{words}</span>
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="text-muted-foreground"
          data-icon="inline-end"
        />
      </Button>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup opensOnField={false}>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2">
            <TestWhen
              hasHours={hasHours}
              last={last}
              onChange={onChange}
              today={today}
              when={when}
            />
          </DrawerContent>
          <DrawerFooter>
            <EnterButton onClick={() => setIsOpen(false)}>
              {t({
                description: "[button] Closes a sheet, keeping what was picked.",
                message: "Done",
              })}
            </EnterButton>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
