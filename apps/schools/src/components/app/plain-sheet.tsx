"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";

/** A sheet with a title and nothing to fill in, so it opens with no keyboard over it. */
export function PlainSheet({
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
