"use client";

import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { RoundTestsList } from "./round-tests-list";

/** The questions of a test its classes already have, one grade and subject a press away. */
export function RoundTestsSheet({ onClose, page }: { onClose: () => void; page: RoundPage }) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({ description: "[question-label] The questions of a test.", message: "Questions" })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <RoundTestsList page={page} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
