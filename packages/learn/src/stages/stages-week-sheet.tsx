"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { SheetHeader } from "../_components/sheet-header";
import { useDaysThisWeek } from "../_components/week-days-row";
import { WeekSheet, type WeekSheetProps } from "../week/week-sheet";

/** The goal's week, which Learn itself shows only beside the stage, where there's room for it. */
export function StagesWeekSheet({
  onOpenChange,
  open,
  week,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  week: WeekSheetProps;
}) {
  const daysThisWeek = useDaysThisWeek();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{daysThisWeek(week.week.days)}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-4">
          <WeekSheet {...week} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
