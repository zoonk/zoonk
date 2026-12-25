"use client";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { SheetHeader } from "./sheet-header";

/** A sheet with a few fields and what sends them (`actions`). It stays open while they're on their way. */
export function FormSheet({
  actions,
  busy = false,
  children,
  description,
  onClose,
  onSubmit,
  title,
}: {
  actions: React.ReactNode;
  busy?: boolean;
  children: React.ReactNode;
  description?: string;
  onClose: () => void;
  onSubmit: () => void;
  title: string;
}) {
  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
      open
    >
      <DrawerPopup>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();

            if (!busy) {
              onSubmit();
            }
          }}
        >
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
            {description && <DrawerDescription>{description}</DrawerDescription>}
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-5 pt-2">{children}</DrawerContent>
          <DrawerFooter>{actions}</DrawerFooter>
        </form>
      </DrawerPopup>
    </Drawer>
  );
}
