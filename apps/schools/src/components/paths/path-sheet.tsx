"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";

/** A path to change, under the name of what it's for. */
export function PathSheet({
  children,
  onClose,
  title,
}: React.PropsWithChildren<{ onClose: () => void; title: string }>) {
  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-8">{children}</DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
