"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";

/** A path to change, under the name of what it's for. */
export function PathSheet({
  children,
  onClose,
  title,
  who,
}: React.PropsWithChildren<{
  onClose: () => void;
  title: string;
  /** Whose it is, where the page doesn't say. */
  who?: string;
}>) {
  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
          {who && <DrawerDescription>{who}</DrawerDescription>}
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-8" key={who}>
          {children}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
