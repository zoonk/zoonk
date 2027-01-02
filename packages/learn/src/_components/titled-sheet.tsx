"use client";

import { Drawer, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { SheetHeader } from "./sheet-header";

/** An open sheet with a title. `opensOnField` is for one with something to type, which brings the keyboard up. */
export function TitledSheet({
  children,
  onClose,
  opensOnField = false,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  opensOnField?: boolean;
  title: string;
}) {
  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={opensOnField}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        {children}
      </DrawerPopup>
    </Drawer>
  );
}
