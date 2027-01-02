"use client";

import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { FinishAnswers, FinishRest, useFinishTitle } from "./finish-question";
import { useFinish } from "./use-finish";

/** The same question about a class that's over, from its card. Closed with no answer, it keeps what was added. */
export function FinishSheet({
  isOpen,
  meeting,
  onClose,
  onSaid,
  takesPhotos,
}: {
  isOpen: boolean;
  meeting: TodayMeeting;
  onClose: () => void;
  onSaid: () => void;
  takesPhotos: boolean;
}) {
  const askFinish = useFinishTitle();
  const finish = useFinish({ meeting, onSaid });
  const isPlanned = meeting.plans.length > 0;
  const topic = meeting.plans.flatMap(({ title }) => title ?? []).join(", ");

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open={isOpen}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{askFinish({ className: meeting.className, isPlanned })}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-3 pt-1 pb-5">
          <p className="text-muted-foreground mb-2 text-base">
            {[meeting.className, topic].filter(Boolean).join(", ")}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <FinishAnswers finish={finish} isPlanned={isPlanned} />
          </div>
          <FinishRest finish={finish} isPlanned={isPlanned} takesPhotos={takesPhotos} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
