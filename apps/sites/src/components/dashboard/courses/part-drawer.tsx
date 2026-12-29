"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { type SheetState } from "./use-sheets";

/** What a course, a chapter or a lesson is called fits a list, and what it covers fits two lines. */
export const MAX_PART_TITLE = 120;
export const MAX_PART_TEXT = 600;

/** A sheet with a few fields and what sends them. It stays open while they're on their way. */
export function PartDrawer({
  busy,
  children,
  footer,
  onSubmit,
  sheet: { isOpen, onClose },
  title,
}: {
  busy: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
  onSubmit: () => void;
  sheet: SheetState;
  title: string;
}) {
  return (
    <Drawer
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
      open={isOpen}
    >
      <DrawerPopup>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2">
            <fieldset className="flex flex-col gap-6" disabled={busy}>
              {children}
            </fieldset>
          </DrawerContent>
          <DrawerFooter>{footer}</DrawerFooter>
        </form>
      </DrawerPopup>
    </Drawer>
  );
}
