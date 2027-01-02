"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";

/** Where one thing of a lesson's screen is written. */
export function ScreenDrawer({
  children,
  onClose,
  onSave,
  onTakeOut,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  onSave: () => void;
  /** Nothing for what the screen doesn't have yet. */
  onTakeOut?: () => void;
  title: string;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">{children}</DrawerContent>
        <DrawerFooter>
          <EnterButton onClick={onSave} size="lg">
            {t("Save")}
          </EnterButton>
          {onTakeOut && (
            <Button onClick={onTakeOut} size="lg" variant="outline">
              {t({
                description: "[screen] Takes a screen out of a lesson.",
                id: "takeScreenOut",
                message: "Take it out",
              })}
            </Button>
          )}
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
