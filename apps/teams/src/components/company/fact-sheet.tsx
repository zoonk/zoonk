"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";

/** A sheet for one of a company's facts. It closes once `onDone` runs. */
export function FactSheet({
  busy = false,
  children,
  disabled = false,
  done,
  onClose,
  onDone,
  title,
}: {
  busy?: boolean;
  children: React.ReactNode;
  disabled?: boolean;
  done: string;
  onClose: () => void;
  onDone: () => void;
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
            onDone();
          }}
        >
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-5 pt-2">{children}</DrawerContent>
          <DrawerFooter>
            <EnterButton busy={busy} disabled={disabled} size="lg" type="submit">
              {done}
            </EnterButton>
          </DrawerFooter>
        </form>
      </DrawerPopup>
    </Drawer>
  );
}
