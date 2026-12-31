"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";

/** What a teacher can do for one student with nothing of theirs in yet. */
export function StudentSheet({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}) {
  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        {children}
      </DrawerPopup>
    </Drawer>
  );
}
