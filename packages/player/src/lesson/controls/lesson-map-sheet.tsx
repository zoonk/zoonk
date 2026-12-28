"use client";

import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { type LessonMap as LessonMapData } from "@zoonk/core/library/lessons/lesson-map";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { NetworkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonMap } from "../_components/lesson-map";
import { getLessonFocusTarget } from "../_utils/lesson-focus";

export function LessonMapSheet({
  drawing,
  map,
  onOpenChange,
  open,
  title,
}: {
  drawing?: LessonDrawing;
  map: LessonMapData;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup finalFocus={getLessonFocusTarget}>
        <SheetHeader>
          <DrawerTitle className="flex items-center gap-2">
            <NetworkIcon aria-hidden="true" className="size-5" />
            {t("Lesson map")}
          </DrawerTitle>
        </SheetHeader>

        <DrawerContent>
          <LessonMap drawing={drawing} map={map} title={title} />
        </DrawerContent>

        <DrawerFooter>
          <EnterButton onClick={() => onOpenChange(false)} size="lg">
            {t("Got it")}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
